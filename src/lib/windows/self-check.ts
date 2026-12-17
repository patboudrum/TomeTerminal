/**
 * Smoke test only: opens a real detached window and makes a change from it, which goes to the
 * main window and comes back.
 */
import { invoke } from '@tauri-apps/api/core';
import { exportPlan } from '$lib/campaigns/archive';
import {
  adoptCampaign,
  duplicateCampaign,
  setArchived
} from '$lib/campaigns/archive-service.svelte';
import { newCampaignDraft, newElementDraft, newStoryDraft } from '$lib/campaigns/draft';
import { deleteElement, saveElement, stepElement } from '$lib/campaigns/element-service.svelte';
import { mediaFromFile, type Imported } from '$lib/campaigns/media';
import { addMedia, deleteMedia } from '$lib/campaigns/media-service.svelte';
import { currentScene } from '$lib/campaigns/story';
import { showInCampaigns } from '$lib/campaigns/ui/navigate';
import { LEVELS } from '$lib/campaigns/types';
import {
  deleteCampaign,
  deleteStoryItem,
  getCampaigns,
  getCurrentCampaign,
  saveCampaign,
  saveStoryItem,
  setCampaignTension,
  setCurrentCampaign
} from '$lib/campaigns/service.svelte';
import { tauriCampaignFolders, tauriMedia } from '$lib/storage/tauri';
import { clearRolls, getHistory } from '$lib/dice/history/service.svelte';
import { deleteMacro, getMacros, saveMacro } from '$lib/dice/macros/service.svelte';
import { undo } from '$lib/history/undo.svelte';
import { clearOracleHistory, getOracleHistory } from '$lib/oracles/history/service.svelte';
import { parsePack } from '$lib/oracles/pack';
import { deletePack, getPacks } from '$lib/oracles/packs/service.svelte';
import {
  adoptSceneItems,
  deleteSceneItem,
  getFreeItems,
  getSceneItems,
  saveSceneItem
} from '$lib/oracles/scene/service.svelte';
import { askQuestion, getLastEntry, runGenerator } from '$lib/oracles/ui/oracle.svelte';
import { getLastRoll, roll } from '$lib/dice/ui/roller.svelte';
import { fromDraft, newDraft } from '$lib/tables/library/draft';
import { deleteTable, getTables, saveTable } from '$lib/tables/library/service.svelte';
import { draw, getLastDraw } from '$lib/tables/ui/drawer.svelte';
import { deleteToTrash, getEntries, purgeFromTrash } from '$lib/trash/service.svelte';
import { callMain, ownModule } from './client';
import { detachModule, getDetached } from './detached.svelte';
import { smokeCallReceived } from './host';

const MARK = 'detached window ✓';
const COPY = `${MARK} copy`;

/** A pack as the detached window would read it from a file. */
const SMOKE_PACK = parsePack({
  format: 1,
  id: 'smoke-test',
  name: MARK,
  language: 'en',
  generators: [{ id: 'g', name: MARK, columns: [{ name: 'c', entries: [MARK] }] }]
});

/** In the main window. The native side gives up after its own timeout. */
export async function runWindowSelfCheck(): Promise<void> {
  // What the detached window adds to the oracle must go to the free lists, not to a campaign.
  await setCurrentCampaign(undefined);
  const arrived = smokeCallReceived();
  await detachModule('trash', 'smoke test');
  await arrived;
  if (getLastRoll()?.result.notation !== '2d6') {
    throw new Error('window self-check: the roll of the detached window did not arrive');
  }
  await runHistorySelfCheck();
  await runMacroSelfCheck();
  await runTableSelfCheck();
  await runPackSelfCheck();
  await runOracleSelfCheck();
  await runSceneSelfCheck();
  await runCampaignSelfCheck();
  // Closed from the native side only: the main window must learn of it by itself.
  await invoke('close_module', { module: 'trash' });
  await until(() => !getDetached().includes('trash'), 'the window was not reported closed');
}

/** The roll above was recorded; clearing it goes to the trash, and undo brings it back. */
async function runHistorySelfCheck(): Promise<void> {
  const recorded = () => getHistory()?.rolls.some((entry) => entry.result.notation === '2d6');
  await until(recorded, 'the roll was not recorded');
  await clearRolls();
  await until(() => getHistory()?.total === 0, 'the history was not cleared');
  await undo();
  await until(recorded, 'the cleared history did not come back');
}

/** The macro saved by the detached window is deleted to the trash, and undo brings it back. */
async function runMacroSelfCheck(): Promise<void> {
  const saved = () => getMacros()?.find((macro) => macro.name === MARK);
  await until(() => saved() !== undefined, 'the macro was not saved');
  await deleteMacro(saved()!.id);
  await until(() => saved() === undefined, 'the macro was not deleted');
  await undo();
  await until(() => saved() !== undefined, 'the deleted macro did not come back');
}

