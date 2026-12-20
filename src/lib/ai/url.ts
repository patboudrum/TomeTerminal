/** Where Ollama listens unless the player says otherwise. */
export const DEFAULT_OLLAMA_URL = 'http://localhost:11434';

/**
 * The base address as it is kept, or `null` when it is not one the native side would accept:
 * plain `http` (TLS comes with the online providers, 8.2), a host, no credentials, no query, no
 * fragment. `localhost:11434` is read as `http://localhost:11434`.
 */
export function normalizeBaseUrl(input: string): string | null {
  const text = input.trim();
  if (text === '') return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `http://${text}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  const plain =
    url.protocol === 'http:' &&
    url.hostname !== '' &&
    url.username === '' &&
    url.password === '' &&
    url.search === '' &&
    url.hash === '';
  if (!plain) return null;
  return `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
}

export function endpoint(baseUrl: string, path: `/${string}`): string {
  return `${baseUrl.replace(/\/+$/, '')}${path}`;
}
