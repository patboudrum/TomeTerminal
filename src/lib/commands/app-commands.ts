/** The commands of the application, built from its current state. Pure, hence testable. */
import { formatDice } from '$lib/dice/format';
import { parseDice } from '$lib/dice/parse';
import { ELEMENT_KINDS, MEDIA_KINDS, type ElementKind, type MediaKind } from '$lib/campaigns/types';
import type { MessageKey, MessageValues } from '$lib/i18n';
import {
  MEANING_ORACLES,
  type Likelihood,
  type MeaningOracle,
  type SceneKind
} from '$lib/oracles/types';
import { oracleChance } from '$lib/oracles/yes-no';
import { HOME, MODULES, type ModuleId } from '$lib/shell/modules';
import type { Tabs } from '$lib/shell/tabs';
import type { Command } from './command';
import { KEYMAP, moduleChord } from './keymap';

export interface CommandContext {
  readonly t: (key: MessageKey, values?: MessageValues) => string;
  readonly tabs: Tabs;
  readonly active: ModuleId | undefined;
  /** Descriptions, already translated, of what undo and redo would do. */
  readonly nextUndo: string | undefined;
  readonly nextRedo: string | undefined;
  readonly skins: readonly { id: string; name: string }[];
  readonly skin: string;
  readonly languages: readonly { id: string; name: string }[];
  readonly language: string;
  readonly tableMode: boolean;
  readonly animations: boolean;
  readonly textSizes: readonly number[];
  readonly textSize: number;
  readonly macros: readonly { id: string; name: string; notation: string }[];
  /** The lists of the scene that have something to draw. */
  readonly sceneKinds: readonly SceneKind[];
  /** Every generator of every pack; `pack` names those that are imported. */
  readonly generators: readonly {
    readonly packId: string;
    readonly id: string;
    readonly name: string;
    readonly pack?: string;
  }[];
  /** The campaigns other than the current one. */
  readonly campaigns: readonly { id: string; name: string }[];
  /** True when a campaign is being played. */
  readonly inCampaign: boolean;
  /** The scenes of the current campaign, other than the one being played. */
  readonly scenes: readonly { id: string; name: string; session: string }[];
  /** Favorites first. */
  readonly tables: readonly { id: string; name: string }[];
  /** Absent outside the desktop app, where there is only one window. */
  readonly windows?: {
    /** True in a window that shows a single module. */
    readonly detached: boolean;
    detach(id: ModuleId): void;
    attach(): void;
    close(): void;
  };
  openModule(id: ModuleId): void;
  rollNotation(notation: string): void;
  drawTable(id: string): void;
  consultOracle(likelihood: Likelihood): void;
  suggestWords(oracle: MeaningOracle): void;
  drawFromScene(kind: SceneKind): void;
  runGenerator(packId: string, generatorId: string): void;
  openCampaign(id: string): void;
  openScene(id: string): void;
  openElements(kind: ElementKind): void;
  openMedia(kind: MediaKind): void;
  newJournalEntry(): void;
  closeTab(id: ModuleId): void;
  cycleTab(step: 1 | -1): void;
  undo(): void;
  redo(): void;
  choose(changes: {
    skin?: string;
    locale?: string;
    density?: string;
    fontScale?: number;
    animations?: boolean;
  }): void;
}

function navigation(c: CommandContext): Command[] {
  const inRail = MODULES.filter((module) => module.section !== 'status');
  const modules = MODULES.map((module): Command => {
    const position = inRail.indexOf(module) + 1;
    const chords = [
      ...(position ? [moduleChord(position)] : []),
      ...(module.id === 'settings' ? KEYMAP.settings : [])
    ];
    return {
      id: `open:${module.id}`,
      group: 'navigation',
      title: c.t('command.open', { name: c.t(module.label) }),
      chords,
      run: () => c.openModule(module.id)
    };
  });

  const { active } = c;
  const { windows } = c;
  const tabs: Command[] = [];
  if (windows?.detached) {
    tabs.push(
      {
        id: 'window:attach',
        group: 'navigation',
        title: c.t('window.attach'),
        run: windows.attach
      },
      {
        id: 'window:close',
        group: 'navigation',
        title: c.t('window.close'),
        chords: KEYMAP.closeTab,
        run: windows.close
      }
    );
  } else if (active && active !== HOME) {
    tabs.push({
      id: 'tab:close',
      group: 'navigation',
      title: c.t('shortcut.closeTab'),
      chords: KEYMAP.closeTab,
      run: () => c.closeTab(active)
    });
    if (windows) {
      tabs.push({
        id: 'window:detach',
        group: 'navigation',
        title: c.t('window.detach'),
        run: () => windows.detach(active)
      });
    }
  }
  if (c.tabs.length > 1) {
    tabs.push(
      {
        id: 'tab:next',
        group: 'navigation',
        title: c.t('shortcut.nextTab'),
        chords: KEYMAP.nextTab,
        run: () => c.cycleTab(1)
      },
      {
        id: 'tab:previous',
        group: 'navigation',
        title: c.t('shortcut.previousTab'),
        chords: KEYMAP.previousTab,
        run: () => c.cycleTab(-1)
      }
    );
  }
  return [...modules, ...tabs];
}

const macros = (c: CommandContext): Command[] =>
  c.macros.map(({ id, name, notation }) => ({
    id: `macro:${id}`,
    group: 'dice',
    title: c.t('command.macro', { name, notation }),
    run: () => c.rollNotation(notation)
  }));

const tables = (c: CommandContext): Command[] =>
  c.tables.map(({ id, name }) => ({
    id: `table:${id}`,
    group: 'tables',
    title: c.t('command.table', { name }),
    run: () => c.drawTable(id)
  }));

