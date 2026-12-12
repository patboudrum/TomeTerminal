import { DEFAULT_SKIN_ID, findSkin } from './registry';
import { skinToCssVars, type Skin } from './skin';

/** Display density: "table" means larger text and targets (read from across the table). */
export const DENSITIES = ['standard', 'table'] as const;
export type Density = (typeof DENSITIES)[number];

/** Text size factors offered in the settings. */
export const FONT_SCALES = [0.9, 1, 1.15, 1.3, 1.5] as const;

let skinId = $state(DEFAULT_SKIN_ID);
let density = $state<Density>('standard');
let fontScale = $state(1);
let animations = $state(true);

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

export function getFontScale(): number {
  return fontScale;
}

export function setFontScale(value: number): void {
  if ((FONT_SCALES as readonly number[]).includes(value)) fontScale = value;
}

export function getAnimations(): boolean {
  return animations;
}

/** The system's "reduce motion" preference wins over this setting (see base.css). */
export function setAnimations(value: boolean): void {
  animations = value;
}

/** Writes the current appearance on the document root. */
export function applyAppearance(root: HTMLElement): void {
  const skin = getSkin();
  for (const [name, value] of Object.entries(skinToCssVars(skin))) {
    root.style.setProperty(name, value);
  }
  root.style.colorScheme = skin.scheme;
  root.dataset.density = density;
  root.style.setProperty('--font-scale', String(fontScale));
  root.dataset.motion = animations ? 'on' : 'off';
}
