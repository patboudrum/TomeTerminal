import { describe, expect, it } from 'vitest';
import { DEFAULT_OLLAMA_URL, endpoint, normalizeBaseUrl } from './url';

describe('normalizeBaseUrl', () => {
  it.each([
    ['http://localhost:11434', 'http://localhost:11434'],
    ['  http://localhost:11434/  ', 'http://localhost:11434'],
    ['localhost:11434', 'http://localhost:11434'],
    ['192.168.1.20:11434', 'http://192.168.1.20:11434'],
    ['http://localhost', 'http://localhost'],
    ['HTTP://LocalHost:80/', 'http://localhost'],
    ['http://[::1]:11434', 'http://[::1]:11434'],
    ['http://localhost:1234/v1//', 'http://localhost:1234/v1'],
    ['https://openrouter.ai/api/v1', 'https://openrouter.ai/api/v1'],
    ['HTTPS://Example.org:443/v1/', 'https://example.org/v1']
  ])('reads %j as %j', (input, expected) => {
    expect(normalizeBaseUrl(input)).toBe(expected);
  });

  it.each([
    '',
    '   ',
    'ftp://localhost',
    'file:///etc/passwd',
    'javascript:alert(1)',
    'http://user@localhost',
    'http://user:secret@localhost',
    'http://localhost?key=1',
    'http://localhost/#top',
    'http://',
    'http://exa mple.org',
    '://nothing'
  ])('refuses %j', (input) => {
    expect(normalizeBaseUrl(input)).toBeNull();
  });

  it('accepts the default address as it is', () => {
    expect(normalizeBaseUrl(DEFAULT_OLLAMA_URL)).toBe(DEFAULT_OLLAMA_URL);
  });
});

describe('endpoint', () => {
  it('joins without doubling the slash', () => {
    expect(endpoint('http://localhost:11434', '/api/tags')).toBe('http://localhost:11434/api/tags');
    expect(endpoint('http://localhost:1234/v1/', '/models')).toBe(
      'http://localhost:1234/v1/models'
    );
  });
});