/** Same for the table saved and drawn from by the detached window. */
async function runTableSelfCheck(): Promise<void> {
  const saved = () => getTables()?.find((stored) => stored.table.name === MARK);
  await until(() => saved() !== undefined, 'the table was not saved');
  await until(() => getLastDraw()?.results[0]?.tableName === MARK, 'the draw did not arrive');
  await deleteTable(saved()!.table.id);
  await until(() => saved() === undefined, 'the table was not deleted');
  await undo();
  await until(() => saved() !== undefined, 'the deleted table did not come back');
}

/** The question asked by the detached window: recorded, cleared, and back with undo. */
async function runOracleSelfCheck(): Promise<void> {
  const recorded = () => getOracleHistory()?.entries.some((entry) => entry.question === MARK);
  await until(recorded, 'the oracle entry was not recorded');
  await clearOracleHistory();
  await until(() => getOracleHistory()?.total === 0, 'the oracle history was not cleared');
  await undo();
  await until(recorded, 'the cleared oracle history did not come back');
}

/** The pack imported by the detached window, and what it generated with it. */
async function runPackSelfCheck(): Promise<void> {
  const saved = () => getPacks()?.some((pack) => pack.name === MARK);
  await until(saved, 'the pack was not saved');
  await until(() => getLastEntry()?.generated?.name === MARK, 'the generation did not arrive');
  await until(
    () => getOracleHistory()?.entries.some((entry) => entry.generated?.name === MARK),
    'what was generated was not recorded'
  );
  await deletePack(SMOKE_PACK.id);
  await until(() => !saved(), 'the pack was not deleted');
  await undo();
  await until(saved, 'the deleted pack did not come back');
}

/** The thread added by the detached window: deleted to the trash, and back with undo. */
async function runSceneSelfCheck(): Promise<void> {
  // The thread was added before any campaign: its free list is the one to look at.
  await setCurrentCampaign(undefined);
  const saved = () => getSceneItems()?.find((item) => item.name === MARK);
  await until(() => saved() !== undefined, 'the thread was not saved');
  await deleteSceneItem(saved()!.id);
  await until(() => saved() === undefined, 'the thread was not deleted');
  await undo();
  await until(() => saved() !== undefined, 'the deleted thread did not come back');
}

/** The free thread joins the campaign; a clock moves; an element goes to its trash and back. */
async function runElementSelfCheck(id: string): Promise<void> {
  const campaign = () => getCampaigns()?.find((item) => item.id === id);
  const element = () => campaign()?.elements.find((item) => item.kind === 'location');
  await until(() => element() !== undefined, 'the element was not saved');
  await until(() => campaign()?.tension === 3, 'the tension was not saved');

  const clock = () => campaign()?.elements.find((item) => item.kind === 'clock');
  await until(() => clock()?.value === 1, 'the clock did not advance');
  // At once, as two quick clicks: both must count.
  const clockId = clock()!.id;
  await Promise.all([stepElement(id, clockId, 1), stepElement(id, clockId, 1)]);
  await until(() => clock()?.value === 3, 'the clock lost a step');
  await undo();
  await until(() => clock()?.value === 2, 'the step was not undone');

  const free = getFreeItems()!.length;
  await adoptSceneItems();
  await until(
    () => getFreeItems()?.length === 0 && getSceneItems()?.some((item) => item.name === MARK),
    'the free thread did not join the campaign'
  );
  await undo();
  await until(() => getFreeItems()?.length === free, 'the thread did not leave the campaign again');

  await deleteElement(id, element()!.id);
  await until(() => element() === undefined, 'the element was not deleted');
  await undo();
  await until(() => element() !== undefined, 'the deleted element did not come back');
}

/**
 * The picture added by the detached window: shown through `media://` under the real CSP, to the
 * trash and back, then erased for good.
 */
async function runMediaSelfCheck(id: string): Promise<void> {
  const media = () => getCampaigns()?.find((item) => item.id === id)?.media[0];
  await until(() => media() !== undefined, 'the picture was not saved');
  const { id: mediaId, file } = media()!;
  const url = tauriMedia.url(id, file);
  if (!(await loads(url))) throw new Error('window self-check: the picture cannot be shown');

  await deleteMedia(id, mediaId);
  await until(() => media() === undefined, 'the picture was not deleted');
  await undo();
  await until(() => media() !== undefined, 'the deleted picture did not come back');

  await deleteMedia(id, mediaId);
  // The entry holds the media itself: the clock and the location are in the same trash.
  const entry = () => getEntries()?.find((item) => item.kind === 'image');
  await until(() => entry() !== undefined, 'the picture is not in the trash');
  await purgeFromTrash(entry()!.id);
  await until(() => entry() === undefined, 'the picture stayed in the trash');
  // Another address, so that no cache answers.
  if (await loads(`${url}?erased`)) {
    throw new Error('window self-check: the file of the picture was not erased');
  }
}

