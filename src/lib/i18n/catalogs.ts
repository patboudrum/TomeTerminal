import reference from './locales/fr-CA.json';

/** fr-CA is the reference: it defines the keys and fills the gaps of the other locales. */
export const REFERENCE_LOCALE = 'fr-CA';

export type MessageKey = keyof typeof reference;

// Adding a language = adding a JSON file named after its BCP 47 tag, no code change.
const files = import.meta.glob<Record<string, string>>('./locales/*.json', {
  eager: true,
  import: 'default'
});

export const CATALOGS: Readonly<Record<string, Record<string, string>>> = Object.fromEntries(
  Object.entries(files).map(([path, messages]) => [
    path.slice('./locales/'.length, -'.json'.length),
    messages
  ])
);

export const LOCALES: readonly string[] = Object.keys(CATALOGS).sort();

export const REFERENCE_MESSAGES: Readonly<Record<MessageKey, string>> = reference;
