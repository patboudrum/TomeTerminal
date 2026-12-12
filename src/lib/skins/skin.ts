/**
 * A skin is a data pack (JSON) of design tokens. Packs will be importable (phase 9.2), so every
 * value is validated before it reaches the style sheet.
 */
export const SKIN_FORMAT = 1;

export const COLOR_TOKENS = [
  'bg',
  'panel',
  'raised',
  'fg',
  'muted',
  'accent',
  'onAccent',
  'line'
] as const;
export type ColorToken = (typeof COLOR_TOKENS)[number];

export interface Skin {
  readonly format: typeof SKIN_FORMAT;
  readonly id: string;
  /** Display name per locale; the pack carries its own translations. */
  readonly name: Readonly<Record<string, string>>;
  readonly scheme: 'dark' | 'light';
  /** `#rrggbb` only, so that contrast can be computed. */
  readonly colors: Readonly<Record<ColorToken, string>>;
  readonly fonts: { readonly head: string; readonly ui: string };
  readonly radius: string;
  /** Short glyph framing main headings; empty for none. */
  readonly ornament: string;
}

const ID = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const COLOR = /^#[0-9a-f]{6}$/i;
// Font family list: names, quotes, commas. No parentheses, so no url() or function.
const FONTS = /^[\p{L}\p{N} ,'"-]{1,200}$/u;
const RADIUS = /^(0|\d{1,2}(\.\d+)?(px|rem))$/;
// No quote or backslash: the value ends up inside a CSS string.
const ORNAMENT = /^[^"\\\p{Cc}]{0,4}$/u;

type Fields = Record<string, unknown>;

function object(value: unknown, path: string): Fields {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error(`Invalid skin: ${path} must be an object`);
  }
  return value as Fields;
}

function text(value: unknown, pattern: RegExp, path: string): string {
  if (typeof value !== 'string' || !pattern.test(value)) {
    throw new Error(`Invalid skin: ${path} is missing or not allowed`);
  }
  return value;
}

/** Validates untrusted data; throws an error naming the first bad field. */
export function parseSkin(data: unknown): Skin {
  const skin = object(data, 'pack');
  if (skin.format !== SKIN_FORMAT) throw new Error(`Invalid skin: format must be ${SKIN_FORMAT}`);
  if (skin.scheme !== 'dark' && skin.scheme !== 'light') {
    throw new Error('Invalid skin: scheme must be "dark" or "light"');
  }

  const names = Object.entries(object(skin.name, 'name'));
  if (names.length === 0) throw new Error('Invalid skin: name needs at least one locale');
  const colors = object(skin.colors, 'colors');
  const fonts = object(skin.fonts, 'fonts');

  return {
    format: SKIN_FORMAT,
    id: text(skin.id, ID, 'id'),
    name: Object.fromEntries(
      names.map(([locale, name]) => [locale, text(name, /\S/, `name.${locale}`)])
    ),
    scheme: skin.scheme,
    colors: Object.fromEntries(
      COLOR_TOKENS.map((token) => [token, text(colors[token], COLOR, `colors.${token}`)])
    ) as Record<ColorToken, string>,
    fonts: {
      head: text(fonts.head, FONTS, 'fonts.head'),
      ui: text(fonts.ui, FONTS, 'fonts.ui')
    },
    radius: text(skin.radius, RADIUS, 'radius'),
    ornament: text(skin.ornament, ORNAMENT, 'ornament')
  };
}

const kebab = (name: string) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** CSS custom properties of a skin, as consumed by the components. */
export function skinToCssVars(skin: Skin): Record<string, string> {
  return {
    ...Object.fromEntries(
      COLOR_TOKENS.map((token) => [`--${kebab(token)}`, skin.colors[token]] as const)
    ),
    '--font-head': skin.fonts.head,
    '--font-ui': skin.fonts.ui,
    '--radius': skin.radius,
    // A CSS string, or `none` so that no pseudo-element is generated.
    '--ornament': skin.ornament ? `"${skin.ornament}"` : 'none'
  };
}

/** Name in the given locale, else in the reference locale, else the id. */
export function skinName(skin: Skin, locale: string): string {
  return skin.name[locale] ?? skin.name['fr-CA'] ?? skin.id;
}
