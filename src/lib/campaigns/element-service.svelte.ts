/** The elements of the campaigns as the interface changes them. */
import { record } from '$lib/history/undo.svelte';
import { callMain, isDetached, tellMain } from '$lib/windows/client';
import { toElement, type ElementDraft } from './draft';
import { ask, changeCampaigns, refreshCampaigns, toTrash } from './service.svelte';
import { campaignStore as store } from './tauri';

export function saveElement(draft: ElementDraft): Promise<boolean> {
  if (isDetached()) return ask(callMain('elements.save', draft));
  const { campaignId } = draft;
  return changeCampaigns(async () => {
    const before = draft.isNew ? undefined : await store.findElement(campaignId, draft.id);
    if (!draft.isNew && !before) throw new Error('This element is gone');
    const after = toElement(draft, before);
    const write = () =>
      before ? store.updateElement(campaignId, after) : store.insertElement(campaignId, after);
    const revert = () =>
      before
        ? store.updateElement(campaignId, before)
        : store.removeElements(campaignId, [after.id]);
    await write();
    record({
      description: {
        key: before ? 'history.elementEdit' : 'history.elementAdd',
        values: { name: after.name }
      },
      subject: after.id,
      scope: campaignId,
      undo: () => revert().then(refreshCampaigns),
      redo: () => write().then(refreshCampaigns)
    });
  });
}

/** Resolves or reopens. Not recorded for undo: the same button undoes it. */
export function toggleElement(campaignId: string, id: string): Promise<boolean> {
  if (isDetached()) return ask(callMain('elements.toggle', { campaignId, id }));
  return changeCampaigns(async () => {
    const element = await store.findElement(campaignId, id);
    if (element) await store.setElementActive(campaignId, id, !element.active);
  });
}

/** To the trash of the campaign, hence undoable. */
export function deleteElement(campaignId: string, id: string): Promise<void> {
  if (isDetached()) return tellMain('elements.delete', { campaignId, id });
  return changeCampaigns(async () => {
    const element = await store.findElement(campaignId, id);
    if (!element) return;
    await toTrash({
      kind: element.kind,
      label: element.name,
      payload: element,
      campaign: campaignId
    });
  }).then(() => undefined);
}
