/** The pictures and maps of the campaigns as the interface changes them. */
import { record } from '$lib/history/undo.svelte';
import { tauriMedia, type FileFilter } from '$lib/storage/tauri';
import { discard, recover } from '$lib/trash/service.svelte';
import { callMain, isDetached, tellMain } from '$lib/windows/client';
import { toEditedMedia, type MediaDraft } from './draft';
import { mediaFromFile, type Imported } from './media';
import { ask, changeCampaigns, refreshCampaigns, toTrash } from './service.svelte';
import { campaignStore as store } from './tauri';
import type { CampaignMedia, MediaKind } from './types';

/** What an import could not take. */
export type Refusals = Imported['refused'];

export interface MediaAddition {
  readonly campaignId: string;
  readonly media: readonly CampaignMedia[];
}

/**
 * Asks for images, in a dialog of this window, and adds them to the campaign. Returns those it
 * refused (none when the player gives up); throws when nothing could be imported or recorded.
 */
export async function pickMedia(
  campaignId: string,
  kind: MediaKind,
  title: string,
  filters: readonly FileFilter[]
): Promise<Refusals> {
  const imported = await tauriMedia.pick(campaignId, crypto.randomUUID(), title, filters);
  if (!imported) return [];
  const media = imported.added.map((file) => mediaFromFile(file, kind));
  if (media.length > 0 && !(await addMedia({ campaignId, media }))) {
    throw new Error('The media were not added');
  }
  return imported.refused;
}

/** Records files already copied into the folder of the campaign. Undoable, one by one. */
export function addMedia(addition: MediaAddition): Promise<boolean> {
  if (isDetached()) return ask(callMain('media.add', addition));
  const { campaignId, media } = addition;
  return changeCampaigns(async () => {
    try {
      await store.insertMedia(campaignId, media);
    } catch (error) {
      // Copies that nothing names would stay in the folder for good.
      await Promise.all(media.map(({ file }) => tauriMedia.remove(campaignId, file)));
      throw error;
    }
    for (const added of media) recordAddition(campaignId, added);
  });
}

/** Undoing an addition puts the media in the trash, so that its file is never left unnamed. */
function recordAddition(campaignId: string, { id, name }: CampaignMedia): void {
  let trashed: string | undefined;
  record({
    description: { key: 'history.mediaAdd', values: { name } },
    subject: id,
    scope: campaignId,
    undo: async () => {
      // As it is now: it may have been changed, or already deleted.
      const media = await store.findMedia(campaignId, id);
      if (media) trashed = await discard(deletionOf(campaignId, media), trashed);
      await refreshCampaigns();
    },
    redo: async () => {
      if (trashed && !(await store.findMedia(campaignId, id))) {
        await recover(trashed, campaignId);
      }
      await refreshCampaigns();
    }
  });
}

const deletionOf = (campaign: string, media: CampaignMedia) => ({
  kind: media.kind,
  label: media.name,
  payload: media,
  campaign
});

export function saveMedia(draft: MediaDraft): Promise<boolean> {
  if (isDetached()) return ask(callMain('media.save', draft));
  const { campaignId, id } = draft;
  return changeCampaigns(async () => {
    const before = await store.findMedia(campaignId, id);
    if (!before) throw new Error('This media is gone');
    const after = toEditedMedia(draft, before);
    await store.updateMedia(campaignId, after);
    record({
      description: { key: 'history.mediaEdit', values: { name: after.name } },
      subject: id,
      scope: campaignId,
      undo: () => store.updateMedia(campaignId, before).then(refreshCampaigns),
      redo: () => store.updateMedia(campaignId, after).then(refreshCampaigns)
    });
  });
}

/** To the trash of the campaign, hence undoable: the file stays until the trash is emptied. */
export function deleteMedia(campaignId: string, id: string): Promise<void> {
  if (isDetached()) return tellMain('media.delete', { campaignId, id });
  return changeCampaigns(async () => {
    const media = await store.findMedia(campaignId, id);
    if (media) await toTrash(deletionOf(campaignId, media));
  }).then(() => undefined);
}
