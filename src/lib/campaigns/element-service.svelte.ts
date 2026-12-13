/** The elements of the campaigns as the interface changes them. */
import { record } from '$lib/history/undo.svelte';
import { callMain, isDetached, tellMain } from '$lib/windows/client';
import { toElement, type ElementDraft } from './draft';
import { clampValue, isProgressKind } from './progress';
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

/** One after the other: two quick clicks must count twice. */
let stepping: Promise<unknown> = Promise.resolve();

/** One segment or point up (1) or down (-1), undoably; nothing at either end. */
export function stepElement(campaignId: string, id: string, step: 1 | -1): Promise<boolean> {
  if (isDetached()) return ask(callMain('elements.step', { campaignId, id, step }));
  const done = stepping.then(() =>
    changeCampaigns(async () => {
      const element = await store.findElement(campaignId, id);
      if (!element || !isProgressKind(element.kind)) return;
      const { name, size, value: before } = element;
      const after = clampValue(clampValue(before, size) + step, size);
      if (after === before) return;
      const write = (value: number) => store.setElementValue(campaignId, id, value);
      await write(after);
      record({
        description: { key: 'history.elementStep', values: { name } },
        subject: id,
        scope: campaignId,
        undo: () => write(before).then(refreshCampaigns),
        redo: () => write(after).then(refreshCampaigns)
      });
    })
  );
  stepping = done;
  return done;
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
