/** Goes to the campaigns screen at a given place, in whichever window it is. */
import { goto } from '$app/navigation';
import { resolve } from '$app/paths';
import { emitTo } from '@tauri-apps/api/event';
import { getModule } from '$lib/shell/modules';
import { isDetached, tellMain } from '$lib/windows/client';
import { getDetached } from '$lib/windows/detached.svelte';
import { detachedLabel } from '$lib/windows/label';
import { SHOW_EVENT } from '$lib/windows/protocol';
import { applyTarget, type CampaignTarget } from './target';

export async function showInCampaigns(target: CampaignTarget): Promise<void> {
  // Only the main window knows where the campaigns are shown.
  if (isDetached()) return tellMain('campaigns.show', target);
  if (getDetached().includes('campaigns')) {
    await emitTo(detachedLabel('campaigns'), SHOW_EVENT, target);
  } else {
    applyTarget(target);
  }
  // Going there leads to the other window when it is detached. A scene or element brought into
  // view, or a scene being written, takes the focus itself: navigation must not take it back.
  const takesFocus =
    (target.view === 'story' && Boolean(target.sceneId || target.newSceneIn)) ||
    (target.view === 'elements' && Boolean(target.elementId));
  await goto(resolve(getModule('campaigns').path), { keepFocus: takesFocus });
}
