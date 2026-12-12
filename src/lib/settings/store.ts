import {
  parseSettings,
  readPreferences,
  serializeSettings,
  type Preferences,
  type SettingsDocument
} from './settings';

export interface SettingsIO {
  load(): Promise<string | null>;
  save(contents: string): Promise<void>;
}

export function createSettingsStore(io: SettingsIO) {
  // Unset until the file was read: saving before that would erase what it holds.
  let document: SettingsDocument | undefined;
  let queue: Promise<unknown> = Promise.resolve();

  return {
    async load(): Promise<{ preferences: Preferences; invalid: boolean }> {
      const parsed = parseSettings(await io.load());
      document = parsed.document;
      return { preferences: readPreferences(document), invalid: parsed.invalid };
    },

    /** Merges the changes and writes the file; writes happen in the order of the calls. */
    save(changes: Preferences): Promise<void> {
      if (!document) return Promise.reject(new Error('Settings were not loaded'));
      document = { ...document, ...changes };
      const contents = serializeSettings(document);
      const written = queue.then(() => io.save(contents));
      queue = written.catch(() => undefined);
      return written;
    }
  };
}