const loads = (url: string) =>
  new Promise<boolean>((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image.naturalWidth > 0);
    image.onerror = () => resolve(false);
    image.src = url;
  });

/**
 * The dashboard shows the campaign, and resuming it brings its scene into view: in this window,
 * then in the campaigns window once that module is detached.
 */
async function runDashboardSelfCheck(id: string): Promise<void> {
  const resume = () => document.querySelector<HTMLElement>('main header button');
  await until(
    () => document.querySelector('main h2')?.textContent === MARK && resume() !== null,
    'the dashboard does not show the campaign'
  );
  resume()!.click();
  await until(sceneHasFocus, 'resuming did not lead to the scene');

  const ready = smokeCallReceived();
  await detachModule('campaigns', 'smoke test');
  await ready;
  const shown = smokeCallReceived();
  const campaign = getCampaigns()!.find((item) => item.id === id)!;
  await showInCampaigns({ view: 'story', campaignId: id, sceneId: campaign.currentSceneId });
  await shown;
  await invoke('close_module', { module: 'campaigns' });
  await until(() => !getDetached().includes('campaigns'), 'the campaigns window stayed');
}

/**
 * What the campaigns window made of the campaign: an archived template copy, and a second
 * campaign exported to a zip and imported back. Both are then erased for good.
 */
async function runArchiveSelfCheck(id: string): Promise<void> {
  const all = () => getCampaigns() ?? [];
  const original = () => all().find((item) => item.id === id)!;
  const copy = () => all().find((item) => item.name === COPY);
  const imported = () => all().find((item) => item.name === MARK && item.id !== id);
  await until(() => copy()?.archived, 'the campaign was not copied and archived');
  await until(() => imported() !== undefined, 'the exported campaign did not come back');

  const template = copy()!;
  const story = template.scenarios.map((scenario) => scenario.children.length);
  const counters = template.elements.map((element) => element.value);
  if (story.join() !== '0' || counters.some((value) => value !== 0) || template.tension !== 0) {
    throw new Error('window self-check: the template kept what was played');
  }

  const back = imported()!;
  const contents = ({ scenarios, currentSceneId, elements, media, tension }: typeof back) =>
    JSON.stringify([scenarios, currentSceneId, elements, media, tension]);
  if (back.archived || contents(back) !== contents(original())) {
    throw new Error('window self-check: the imported campaign differs from the exported one');
  }
  for (const campaign of [template, back]) {
    if (!(await loads(tauriMedia.url(campaign.id, campaign.media[0]!.file)))) {
      throw new Error('window self-check: the picture of a copy cannot be shown');
    }
  }

  await undo();
  await until(() => imported() === undefined, 'the import was not undone');
  await deleteCampaign(template.id);
  const entries = () => getEntries()?.filter((item) => item.kind === 'campaign') ?? [];
  await until(() => entries().length === 2, 'the copies are not in the trash');
  for (const entry of entries()) await purgeFromTrash(entry.id);
  await until(() => entries().length === 0, 'the copies stayed in the trash');
  const folders = await tauriCampaignFolders.list();
  if (folders.includes(template.id) || folders.includes(back.id)) {
    throw new Error('window self-check: the folder of a copy was not erased');
  }
}

/** In a detached window: a picture of our own, in place of the file dialog. */
async function addPicture(campaignId: string): Promise<void> {
  const picked = await invoke<Imported>('smoke_add_media', {
    campaign: campaignId,
    batch: crypto.randomUUID()
  });
  const media = picked.added.map((file) => mediaFromFile(file, 'image'));
  if (!(await addMedia({ campaignId, media }))) throw new Error('the picture was not saved');
}

/** In the campaigns window: copies, archives, exports and imports, through the main window. */
async function copyFromDetached(): Promise<void> {
  const campaign = () => getCampaigns()?.find((item) => item.name === MARK);
  await until(() => campaign() !== undefined, 'the campaigns window has no campaign');
  const { id } = campaign()!;
  // The one added at the start was erased for good: the copies need one to carry.
  await addPicture(id);
  await until(() => campaign()?.media.length === 1, 'the picture never came back');
  const copyId = crypto.randomUUID();
  if (!(await duplicateCampaign({ id, copyId, name: COPY, mode: 'template' }))) {
    throw new Error('the campaign was not copied');
  }
  await setArchived(copyId, true);
  const target = crypto.randomUUID();
  await invoke('smoke_archive', { campaign: id, target, plan: exportPlan() });
  await adoptCampaign(target);
}

