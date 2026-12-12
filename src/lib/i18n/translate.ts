import { IntlMessageFormat } from 'intl-messageformat';

export type MessageValues = Record<string, string | number | Date>;

export interface Catalog<K extends string> {
  readonly locale: string;
  readonly messages: Readonly<Partial<Record<K, string>>>;
}

/**
 * Builds the ICU MessageFormat lookup of one locale. A message missing from the locale comes from
 * the fallback; a message that cannot be formatted is returned as written, never thrown.
 */
export function createTranslator<K extends string>(
  catalog: Catalog<K>,
  fallback: Catalog<K>
): (key: K, values?: MessageValues) => string {
  const compiled = new Map<K, IntlMessageFormat>();

  return (key, values) => {
    const source = catalog.messages[key] === undefined ? fallback : catalog;
    const message = source.messages[key] ?? key;
    try {
      let format = compiled.get(key);
      if (!format) {
        format = new IntlMessageFormat(message, source.locale, undefined, { ignoreTag: true });
        compiled.set(key, format);
      }
      return String(format.format(values));
    } catch {
      return message;
    }
  };
}
