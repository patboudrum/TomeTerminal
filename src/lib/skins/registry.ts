import { parseSkin, type Skin } from './skin';

export const DEFAULT_SKIN_ID = 'fantasy';

// Adding a shipped skin = adding a JSON file, no code change.
const files = import.meta.glob<unknown>('./packs/*.json', { eager: true, import: 'default' });

export const SKINS: readonly Skin[] = Object.values(files)
  .map(parseSkin)
  .sort((a, b) => a.id.localeCompare(b.id));

export function findSkin(id: string): Skin | undefined {
  return SKINS.find((skin) => skin.id === id);
}
