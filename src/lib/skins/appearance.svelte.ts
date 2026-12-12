import { DEFAULT_SKIN_ID, findSkin } from './registry';
import { skinToCssVars, type Skin } from './skin';

/** Display density: "table" means larger text and targets (read from across the table). */
export const DENSITIES = ['standard', 'table'] as const;
export type Density = (typeof DENSITIES)[number];

let skinId = $state(DEFAULT_SKIN_ID);
let density = $state<Density>('standard');

export function getSkin(): Skin {
  const skin = findSkin(skinId) ?? findSkin(DEFAULT_SKIN_ID);
  if (!skin) throw new Error(`Missing default skin: ${DEFAULT_SKIN_ID}`);
  return skin;
}

export function setSkin(id: string): void {
  if (findSkin(id)) skinId = id;
}

export function getDensity(): Density {
  return density;
}

export function setDensity(value: string): void {
  if ((DENSITIES as readonly string[]).includes(value)) density = value as Density;
}

/** Writes the current skin and density on the document root. */
export function applyAppearance(root: HTMLElement): void {
  const skin = getSkin();
  for (const [name, value] of Object.entries(skinToCssVars(skin))) {
    root.style.setProperty(name, value);
  }
  root.style.colorScheme = skin.scheme;
  root.dataset.density = density;
}
