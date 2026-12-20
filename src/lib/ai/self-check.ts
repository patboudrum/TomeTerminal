import { invoke } from '@tauri-apps/api/core';
import { tauriAiGet } from '$lib/storage/tauri';
import { createOllama } from './ollama';
import { createRefresh } from './refresh';
import type { Report } from './types';

const fail = (message: string): never => {
  throw new Error(`ai self-check: ${message}`);
};

async function rejection(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  return fail('a request that had to fail did not');
}

/**
 * Exercises the AI path in the real application: the native request, the bounds of the page
 * (its CSP keeps it from calling anything itself), the answers of a server that speaks like
 * Ollama, and the ways a provider can be missing. Only run by the smoke test.
 */
export async function runAiSelfCheck(): Promise<void> {
  const { open, closed } = await invoke<{ open: string; closed: string }>('smoke_ollama');

  const ollama = createOllama(tauriAiGet, open);
  if ((await ollama.detect()).version !== '0.0.0-smoke') fail('the version did not come back');
  const models = await ollama.listModels();
  // The name with an accent crosses the native side and the page unharmed.
  if (models.map((model) => model.id).join() !== 'élan:7b,embed:latest,old:1b') {
    fail(`wrong models: ${models.map((model) => model.id).join()}`);
  }
  const [first, embedding, old] = models;
  if (first?.sizeBytes !== 4123456789 || first.parameterSize !== '7.2B' || !first.canChat) {
    fail('the details of a model were lost');
  }
  if (embedding?.canChat !== false) fail('an embedding model was offered for chat');
  if (old?.canChat !== true) fail('a model that says nothing was refused');

  // What answers is not Ollama.
  const elsewhere = await rejection(createOllama(tauriAiGet, `${open}/nope`).detect());
  if ((elsewhere as { code?: string }).code !== 'notOllama') fail('a 404 is not Ollama');
  // Nothing listens.
  const gone = await rejection(createOllama(tauriAiGet, closed).detect());
  if ((gone as { code?: string }).code !== 'offline') fail(`a closed port is not offline: ${gone}`);
  // The native side refuses an address the page should not have sent.
  if ((await rejection(tauriAiGet('https://example.org', 1000))) !== 'invalidUrl') {
    fail('an https address was not refused');
  }

  // The page itself cannot reach anything: `connect-src` is closed.
  const direct = await rejection(fetch(`${open}/api/version`));
  if (!(direct instanceof TypeError)) fail('the page reached a server by itself');

  // The whole path, as the settings use it.
  const reports: Report[] = [];
  const refresh = createRefresh({
    choices: () => ({ enabled: true, url: open }),
    available: () => true,
    get: tauriAiGet,
    publish: (report) => void reports.push(report)
  });
  await refresh();
  const last = reports.at(-1);
  if (last?.status !== 'online' || last.models.length !== 3) {
    fail(`the check did not end online: ${JSON.stringify(reports)}`);
  }
}