const campaigns = (c: CommandContext): Command[] => [
  ...(c.inCampaign
    ? [
        {
          id: 'journal:new',
          group: 'campaigns',
          title: c.t('command.journalNew'),
          run: c.newJournalEntry
        } satisfies Command
      ]
    : []),
  ...c.scenes.map(({ id, name, session }): Command => ({
    id: `play-scene:${id}`,
    group: 'campaigns',
    title: c.t('command.scene', { name, session }),
    run: () => c.openScene(id)
  })),
  ...(c.inCampaign ? ELEMENT_KINDS : []).map((kind): Command => ({
    id: `elements:${kind}`,
    group: 'campaigns',
    title: c.t('command.elements', { name: c.t(`elements.${kind}.title`) }),
    run: () => c.openElements(kind)
  })),
  ...(c.inCampaign ? MEDIA_KINDS : []).map((kind): Command => ({
    id: `media:${kind}`,
    group: 'campaigns',
    title: c.t('command.media', { name: c.t(`media.${kind}.title`) }),
    run: () => c.openMedia(kind)
  })),
  ...c.campaigns.map(({ id, name }): Command => ({
    id: `campaign:${id}`,
    group: 'campaigns',
    title: c.t('command.campaign', { name }),
    run: () => c.openCampaign(id)
  }))
];

/** Even odds first: it is what typing "yes" and Enter should ask. */
const PALETTE_ODDS: readonly Likelihood[] = [
  'even',
  'likely',
  'unlikely',
  'veryLikely',
  'veryUnlikely',
  'almostCertain',
  'almostImpossible'
];

const oracles = (c: CommandContext): Command[] => [
  ...PALETTE_ODDS.map((likelihood): Command => ({
    id: `oracle:${likelihood}`,
    group: 'oracles',
    title: c.t('command.oracle', {
      name: c.t(`oracle.likelihood.${likelihood}`),
      chance: oracleChance(likelihood)
    }),
    run: () => c.consultOracle(likelihood)
  })),
  ...MEANING_ORACLES.map((oracle): Command => ({
    id: `words:${oracle}`,
    group: 'oracles',
    title: c.t('command.words', { name: c.t(`oracle.meaning.${oracle}`) }),
    run: () => c.suggestWords(oracle)
  })),
  ...c.sceneKinds.map((kind): Command => ({
    id: `scene:${kind}`,
    group: 'oracles',
    title: c.t(`scene.${kind}.draw`),
    run: () => c.drawFromScene(kind)
  })),
  ...c.generators.map(({ packId, id, name, pack }): Command => ({
    id: `generator:${packId}:${id}`,
    group: 'oracles',
    title: pack ? c.t('command.generate.pack', { name, pack }) : c.t('command.generate', { name }),
    run: () => c.runGenerator(packId, id)
  }))
];

function edit(c: CommandContext): Command[] {
  const commands: Command[] = [];
  if (c.nextUndo) {
    commands.push({
      id: 'undo',
      group: 'edit',
      title: c.t('command.undo', { action: c.nextUndo }),
      chords: KEYMAP.undo,
      yieldsToText: true,
      run: c.undo
    });
  }
  if (c.nextRedo) {
    commands.push({
      id: 'redo',
      group: 'edit',
      title: c.t('command.redo', { action: c.nextRedo }),
      chords: KEYMAP.redo,
      yieldsToText: true,
      run: c.redo
    });
  }
  return commands;
}

function display(c: CommandContext): Command[] {
  const skins = c.skins
    .filter((skin) => skin.id !== c.skin)
    .map((skin): Command => ({
      id: `skin:${skin.id}`,
      group: 'display',
      title: c.t('command.skin', { name: skin.name }),
      run: () => c.choose({ skin: skin.id })
    }));
  const languages = c.languages
    .filter((language) => language.id !== c.language)
    .map((language): Command => ({
      id: `language:${language.id}`,
      group: 'display',
      title: c.t('command.language', { name: language.name }),
      run: () => c.choose({ locale: language.id })
    }));

  const size = c.textSizes.indexOf(c.textSize);
  const resize = (name: 'textBigger' | 'textSmaller' | 'textReset', scale: number): Command => ({
    id: name,
    group: 'display',
    title: c.t(`shortcut.${name}`),
    chords: KEYMAP[name],
    run: () => c.choose({ fontScale: scale })
  });

  return [
    ...skins,
    {
      id: 'density',
      group: 'display',
      title: c.t(c.tableMode ? 'command.density.standard' : 'command.density.table'),
      run: () => c.choose({ density: c.tableMode ? 'standard' : 'table' })
    },
    // At either end the size stays put, and the shortcut is still ours.
    resize('textBigger', c.textSizes[size + 1] ?? c.textSize),
    resize('textSmaller', c.textSizes[size - 1] ?? c.textSize),
    resize('textReset', 1),
    ...languages,
    {
      id: 'animations',
      group: 'display',
      title: c.t(c.animations ? 'command.animations.off' : 'command.animations.on'),
      run: () => c.choose({ animations: !c.animations })
    }
  ];
}

/** Offers to roll the query when it is a valid dice notation. */
export function rollCommand(
  query: string,
  t: CommandContext['t'],
  roll: (notation: string) => void
): Command | undefined {
  let notation: string;
  try {
    notation = formatDice(parseDice(query));
  } catch {
    return undefined;
  }
  return {
    id: 'dice:typed',
    group: 'dice',
    title: t('command.roll', { notation }),
    run: () => roll(query)
  };
}

export function buildCommands(context: CommandContext): Command[] {
  return [
    ...navigation(context),
    ...macros(context),
    ...tables(context),
    ...oracles(context),
    ...campaigns(context),
    ...edit(context),
    ...display(context)
  ];
}
