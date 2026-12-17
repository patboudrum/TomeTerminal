/**
 * The campaigns of the data folder. A campaign is a folder holding its own database; the library
 * only remembers which ones are in the trash.
 */
import type { Database, Row } from '$lib/storage/database';
import { CLEAR_TRASH } from './archive';
import { elementsOf, insertElement, removeElement, toElement } from './elements';
import { insertMedia, mediaOf, removeMedia, toMedia } from './media';
import { deleteMeta, META, writeMeta, type MetaKey } from './meta';
import { buildTree, childLevel } from './story';
import { insertItem, PARENT_COLUMN, removeItem, tableOf } from './trash-kinds';
import type {
  Campaign,
  CampaignElement,
  CampaignMedia,
  Level,
  LoadedCampaign,
  StoryItem,
  StoryNode
} from './types';

export interface CampaignSources {
  library(): Promise<Database>;
  /** Opens the database of a campaign at the current schema, creating it if needed. */
  database(id: string): Promise<Database>;
  /** Identifiers of the campaign folders. */
  folders(): Promise<readonly string[]>;
}

export interface CampaignList {
  /** In the order of their creation. */
  readonly campaigns: readonly LoadedCampaign[];
  /** Folders that could not be read (damaged, or written by a newer version). */
  readonly unreadable: number;
}

const FIELDS = ['genre', 'system', 'language', 'skin', 'aiPrompt', 'createdAt'] as const;

/** The stored definition; the folder name is the identifier, so a copied folder stays usable. */
function parseDefinition(id: string, json: string): Campaign {
  const data = JSON.parse(json) as Partial<Record<keyof Campaign, unknown>> | null;
  if (typeof data?.name !== 'string' || !data.name) throw new Error('Invalid campaign');
  const rest = Object.fromEntries(
    FIELDS.map((key) => [key, typeof data[key] === 'string' ? data[key] : ''])
  );
  return { id, name: data.name, ...rest } as Campaign;
}

const toItem = (level: Level, row: Row): StoryItem => ({
  id: String(row.id),
  parentId: PARENT_COLUMN[level] ? String(row[PARENT_COLUMN[level]]) : '',
  name: String(row.name),
  summary: String(row.summary),
  position: Number(row.position),
  createdAt: String(row.created_at)
});

async function itemsOf(db: Database, level: Level): Promise<StoryItem[]> {
  const rows = await db.query(
    `SELECT * FROM ${tableOf(level)} ORDER BY position, created_at, rowid`
  );
  return rows.map((row) => toItem(level, row));
}

async function treeOf(db: Database): Promise<StoryNode[]> {
  return buildTree({
    scenario: await itemsOf(db, 'scenario'),
    session: await itemsOf(db, 'session'),
    scene: await itemsOf(db, 'scene')
  });
}

async function metaOf(db: Database, key: MetaKey): Promise<string | undefined> {
  const [row] = await db.query('SELECT value FROM meta WHERE key = ?', [key]);
  return row && String(row.value);
}

const setMeta = (db: Database, key: MetaKey, value: string) => db.batch([writeMeta(key, value)]);

