import { describe, expect, it } from 'vitest';
import { t } from '$lib/i18n';
import { getModule, HOME, moduleFromPath, MODULES } from './modules';

describe('module registry', () => {
  it('has unique ids and paths', () => {
    expect(new Set(MODULES.map((m) => m.id)).size).toBe(MODULES.length);
    expect(new Set(MODULES.map((m) => m.path)).size).toBe(MODULES.length);
  });

  it('serves the home module at the root', () => {
    expect(getModule(HOME).path).toBe('/');
  });

  it('labels every module', () => {
    for (const module of MODULES) expect(t(module.label)).not.toBe('');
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

describe('t', () => {
  it('fills placeholders', () => {
    expect(t('tab.close', { name: 'Dés' })).toBe('Fermer l’onglet Dés');
  });

  it('keeps a placeholder that has no value', () => {
    expect(t('step.phase')).toBe('phase {number}');
  });
});
