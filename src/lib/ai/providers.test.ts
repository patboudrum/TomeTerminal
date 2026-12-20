import { describe, expect, it } from 'vitest';
import {
  addressOf,
  createProvider,
  DEFAULT_OPENAI_URL,
  defaultUrl,
  hasOwnAddress,
  OPENROUTER_URL,
  providerOf
} from './providers';
import { fakeTransport } from './testing/transport';

describe('providerOf', () => {
  it('knows the providers and falls back on Ollama for anything else', () => {
    expect(providerOf('openai')).toBe('openai');
    expect(providerOf('openrouter')).toBe('openrouter');
    expect(providerOf('ollama')).toBe('ollama');
    for (const other of [undefined, '', 'gemini', 'OPENAI'])
      expect(providerOf(other)).toBe('ollama');
  });
});

describe('addresses', () => {
  it('knows which provider has an address of its own', () => {
    expect(hasOwnAddress('ollama')).toBe(true);
    expect(hasOwnAddress('openai')).toBe(true);
    expect(hasOwnAddress('openrouter')).toBe(false);
  });

  it('has the usual address of each', () => {
    expect(defaultUrl('ollama')).toBe('http://localhost:11434');
    expect(defaultUrl('openai')).toBe(DEFAULT_OPENAI_URL);
    expect(defaultUrl('openrouter')).toBe(OPENROUTER_URL);
  });

  it('reads the address the player gave to this provider only', () => {
    const choices = { ollamaUrl: 'host:1', openAiUrl: 'https://api.example.org/v1' };
    expect(addressOf('ollama', choices)).toBe('http://host:1');
    expect(addressOf('openai', choices)).toBe('https://api.example.org/v1');
    expect(addressOf('openrouter', choices)).toBe(OPENROUTER_URL);
    expect(addressOf('ollama', {})).toBe('http://localhost:11434');
    expect(addressOf('openai', {})).toBe(DEFAULT_OPENAI_URL);
    expect(addressOf('ollama', { ollamaUrl: 'ftp://x' })).toBeNull();
  });
});

describe('createProvider', () => {
  it('makes the provider of each kind', () => {
    const { transport } = fakeTransport();
    expect(createProvider(transport, 'ollama', 'http://a').kind).toBe('ollama');
    expect(createProvider(transport, 'openai', 'http://a/v1').kind).toBe('openai');
    expect(createProvider(transport, 'openrouter', OPENROUTER_URL).kind).toBe('openrouter');
  });
});
