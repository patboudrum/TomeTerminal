const language = (tag: string) => tag.split('-')[0]?.toLowerCase();

/**
 * First available locale matching the system preferences, in order: same tag, else same language
 * (so fr-FR gets fr-CA). `fallback` when none of the preferred languages is available.
 */
export function pickLocale(
  preferred: readonly string[],
  available: readonly string[],
  fallback: string
): string {
  for (const tag of preferred) {
    const match =
      available.find((locale) => locale.toLowerCase() === tag.toLowerCase()) ??
      available.find((locale) => language(locale) === language(tag));
    if (match) return match;
  }
  return fallback;
}
