/**
 * Content of `settings.json`. Only what the player chose is written: an absent key means "default"
 * (for the language: follow the system). Unknown keys are preserved, so that settings written by
 * a newer version survive.
 */
export type SettingsDocument = Readonly<Record<string, unknown>>;

export interface Preferences {
  readonly locale?: string;
  readonly skin?: string;
  readonly density?: string;
}

const PREFERENCE_KEYS = ['locale', 'skin', 'density'] as const;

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
    PREFERENCE_KEYS.flatMap((key) => {
      const value = document[key];
      return typeof value === 'string' ? [[key, value]] : [];
    })
  );
}

export function serializeSettings(document: SettingsDocument): string {
  return JSON.stringify(document, null, 2) + '\n';
}
