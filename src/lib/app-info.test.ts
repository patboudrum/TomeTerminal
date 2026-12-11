import { describe, expect, it } from 'vitest';
import { APP_ID, APP_NAME, isTauri } from './app-info';

describe('app-info', () => {
  it('exposes a reverse-DNS application id', () => {
    expect(APP_ID).toMatch(/^[a-z]+(\.[A-Za-z0-9]+)+$/);
  });

  it('keeps the product name', () => {
    expect(APP_NAME).toBe('Tome & Terminal');
  });

  it('is not Tauri outside the webview', () => {
    expect(isTauri()).toBe(false);
  });
});