const sceneHasFocus = () =>
  document.activeElement?.matches('li') && document.activeElement.textContent?.includes(MARK);

/**
 * The campaign made by the detached window: its story and then itself go to their trashes and
 * come back, a roll notes where it was made, and a permanent deletion erases the folder.
 */
async function runCampaignSelfCheck(): Promise<void> {
  const saved = () => getCampaigns()?.find((campaign) => campaign.name === MARK);
  const scenario = () => saved()?.scenarios.find((item) => item.name === MARK);
  const scene = () => scenario()?.children[0]?.children[0];
  await until(() => scene() !== undefined, 'the campaign and its scene were not saved');
  const { id } = saved()!;
  await setCurrentCampaign(id);
  await until(() => getCurrentCampaign()?.id === id, 'the new campaign is not the current one');
  await until(() => currentScene(saved())?.scene.name === MARK, 'the new scene is not played');

  roll('1d20');
  const noted = () =>
    getHistory()?.rolls.some(
      (entry) => entry.result.notation === '1d20' && entry.context?.scene === MARK
    );
  await until(noted, 'the roll did not note the scene');

  // With its session and scene, under the foreign keys of the database.
  await deleteStoryItem({ campaignId: id, level: 'scenario', id: scenario()!.id });
  await until(() => scenario() === undefined, 'the scenario was not deleted');
  await undo();
  await until(() => scene() !== undefined, 'the deleted scenario did not come back whole');

  await runElementSelfCheck(id);
  await runMediaSelfCheck(id);
  await runDashboardSelfCheck(id);
  await runArchiveSelfCheck(id);

  await deleteCampaign(id);
  await until(() => saved() === undefined, 'the campaign was not deleted');
  await undo();
  await until(() => scene() !== undefined, 'the deleted campaign did not come back');

  await deleteCampaign(id);
  const entry = () => getEntries()?.find((item) => item.kind === 'campaign');
  await until(() => entry() !== undefined, 'the campaign is not in the trash');
  await purgeFromTrash(entry()!.id);
  await until(() => entry() === undefined, 'the campaign stayed in the trash');
  if ((await tauriCampaignFolders.list()).includes(id)) {
    throw new Error('window self-check: the folder of the campaign was not erased');
  }
}

async function until(condition: () => boolean | undefined, failure: string): Promise<void> {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (condition()) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`window self-check: ${failure}`);
}

/** In the detached window; does nothing outside the smoke test. */
export async function runDetachedSelfCheck(): Promise<void> {
  if (!(await invoke<boolean>('is_smoke_test'))) return;
  try {
    if (ownModule === 'campaigns') {
      // Ready to be asked, then asked: see `runDashboardSelfCheck`.
      await callMain('smoke');
      await until(sceneHasFocus, 'the campaigns window did not show the scene');
      await copyFromDetached();
      await callMain('smoke');
      return;
    }
    // Sent before the report below, so the main window has it by then.
    const rejected = roll('2d6');
    if (rejected) throw rejected;
    await saveMacro({ name: MARK, notation: '1d6' });
    const table = { ...newDraft(), name: MARK };
    table.entries[0]!.text = MARK;
    if (!(await saveTable(table))) throw new Error('the table was not saved');
    draw(fromDraft(table).table);
    askQuestion(MARK, 'even');
    await callMain('packs.save', SMOKE_PACK);
    await until(() => getPacks()?.some((pack) => pack.name === MARK), 'the pack never came back');
    runGenerator(SMOKE_PACK.id, 'g');
    await saveSceneItem({ kind: 'thread', name: MARK });
    const campaign = { ...newCampaignDraft('en'), name: MARK };
    if (!(await saveCampaign(campaign))) throw new Error('the campaign was not saved');
    let parentId = '';
    for (const level of LEVELS) {
      const item = newStoryDraft(level, campaign.id, parentId, MARK);
      if (!(await saveStoryItem(item))) throw new Error(`the ${level} was not saved`);
      parentId = item.id;
    }
    const element = { ...newElementDraft(campaign.id, 'location'), name: MARK };
    if (!(await saveElement(element))) throw new Error('the element was not saved');
    const clock = { ...newElementDraft(campaign.id, 'clock'), name: MARK };
    if (!(await saveElement(clock))) throw new Error('the clock was not saved');
    await callMain('elements.step', { campaignId: campaign.id, id: clock.id, step: 1 });
    await setCampaignTension(campaign.id, 3);
    await addPicture(campaign.id);
    await deleteToTrash({ kind: 'sample', label: MARK, payload: null });
    await until(
      () => getEntries()?.some((entry) => entry.label === MARK),
      'the change never came back'
    );
    await callMain('smoke');
  } catch (error) {
    await invoke('app_failed', { message: String(error) });
  }
}
