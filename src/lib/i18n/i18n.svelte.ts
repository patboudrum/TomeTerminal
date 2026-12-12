import {
  CATALOGS,
  LOCALES,
  REFERENCE_LOCALE,
  REFERENCE_MESSAGES,
  type MessageKey
} from './catalogs';
import { pickLocale } from './detect';
import { createTranslator, type MessageValues } from './translate';

/** Used when the system speaks none of our languages. */
const UNSUPPORTED_SYSTEM_LOCALE = 'en';

const reference = { locale: REFERENCE_LOCALE, messages: REFERENCE_MESSAGES };

const translators = Object.fromEntries(
  LOCALES.map((locale) => [
    locale,
    createTranslator<MessageKey>({ locale, messages: CATALOGS[locale] ?? {} }, reference)
  ])
);

// Reactive: every template or `$derived` calling t() or a formatter updates on setLocale().
let current = $state(
  pickLocale(
    typeof navigator === 'undefined' ? [] : navigator.languages,
    LOCALES,
    UNSUPPORTED_SYSTEM_LOCALE
  )
);

export function getLocale(): string {
  return current;
}

export function setLocale(locale: string): void {
  if (LOCALES.includes(locale)) current = locale;
}

export function t(key: MessageKey, values?: MessageValues): string {
  return translators[current]?.(key, values) ?? key;
}

/** Name of a language, written in that language. */
export function languageName(locale: string): string {
  return CATALOGS[locale]?.['language.name'] ?? locale;
}

export function formatDate(
  date: Date,
  options: Intl.DateTimeFormatOptions = { dateStyle: 'long' }
): string {
  return new Intl.DateTimeFormat(current, options).format(date);
}

export function formatNumber(value: number, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(current, options).format(value);
}
