/**
 * The campaigns of the data folder. A campaign is a folder holding its own database; the library
 * only remembers which ones are in the trash.
 */
import type { Database, Row } from '$lib/storage/database';
import { insertScenario, removeScenario } from './trash-kinds';
import type { Campaign, LoadedCampaign, Scenario } from './types';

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

const DEFINITION = 'campaign';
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

const toScenario = (row: Row): Scenario => ({
  id: String(row.id),
  name: String(row.name),
  summary: String(row.summary),
  position: Number(row.position),
  createdAt: String(row.created_at)
});

const scenariosOf = async (db: Database): Promise<Scenario[]> =>
  (await db.query('SELECT * FROM scenarios ORDER BY position, created_at, rowid')).map(toScenario);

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
    const [row] = await db.query('SELECT value FROM meta WHERE key = ?', [DEFINITION]);
    return row && parseDefinition(id, String(row.value));
  }

  /** Writes the definition, creating the folder of a new campaign. */
  async function save({ id, ...data }: Campaign): Promise<void> {
    await (
      await sources.database(id)
    ).batch([
      {
        sql: 'INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)',
        params: [DEFINITION, JSON.stringify(data)]
      }
    ]);
  }

  return {
    ids,
    open,
    save,

    async list(): Promise<CampaignList> {
      const campaigns: LoadedCampaign[] = [];
      let unreadable = 0;
      for (const id of await ids()) {
        try {
          const db = await sources.database(id);
          const campaign = await definition(db, id);
          // A folder without a definition is not a campaign (yet).
          if (campaign) campaigns.push({ ...campaign, scenarios: await scenariosOf(db) });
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

    async findScenario(campaignId: string, id: string): Promise<Scenario | undefined> {
      const db = await open(campaignId);
      const [row] = await db.query('SELECT * FROM scenarios WHERE id = ?', [id]);
      return row && toScenario(row);
    },

    /** At the end of the list; returns the scenario with the rank it took. */
    async addScenario(campaignId: string, scenario: Scenario): Promise<Scenario> {
      const db = await open(campaignId);
      const [row] = await db.query('SELECT MAX(position) AS last FROM scenarios');
      const placed = { ...scenario, position: Number(row?.last ?? -1) + 1 };
      await db.batch([insertScenario(placed)]);
      return placed;
    },

    async insertScenario(campaignId: string, scenario: Scenario): Promise<void> {
      await (await open(campaignId)).batch([insertScenario(scenario)]);
    },

    /** Changes the name and summary only; nothing when the scenario is gone. */
    async updateScenario(campaignId: string, { id, name, summary }: Scenario): Promise<void> {
      await (
        await open(campaignId)
      ).batch([
        {
          sql: 'UPDATE scenarios SET name = ?, summary = ? WHERE id = ?',
          params: [name, summary, id]
        }
      ]);
    },

    async removeScenario(campaignId: string, id: string): Promise<void> {
      await (await open(campaignId)).batch([removeScenario(id)]);
    },

    /** One rank up (-1) or down (1); nothing at either end. */
    async moveScenario(campaignId: string, id: string, step: -1 | 1): Promise<void> {
      const db = await open(campaignId);
      const order = (await scenariosOf(db)).map((scenario) => scenario.id);
      const from = order.indexOf(id);
      const to = from + step;
      if (from < 0 || to < 0 || to >= order.length) return;
      [order[from], order[to]] = [order[to]!, order[from]!];
      await db.batch(
        order.map((scenarioId, position) => ({
          sql: 'UPDATE scenarios SET position = ? WHERE id = ?',
          params: [position, scenarioId]
        }))
      );
    }
  };
}
