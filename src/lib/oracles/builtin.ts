/** The generators that come with the application, one file per language. */
import { REFERENCE_LOCALE } from '$lib/i18n/catalogs';
import { parsePack, type OraclePack } from './pack';

/** No imported pack may take it. */
export const BUILTIN_PACK_ID = 'tome-generators';

// Adding a language = adding a JSON file named after its BCP 47 tag, as for the interface.
const files = import.meta.glob<unknown>('./builtin/*.json', { eager: true, import: 'default' });

export const BUILTIN_PACKS: Readonly<Record<string, OraclePack>> = Object.fromEntries(
  Object.entries(files).map(([path, data]) => [
    path.slice('./builtin/'.length, -'.json'.length),
    parsePack(data)
  ])
);

export const builtinPack = (locale: string): OraclePack =>
  BUILTIN_PACKS[locale] ?? BUILTIN_PACKS[REFERENCE_LOCALE]!;

/** A copy to edit and import: under its own id, which the application accepts. */
export const exportableCopy = (pack: OraclePack): OraclePack =>
  pack.id === BUILTIN_PACK_ID ? { ...pack, id: `my-${pack.id}` } : pack;
