import { describe, expect, it } from 'vitest';
import { CATALOGS, LOCALES } from '$lib/i18n/catalogs';
import { getModule, HOME, moduleFromPath, MODULES } from './modules';

describe('module registry', () => {
  it('has unique ids and paths', () => {
    expect(new Set(MODULES.map((m) => m.id)).size).toBe(MODULES.length);
    expect(new Set(MODULES.map((m) => m.path)).size).toBe(MODULES.length);
  });

  it('serves the home module at the root', () => {
    expect(getModule(HOME).path).toBe('/');
  });

  it.each(LOCALES)('labels every module in %s', (locale) => {
    for (const module of MODULES) expect(CATALOGS[locale]?.[module.label]).toBeTruthy();
  });

  it('finds a module from its path, with or without a trailing slash', () => {
    expect(moduleFromPath('/')?.id).toBe('dashboard');
    expect(moduleFromPath('/dice')?.id).toBe('dice');
    expect(moduleFromPath('/dice/')?.id).toBe('dice');
  });

  it('rejects unknown paths', () => {
    expect(moduleFromPath('/nope')).toBeUndefined();
    expect(moduleFromPath('/dice/nope')).toBeUndefined();
  });
});
