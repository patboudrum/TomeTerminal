import { describe, expect, it } from 'vitest';
import {
  applyAppearance,
  getDensity,
  getFontScale,
  getSkin,
  setAnimations,
  setDensity,
  setFontScale,
  setSkin
} from '.';

function fakeRoot() {
  const vars = new Map<string, string>();
  const root = {
    style: {
      colorScheme: '',
      setProperty: (name: string, value: string) => void vars.set(name, value)
    },
    dataset: {} as Record<string, string>
  };
  return { root, vars, element: root as unknown as HTMLElement };
}

describe('appearance', () => {
  it('writes the skin and density on the root', () => {
    const { root, vars, element } = fakeRoot();
    applyAppearance(element);
    expect(getSkin().id).toBe('fantasy');
    expect(root.style.colorScheme).toBe('dark');
    expect(root.dataset.density).toBe('standard');

    setSkin('parchment');
    setDensity('table');
    applyAppearance(element);
    expect(vars.get('--bg')).toBe(getSkin().colors.bg);
    expect(root.style.colorScheme).toBe('light');
    expect(root.dataset.density).toBe('table');
  });

  it('writes the text size and the animation choice', () => {
    const { root, vars, element } = fakeRoot();
    setFontScale(1.3);
    setAnimations(false);
    applyAppearance(element);
    expect(vars.get('--font-scale')).toBe('1.3');
    expect(root.dataset.motion).toBe('off');

    setFontScale(7);
    expect(getFontScale()).toBe(1.3);
  });

  it('ignores unknown values', () => {
    setSkin('parchment');
    setSkin('nope');
    setDensity('table');
    setDensity('nope');
    expect(getSkin().id).toBe('parchment');
    expect(getDensity()).toBe('table');
  });
});
