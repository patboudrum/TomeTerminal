import { describe, expect, it } from 'vitest';
import { canDetach, detachedModule } from './label';
import { packChanges, unpackChanges } from './protocol';

describe('window labels', () => {
  it('names the module of a detached window', () => {
    expect(detachedModule('detached-dice')).toBe('dice');
    expect(detachedModule('main')).toBeUndefined();
    expect(detachedModule('detached-unknown')).toBeUndefined();
  });

  it('keeps the dashboard in the main window', () => {
    expect(canDetach('dashboard')).toBe(false);
    expect(canDetach('settings')).toBe(true);
  });
});

describe('preference changes between windows', () => {
  it('keeps "back to the default" through JSON', () => {
    const sent = JSON.parse(JSON.stringify(packChanges({ dataDir: undefined, fontScale: 1.15 })));
    const received = unpackChanges(sent);
    expect(received).toEqual({ dataDir: undefined, fontScale: 1.15 });
    expect('dataDir' in received).toBe(true);
  });
});
