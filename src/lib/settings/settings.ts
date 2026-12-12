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
}

const PREFERENCE_TYPES: Record<keyof Preferences, 'string' | 'number' | 'boolean'> = {
  locale: 'string',
  skin: 'string',
  density: 'string',
  fontScale: 'number',
  animations: 'boolean',
  dataDir: 'string'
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
    Object.entries(PREFERENCE_TYPES).flatMap(([key, type]) => {
      const value = document[key];
      return typeof value === type ? [[key, value]] : [];
    })
  );
}

export function serializeSettings(document: SettingsDocument): string {
  return JSON.stringify(document, null, 2) + '\n';
}