export function createCampaignStore(sources: CampaignSources) {
  /** The campaigns that are not in the trash. */
  async function ids(): Promise<string[]> {
    const rows = await (await sources.library()).query('SELECT id FROM deleted_campaigns');
    const deleted = new Set(rows.map((row) => String(row.id)));
    return (await sources.folders()).filter((id) => !deleted.has(id));
  }

  /** Never creates: a campaign erased for good must not come back as an empty folder. */
  async function open(id: string): Promise<Database> {
    if (!(await sources.folders()).includes(id)) throw new Error(`No such campaign: ${id}`);
    return sources.database(id);
  }

  async function definition(db: Database, id: string): Promise<Campaign | undefined> {
    const json = await metaOf(db, META.definition);
    return json === undefined ? undefined : parseDefinition(id, json);
  }

  async function siblings(db: Database, level: Level, parentId: string): Promise<StoryItem[]> {
    return (await itemsOf(db, level)).filter((item) => item.parentId === parentId);
  }

  /** A campaign with all it holds; nothing for a folder without a definition. */
  async function load(id: string): Promise<LoadedCampaign | undefined> {
    const db = await sources.database(id);
    const campaign = await definition(db, id);
    if (!campaign) return undefined;
    return {
      ...campaign,
      archived: (await metaOf(db, META.archived)) !== undefined,
      scenarios: await treeOf(db),
      currentSceneId: (await metaOf(db, META.currentScene)) ?? '',
      elements: await elementsOf(db),
      media: await mediaOf(db),
      tension: Number(await metaOf(db, META.tension)) || 0
    };
  }

  return {
    ids,
    open,

    /** Writes the definition, creating the folder of a new campaign. */
    async save({ id, ...data }: Campaign): Promise<void> {
      await setMeta(await sources.database(id), META.definition, JSON.stringify(data));
    },

    async list(): Promise<CampaignList> {
      const campaigns: LoadedCampaign[] = [];
      let unreadable = 0;
      for (const id of await ids()) {
        try {
          // A folder without a definition is not a campaign (yet).
          const campaign = await load(id);
          if (campaign) campaigns.push(campaign);
        } catch (error) {
          console.error(error);
          unreadable += 1;
        }
      }
      campaigns.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      return { campaigns, unreadable };
    },

    async find(id: string): Promise<Campaign | undefined> {
      return (await sources.folders()).includes(id)
        ? definition(await sources.database(id), id)
        : undefined;
    },

    /** An item with everything under it. */
    async findItem(campaignId: string, level: Level, id: string): Promise<StoryNode | undefined> {
      const tree = await treeOf(await open(campaignId));
      const search = (at: Level, nodes: readonly StoryNode[]): StoryNode | undefined => {
        if (at === level) return nodes.find((node) => node.id === id);
        const next = childLevel(at)!;
        for (const node of nodes) {
          const found = search(next, node.children);
          if (found) return found;
        }
        return undefined;
      };
      return search('scenario', tree);
    },

    /** At the end of its siblings; returns the item with the rank it took. */
    async add(campaignId: string, level: Level, item: StoryItem): Promise<StoryItem> {
      const db = await open(campaignId);
      const last = (await siblings(db, level, item.parentId)).at(-1)?.position ?? -1;
      const placed = { ...item, position: last + 1 };
      await db.batch([insertItem(level, placed)]);
      return placed;
    },

    async insert(campaignId: string, level: Level, item: StoryItem): Promise<void> {
      await (await open(campaignId)).batch([insertItem(level, item)]);
    },

    /** Changes the name and summary only; nothing when the item is gone. */
    async update(campaignId: string, level: Level, { id, name, summary }: StoryItem) {
      await (
        await open(campaignId)
      ).batch([
        {
          sql: `UPDATE ${tableOf(level)} SET name = ?, summary = ? WHERE id = ?`,
          params: [name, summary, id]
        }
      ]);
    },

    /** Fails, losing nothing, when the item still holds something. */
    async remove(campaignId: string, level: Level, id: string): Promise<void> {
      await (await open(campaignId)).batch([removeItem(level, id)]);
    },

    /** One rank up (-1) or down (1) among its siblings; nothing at either end. */
    async move(campaignId: string, level: Level, id: string, step: -1 | 1): Promise<void> {
      const db = await open(campaignId);
      const item = (await itemsOf(db, level)).find((candidate) => candidate.id === id);
      if (!item) return;
      const order = (await siblings(db, level, item.parentId)).map((sibling) => sibling.id);
      const from = order.indexOf(id);
      const to = from + step;
      if (to < 0 || to >= order.length) return;
      [order[from], order[to]] = [order[to]!, order[from]!];
      await db.batch(
        order.map((siblingId, position) => ({
          sql: `UPDATE ${tableOf(level)} SET position = ? WHERE id = ?`,
          params: [position, siblingId]
        }))
      );
    },

    async findElement(campaignId: string, id: string): Promise<CampaignElement | undefined> {
      const [row] = await (
        await open(campaignId)
      ).query('SELECT * FROM elements WHERE id = ?', [id]);
      return row && toElement(row);
    },

    async insertElement(campaignId: string, element: CampaignElement): Promise<void> {
      await (await open(campaignId)).batch([insertElement(element)]);
    },

    /** Changes what the form holds; nothing when the element is gone. */
    async updateElement(campaignId: string, element: CampaignElement) {
      const { id, name, description, player, value, size } = element;
      const former = JSON.stringify(element.formerNames);
      await (
        await open(campaignId)
      ).batch([
        {
          sql: `UPDATE elements SET name = ?, former_names = ?, description = ?, player = ?,
              value = ?, size = ? WHERE id = ?`,
          params: [name, former, description, Number(player), value, size, id]
        }
      ]);
    },

    /** The level of a clock or gauge alone. */
    async setElementValue(campaignId: string, id: string, value: number): Promise<void> {
      await (
        await open(campaignId)
      ).batch([{ sql: 'UPDATE elements SET value = ? WHERE id = ?', params: [value, id] }]);
    },

    async setElementActive(campaignId: string, id: string, active: boolean): Promise<void> {
      await (
        await open(campaignId)
      ).batch([
        { sql: 'UPDATE elements SET active = ? WHERE id = ?', params: [Number(active), id] }
      ]);
    },

    /** Adds several at once; one already there is left as it is. */
    async adoptElements(campaignId: string, elements: readonly CampaignElement[]): Promise<void> {
      await (
        await open(campaignId)
      ).batch(elements.map((element) => insertElement(element, 'INSERT OR IGNORE')));
    },

    async removeElements(campaignId: string, ids: readonly string[]): Promise<void> {
      await (await open(campaignId)).batch(ids.map(removeElement));
    },

    async findMedia(campaignId: string, id: string): Promise<CampaignMedia | undefined> {
      const db = await open(campaignId);
      const [row] = await db.query('SELECT * FROM media WHERE id = ?', [id]);
      return row && toMedia(row);
    },

    /** All of them, or none. */
    async insertMedia(campaignId: string, media: readonly CampaignMedia[]): Promise<void> {
      await (await open(campaignId)).batch(media.map(insertMedia));
    },

    /** Changes what the form holds; nothing when the media is gone. */
    async updateMedia(campaignId: string, { id, kind, name, description }: CampaignMedia) {
      await (
        await open(campaignId)
      ).batch([
        {
          sql: 'UPDATE media SET kind = ?, name = ?, description = ? WHERE id = ?',
          params: [kind, name, description, id]
        }
      ]);
    },

    async removeMedia(campaignId: string, id: string): Promise<void> {
      await (await open(campaignId)).batch([removeMedia(id)]);
    },

    async setTension(campaignId: string, level: number): Promise<void> {
      await setMeta(await open(campaignId), META.tension, String(level));
    },

    /** Empty for none. */
    async setCurrentScene(campaignId: string, sceneId: string): Promise<void> {
      await setMeta(await open(campaignId), META.currentScene, sceneId);
    },

    async setArchived(campaignId: string, archived: boolean): Promise<void> {
      const db = await open(campaignId);
      await db.batch([archived ? writeMeta(META.archived, '1') : deleteMeta(META.archived)]);
    },

    /**
     * Takes in a folder unpacked from an archive: at the current schema, without a trash, not
     * archived. Throws when it does not hold a readable campaign.
     */
    async adopt(id: string): Promise<LoadedCampaign> {
      const db = await open(id);
      await db.batch([CLEAR_TRASH, deleteMeta(META.archived)]);
      const campaign = await load(id);
      if (!campaign) throw new Error('No campaign in this folder');
      return campaign;
    }
  };
}
