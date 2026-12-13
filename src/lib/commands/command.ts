import { isTextEntry, matches, type Chord, type KeyPress } from './keymap';

export type CommandGroup =
  'navigation' | 'edit' | 'display' | 'dice' | 'tables' | 'oracles' | 'campaigns';

/** Something the player can do, from the palette or the keyboard. Listed only when it applies. */
export interface Command {
  readonly id: string;
  readonly group: CommandGroup;
  /** Already translated. */
  readonly title: string;
  readonly chords?: readonly Chord[];
  /** Its shortcut belongs to the text field when one has the focus (undo, redo). */
  readonly yieldsToText?: boolean;
  run(): void;
}

/** The command a key press asks for, if any. */
export function findByShortcut(
  commands: readonly Command[],
  press: KeyPress,
  target: Parameters<typeof isTextEntry>[0]
): Command | undefined {
  const command = commands.find((c) => c.chords?.some((chord) => matches(chord, press)));
  return command?.yieldsToText && isTextEntry(target) ? undefined : command;
}
