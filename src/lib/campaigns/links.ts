/** How a name written in a text finds an element of its campaign (ADR-040). Pure. */
import { fold } from '$lib/commands/search';
import { ELEMENT_KINDS, type CampaignElement } from './types';

/** Former names kept for an element: the latest ones. */
const FORMER_NAMES = 20;

/** Names that are the same for a link: case, accents and spacing aside. */
export const linkKey = (name: string): string => fold(name).replace(/\s+/g, ' ').trim();

/** Whether a name can be written between `[[` and `]]`. */
export const linkable = (name: string): boolean => !/[[\]|\n]/.test(name);

/** Which element wins when several share a name: what is still in play, then by kind. */
const ranked = (elements: readonly CampaignElement[]): CampaignElement[] =>
  [...elements].sort(
    (a, b) =>
      Number(b.active) - Number(a.active) ||
      ELEMENT_KINDS.indexOf(a.kind) - ELEMENT_KINDS.indexOf(b.kind)
  );

/** A name in use comes before one that was given up. */
export function findLinked(
  elements: readonly CampaignElement[],
  name: string
): CampaignElement | undefined {
  const key = linkKey(name);
  if (!key) return undefined;
  const candidates = ranked(elements);
  return (
    candidates.find((element) => linkKey(element.name) === key) ??
    candidates.find((element) => element.formerNames.some((former) => linkKey(former) === key))
  );
}

/**
 * What can be offered while a link is typed: only elements their name leads to, those starting
 * with what is typed first.
 */
export function suggestLinks(
  elements: readonly CampaignElement[],
  typed: string,
  locale: string
): CampaignElement[] {
  const key = linkKey(typed);
  const starts = (element: CampaignElement) => Number(linkKey(element.name).startsWith(key));
  return elements
    .filter(
      (element) =>
        linkable(element.name) &&
        linkKey(element.name).includes(key) &&
        findLinked(elements, element.name)?.id === element.id
    )
    .sort(
      (a, b) => starts(b) - starts(a) || a.name.localeCompare(b.name, locale, { numeric: true })
    );
}

/** The former names of an element once it is called `name`. */
export function formerNamesAfter(
  existing: Pick<CampaignElement, 'name' | 'formerNames'> | undefined,
  name: string
): string[] {
  if (!existing) return [];
  const names = new Map(
    [...existing.formerNames, existing.name].map((former) => [linkKey(former), former])
  );
  names.delete(linkKey(name));
  return [...names.values()].slice(-FORMER_NAMES);
}
