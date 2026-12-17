/** Tags to file things under: typed with commas, filtered with checkboxes. Pure. */

export interface Tagged {
  readonly tags: readonly string[];
}

/** Stands for what has no tag at all: no real tag is empty. */
export const UNTAGGED = '';

const sameTag = (tag: string) => tag.toLowerCase();

/** Each tag once, whatever its case. */
export function splitTags(typed: string): string[] {
  const tags = new Map<string, string>();
  for (const part of typed.split(',')) {
    const tag = part.trim();
    if (tag && !tags.has(sameTag(tag))) tags.set(sameTag(tag), tag);
  }
  return [...tags.values()];
}

const tagsOf = ({ tags }: Tagged): readonly string[] => (tags.length > 0 ? tags : [UNTAGGED]);

/** Each tag in use once, whatever its case, by name; then `UNTAGGED` when something has none. */
export function tagNames(items: readonly Tagged[], locale: string): string[] {
  const names = new Map<string, string>();
  for (const tag of items.flatMap(tagsOf)) {
    if (!names.has(sameTag(tag))) names.set(sameTag(tag), tag);
  }
  const untagged = names.delete(UNTAGGED);
  const sorted = [...names.values()].sort(
    new Intl.Collator(locale, { sensitivity: 'base', numeric: true }).compare
  );
  return untagged ? [...sorted, UNTAGGED] : sorted;
}

export const isChecked = (checked: readonly string[], tag: string): boolean =>
  checked.some((other) => sameTag(other) === sameTag(tag));

export const toggleTag = (checked: readonly string[], tag: string): string[] =>
  isChecked(checked, tag)
    ? checked.filter((other) => sameTag(other) !== sameTag(tag))
    : [...checked, tag];

/**
 * What carries one of the checked tags. A checked tag that nothing carries any more has no box to
 * uncheck, so it is ignored.
 */
export function filterByTags<T extends Tagged>(
  items: readonly T[],
  checked: readonly string[]
): readonly T[] {
  const inUse = new Set(items.flatMap(tagsOf).map(sameTag));
  const wanted = new Set(checked.map(sameTag).filter((tag) => inUse.has(tag)));
  if (wanted.size === 0) return items;
  return items.filter((item) => tagsOf(item).some((tag) => wanted.has(sameTag(tag))));
}
