import { invoke } from '@tauri-apps/api/core';
import { tauriAi, tauriKeys } from '$lib/storage/tauri';
import { collectChat } from './chat';
import { clearKey, keyState, saveKey } from './keys';
import { createOllama } from './ollama';
import { createOpenAiCompatible } from './openai';
import { createRefresh } from './refresh';
import type { AiProvider, ChatRequest, Report } from './types';

function fail(message: string): never {
  throw new Error(`ai self-check: ${message}`);
}

async function rejection(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  return fail('a request that had to fail did not');
}

const codeOf = (error: unknown) => (error as { code?: string }).code;

const request: ChatRequest = { model: 'm', messages: [{ role: 'user', content: 'Salut' }] };
const ask = (provider: AiProvider, signal = new AbortController().signal) =>
  collectChat(provider, request, signal);

/** Waits until `ready()`, or fails. */
async function until(what: string, ready: () => boolean): Promise<void> {
  for (let waited = 0; !ready(); waited += 10) {
    if (waited > 5000) fail(`timed out waiting for ${what}`);
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

/**
 * Exercises the AI path in the real application: the native requests (GET and streamed POST),
 * the bounds of the page (its CSP keeps it from calling anything itself), the answers of a
 * server that speaks like Ollama and like OpenAI, the refusals, the cancelling of a stream, and
 * the ways a provider can be missing. Only run by the smoke test.
 */
export async function runAiSelfCheck(): Promise<void> {
  const { open, closed } = await invoke<{ open: string; closed: string }>('smoke_ai');

  // Ollama: what it is, what it has.
  const ollama = createOllama(tauriAi, open);
  const inspected = await ollama.inspect();
  if (inspected.version !== '0.0.0-smoke') fail('the version did not come back');
  const models = inspected.models;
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

  // Ollama: a chat that comes in pieces, an accented letter cut in two between them.
  const spoken = await ask(ollama);
  if (spoken.status !== 'done' || spoken.text !== 'Bonété') {
    fail(`the stream of Ollama came back as ${JSON.stringify(spoken)}`);
  }
  if (spoken.usage?.promptTokens !== 12 || spoken.usage.completionTokens !== 3) {
    fail('the counts of Ollama were lost');
  }

  // A server with the API of OpenAI: models, then a chat in server-sent events.
  const compatible = createOpenAiCompatible(tauriAi, `${open}/v1`);
  const listed = (await compatible.inspect()).models;
  if (listed.map((model) => model.id).join() !== 'qwen3:8b,vendor/picture')
    fail('wrong models (OpenAI)');
  if (listed[1]?.canChat !== false || listed[1].pricing?.promptPerToken !== 0.000003) {
    fail('the picture model or its price was misread');
  }
  const salute = await ask(compatible);
  if (salute.status !== 'done' || salute.text !== 'Salut' || salute.usage?.completionTokens !== 2) {
    fail(`the events of OpenAI came back as ${JSON.stringify(salute)}`);
  }

  // Refusals say what they are, with the words of the server.
  const denied = await ask(createOpenAiCompatible(tauriAi, `${open}/denied/v1`));
  if (
    denied.status !== 'error' ||
    codeOf(denied.error) !== 'unauthorized' ||
    !denied.error.detail?.includes('No auth')
  ) {
    fail(`a 401 came back as ${JSON.stringify(denied)}`);
  }
  const broke = await ask(createOpenAiCompatible(tauriAi, `${open}/broke/v1`));
  if (broke.status !== 'error' || codeOf(broke.error) !== 'quota') fail('a 429 is not a quota');

  // Cancelling: a stream that would go on for twenty seconds stops at once, and says so.
  const slow = createOllama(tauriAi, `${open}/slow`);
  const stopper = new AbortController();
  let heard = '';
  const running = collectChat(slow, request, stopper.signal, (text) => (heard = text));
  await until('the first words of a slow stream', () => heard.startsWith('lent'));
  const stopped = performance.now();
  stopper.abort();
  const cancelled = await running;
  if (cancelled.status !== 'cancelled' || !cancelled.text.startsWith('lent')) {
    fail(`the cancelled stream came back as ${JSON.stringify(cancelled)}`);
  }
  if (performance.now() - stopped > 2000) fail('the stream took too long to stop');
  // Stopping before the answer even began leaves no error either.
  const early = new AbortController();
  early.abort();
  if ((await ask(slow, early.signal)).status !== 'cancelled')
    fail('an aborted request was not cancelled');

  // Stopped just after it started, when the stop may reach the native side before the stream
  // does: the stream must still not run to its end (twenty seconds).
  const hasty = new AbortController();
  const rushed = performance.now();
  const hurried = ask(slow, hasty.signal);
  hasty.abort();
  if ((await hurried).status !== 'cancelled') fail('a request stopped at once was not cancelled');
  if (performance.now() - rushed > 2000) fail('a request stopped at once ran on');

  await checkKeys(open, closed);

  // Missing or wrong: not Ollama, nothing listening, a plain server behind https.
  const elsewhere = await rejection(createOllama(tauriAi, `${open}/nope`).inspect());
  if (codeOf(elsewhere) !== 'wrongService') fail('a 404 is not Ollama');
  const gone = await rejection(createOllama(tauriAi, closed).inspect());
  if (codeOf(gone) !== 'offline') fail(`a closed port is not offline: ${gone}`);
  const goneChat = await ask(createOllama(tauriAi, closed));
  if (goneChat.status !== 'error' || codeOf(goneChat.error) !== 'offline')
    fail('a chat to nowhere is not offline');
  const insecure = await rejection(
    tauriAi.get(`${open.replace('http:', 'https:')}/api/version`, 3000)
  );
  if (insecure !== 'tls') fail(`https to a plain server is not a TLS failure: ${insecure}`);
  // The native side refuses an address the page should not have sent.
  if ((await rejection(tauriAi.get('ftp://example.org', 1000))) !== 'invalidUrl') {
    fail('an ftp address was not refused');
  }

  // The page itself cannot reach anything: `connect-src` is closed.
  const direct = await rejection(fetch(`${open}/api/version`));
  if (!(direct instanceof TypeError)) fail('the page reached a server by itself');

  // The whole path, as the settings use it, for both kinds of provider.
  for (const [choices, count] of [
    [{ enabled: true, ollamaUrl: open }, 3],
    [{ enabled: true, provider: 'openai', openAiUrl: `${open}/v1` }, 2]
  ] as const) {
    const reports: Report[] = [];
    await createRefresh({
      choices: () => choices,
      available: () => true,
      transport: tauriAi,
      publish: (report) => void reports.push(report)
    })();
    const last = reports.at(-1);
    if (last?.status !== 'online' || last.inspected.models.length !== count) {
      fail(`the check did not end online: ${JSON.stringify(reports)}`);
    }
  }
}

/**
 * The keys: a server that wants one answers 401 until the native side signs the request, and a
 * key goes nowhere else (another address, another provider, in clear over the Internet). Run
 * against the in-memory store, so that the smoke test never touches the keychain of whoever
 * runs it; the real store has its own, opt-in probe (`smoke_keychain`).
 */
async function checkKeys(open: string, closed: string): Promise<void> {
  const base = `${open}/auth/v1`;
  const wants = createOpenAiCompatible(tauriAi, base);
  if (codeOf(await rejection(wants.inspect())) !== 'unauthorized') fail('a keyless call got in');

  const saved = await saveKey(tauriKeys, 'openai', base, 'sk-smoke');
  if (!saved.ok) fail(`the key was not kept: ${saved.error.code}`);
  if ((await keyState(tauriKeys, 'openai', base)) !== 'saved') fail('the key is not listed');
  if ((await keyState(tauriKeys, 'openai', closed)) !== 'otherAddress') {
    fail('a key was said to be good for another address');
  }
  if ((await keyState(tauriKeys, 'openrouter', base)) !== 'none') {
    fail('a key was shared between two providers');
  }

  // Signed: the models, then a chat. Neither the page nor the server's answer shows the key.
  const listed = (await wants.inspect()).models;
  if (listed.length !== 2) fail('the signed list of models did not come');
  const signed = await ask(wants);
  if (signed.status !== 'done' || signed.text !== 'Signed') fail('the signed chat did not come');

  // Not signed for another provider, nor for another address (the request is not even made).
  const other = createOpenAiCompatible(tauriAi, base, 'openrouter');
  if (codeOf(await rejection(other.inspect())) !== 'unauthorized') {
    fail('the key of one provider signed for another');
  }
  const elsewhere = await rejection(createOpenAiCompatible(tauriAi, `${closed}/v1`).inspect());
  if (codeOf(elsewhere) !== 'keyOrigin') fail(`the key went to another address: ${elsewhere}`);
  const away = await ask(createOpenAiCompatible(tauriAi, `${closed}/v1`));
  if (away.status !== 'error' || codeOf(away.error) !== 'keyOrigin') {
    fail('a chat sent the key to another address');
  }

  // Not kept, and so not sent, in clear beyond the private network; nothing odd is a key.
  const insecure = await saveKey(tauriKeys, 'openai', 'http://example.org/v1', 'sk-smoke');
  if (insecure.ok || insecure.error.code !== 'insecureKey') fail('a key was kept for http');
  const odd = await saveKey(tauriKeys, 'openai', base, 'two words');
  if (odd.ok || odd.error.code !== 'invalidKey') fail('a key with a space was kept');
  if ((await saveKey(tauriKeys, 'ollama' as 'openai', base, 'x')).ok) {
    fail('Ollama was given a key');
  }

  // Forgotten: the server is back to 401.
  const cleared = await clearKey(tauriKeys, 'openai');
  if (!cleared.ok) fail('the key was not erased');
  if ((await keyState(tauriKeys, 'openai', base)) !== 'none') fail('an erased key is still there');
  if (codeOf(await rejection(wants.inspect())) !== 'unauthorized')
    fail('an erased key still signs');

  // The real keychain, when the person who runs the test asks for it.
  const probe = await invoke<string>('smoke_keychain');
  if (!['skipped', 'ok', 'unavailable', 'failed'].includes(probe)) fail(`odd probe: ${probe}`);
}
