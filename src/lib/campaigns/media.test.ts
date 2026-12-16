import { describe, expect, it, vi } from 'vitest';
import { CAMPAIGN_MIGRATIONS } from '$lib/storage/campaign-schema';
import { migrate } from '$lib/storage/migrations';
import { nodeDatabase } from '$lib/storage/testing/node-database';
import { createTrash } from '$lib/trash/trash';
import { editMediaDraft, toEditedMedia } from './draft';
import { mediaFromFile, mediaOf, mediaTrashKind, sortMedia } from './media';
import { createCampaignStore } from './store';
import { MEDIA_LIMITS } from './types';

const picked = (id: string, name = id) => ({ file: `${id}.png`, name });
const made = (id: string, name = id) => mediaFromFile(picked(id, name), 'image', '2026-12-16');

async function setup() {
  const db = nodeDatabase();
  await migrate(db, CAMPAIGN_MIGRATIONS);
  const store = createCampaignStore({
    library: async () => db,
    database: async () => db,
    folders: async () => ['c']
  });
  const erase = vi.fn<(file: string) => Promise<void>>(async () => {});
  const trash = createTrash(async () => db, { image: mediaTrashKind(erase) });
  const deletion = (media: ReturnType<typeof made>) => ({
    kind: media.kind,
    label: media.name,
    payload: media
  });
  return { db, store, erase, trash, deletion };
}

describe('media', () => {
  it('takes its identifier and name from the copied file', () => {
    expect(mediaFromFile(picked('b-0', '  Old map '), 'map', '2026-12-16')).toEqual({
      id: 'b-0',
      kind: 'map',
      name: 'Old map',
      description: '',
      file: 'b-0.png',
      createdAt: '2026-12-16'
    });
    expect(made('b-1', '  ').name).toBe('b-1');
    expect(made('b-2', 'x'.repeat(300)).name).toHaveLength(MEDIA_LIMITS.name);
  });

  it('refuses a change without a name, and keeps the file', () => {
    const media = made('a');
    const draft = editMediaDraft('c', media);
    expect(() => toEditedMedia({ ...draft, name: ' ' }, media)).toThrow();
    expect(toEditedMedia({ ...draft, name: ' Keep ', kind: 'map' }, media)).toEqual({
      ...media,
      name: 'Keep',
      kind: 'map'
    });
  });

  it('sorts by name, numbers read as numbers', () => {
    const media = [made('a', 'Level 10'), made('b', 'Level 2')];
    expect(sortMedia(media, 'en').map((m) => m.name)).toEqual(['Level 2', 'Level 10']);
  });

  it('is stored, changed and removed', async () => {
    const { store } = await setup();
    const media = made('a');
    await store.insertMedia('c', [media, made('b')]);
    await store.updateMedia('c', { ...media, name: 'new', kind: 'map', description: 'd' });
    const changed = { ...media, name: 'new', kind: 'map', description: 'd' };
    expect(await store.findMedia('c', 'a')).toEqual(changed);
    await store.removeMedia('c', 'a');
    expect(await store.findMedia('c', 'a')).toBeUndefined();
    expect(await store.findMedia('c', 'b')).toEqual(made('b'));
  });

  it('leaves out a kind it does not know', async () => {
    const { db, store } = await setup();
    await store.insertMedia('c', [made('a')]);
    await db.batch([{ sql: "UPDATE media SET kind = 'sound'" }]);
    expect(await mediaOf(db)).toEqual([]);
  });

  it('goes to the trash and back without touching its file', async () => {
    const { db, store, erase, trash, deletion } = await setup();
    await store.insertMedia('c', [made('a')]);
    const entry = await trash.move(deletion(made('a')));
    expect(await mediaOf(db)).toEqual([]);
    await trash.restore(entry);
    expect(await mediaOf(db)).toEqual([made('a')]);
    expect(erase).not.toHaveBeenCalled();
  });

  it('erases the file only when the deletion is made permanent', async () => {
    const { store, erase, trash, deletion } = await setup();
    await store.insertMedia('c', [made('a'), made('b')]);
    await trash.purge(await trash.move(deletion(made('a'))));
    expect(erase.mock.calls).toEqual([['a.png']]);
    await trash.move(deletion(made('b')));
    await trash.empty();
    expect(erase.mock.calls).toEqual([['a.png'], ['b.png']]);
    expect(await trash.list()).toEqual([]);
  });

  it('keeps the entry when the file cannot be erased', async () => {
    const { store, erase, trash, deletion } = await setup();
    await store.insertMedia('c', [made('a')]);
    const entry = await trash.move(deletion(made('a')));
    erase.mockRejectedValueOnce(new Error('locked'));
    await expect(trash.purge(entry)).rejects.toThrow('locked');
    expect(await trash.list()).toHaveLength(1);
  });

  it('refuses a payload that is not a media', () => {
    const kind = mediaTrashKind(async () => {});
    for (const payload of [null, {}, { ...made('a'), kind: 'sound' }]) {
      expect(() => kind.restore(payload)).toThrow('Invalid media payload');
    }
  });
});
