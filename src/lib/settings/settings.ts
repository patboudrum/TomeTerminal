/**
 * Content of `settings.json`. Only what the player chose is written: an absent key means "default"
 * (for the language: follow the system). Unknown keys are preserved, so that settings written by
 * a newer version survive.
 */
export type SettingsDocument = Readonly<Record<string, unknown>>;

/** `undefined` means "default": saving it removes the key from the file. */
export interface Preferences {
  readonly locale?: string | undefined;
  readonly skin?: string | undefined;
  readonly density?: string | undefined;
  readonly fontScale?: number | undefined;
  readonly animations?: boolean | undefined;
  readonly dataDir?: string | undefined;
  /** Tags of the random tables to show; none means all of them. */
  readonly tableTags?: readonly string[] | undefined;
  /** Tags of the journal entries to show; none means all of them. */
  readonly journalTags?: readonly string[] | undefined;
  /** The journal listed in the order it was written, under the places of the story. */
  readonly journalTimeline?: boolean | undefined;
  /** Level of the oracle's tension counter; absent when it is off. */
  readonly tension?: number | undefined;
  /** The campaign being played; absent when none is. */
  readonly campaignId?: string | undefined;
  /** The AI assistant is on: nothing leaves the application, nothing is asked, while it is off. */
  readonly aiEnabled?: boolean | undefined;
  /** Which provider answers: `ollama` (absent), `openai` (a server with the API of OpenAI) or `openrouter`. */
  readonly aiProvider?: string | undefined;
  /** Where Ollama listens; absent for the usual `http://localhost:11434`. */
  readonly aiUrl?: string | undefined;
  /** Where the server with the API of OpenAI is, up to its version (`http://localhost:1234/v1`). */
  readonly aiOpenAiUrl?: string | undefined;
  /** The model asked for, as the provider names it. */
  readonly aiModel?: string | undefined;
}

const is = (type: 'string' | 'number' | 'boolean') => (value: unknown) => typeof value === type;

const PREFERENCE_CHECKS: Record<keyof Preferences, (value: unknown) => boolean> = {
  locale: is('string'),
  skin: is('string'),
  density: is('string'),
  fontScale: is('number'),
  animations: is('boolean'),
  dataDir: is('string'),
  tableTags: (value) => Array.isArray(value) && value.every(is('string')),
  journalTags: (value) => Array.isArray(value) && value.every(is('string')),
  journalTimeline: is('boolean'),
  tension: is('number'),
  campaignId: is('string'),
  aiEnabled: is('boolean'),
  aiProvider: is('string'),
  aiUrl: is('string'),
  aiOpenAiUrl: is('string'),
  aiModel: is('string')
};

export function parseSettings(text: string | null): {
  document: SettingsDocument;
  invalid: boolean;
} {
  if (text === null) return { document: {}, invalid: false };
  try {
    const data: unknown = JSON.parse(text);
    if (typeof data === 'object' && data !== null && !Array.isArray(data)) {
      return { document: data as SettingsDocument, invalid: false };
    }
  } catch {
    // Reported below.
  }
  return { document: {}, invalid: true };
}

export function readPreferences(document: SettingsDocument): Preferences {
  return Object.fromEntries(
    Object.entries(PREFERENCE_CHECKS).flatMap(([key, accepts]) => {
      const value = document[key];
      return accepts(value) ? [[key, value]] : [];
    })
  );
}

export function serializeSettings(document: SettingsDocument): string {
  return JSON.stringify(document, null, 2) + '\n';
}
