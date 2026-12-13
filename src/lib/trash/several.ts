/** Several trashes (the library's and one per campaign) seen as one. */
import type { createTrash, Deletion, TrashEntry } from './trash';

export type Trash = ReturnType<typeof createTrash>;

/** An entry, and the campaign whose trash holds it; none for the library. */
export type PlacedEntry = TrashEntry & { readonly campaign?: string };

export type PlacedDeletion = Deletion & { readonly campaign?: string };

export function createTrashes(
  campaigns: () => Promise<readonly string[]>,
  trashOf: (campaign?: string) => Trash
) {
  async function listOf(campaign?: string): Promise<PlacedEntry[]> {
    const entries = await trashOf(campaign).list();
    return campaign ? entries.map((entry) => ({ ...entry, campaign })) : entries;
  }

  return {
    /** Most recently deleted first. An unreadable campaign is left out; the library must open. */
    async list(): Promise<PlacedEntry[]> {
      const entries = await listOf();
      for (const campaign of await campaigns()) {
        try {
          entries.push(...(await listOf(campaign)));
        } catch (error) {
          console.error(error);
        }
      }
      return entries.sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));
    },

    /** Empties every trash that holds one of these entries. */
    async empty(entries: readonly PlacedEntry[]): Promise<void> {
      // Campaign contents first: the library's may erase whole campaigns.
      const places = new Set(entries.map((entry) => entry.campaign));
      for (const campaign of [...places].sort((a) => (a ? -1 : 1))) {
        await trashOf(campaign).empty();
      }
    }
  };
}
