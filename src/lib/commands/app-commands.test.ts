import { ELEMENT_KINDS, MEDIA_KINDS } from '$lib/campaigns/types';
import { describe, expect, it, vi } from 'vitest';
import { setLocale, t } from '$lib/i18n';
import { buildCommands, rollCommand, type CommandContext } from './app-commands';
import { findByShortcut } from './command';

function context(extra: Partial<CommandContext> = {}): CommandContext {
  setLocale('fr-CA');
  return {
    t,
    tabs: ['dashboard'],
    active: 'dashboard',
    nextUndo: undefined,
    nextRedo: undefined,
    skins: [
      { id: 'fantasy', name: 'Fantasy' },
      { id: 'parchment', name: 'Parchemin' }
    ],
    skin: 'fantasy',
    languages: [
      { id: 'en', name: 'English' },
      { id: 'fr-CA', name: 'Français' }
    ],
    language: 'fr-CA',
    tableMode: false,
    animations: true,
    textSizes: [0.9, 1, 1.15],
    textSize: 1,
    macros: [],
    tables: [],
    campaigns: [],
    openCampaign: vi.fn(),
    scenes: [],
    openScene: vi.fn(),
    openElements: vi.fn(),
    openMedia: vi.fn(),
    newJournalEntry: vi.fn(),
    inCampaign: false,
    openModule: vi.fn(),
    rollNotation: vi.fn(),
    drawTable: vi.fn(),
    consultOracle: vi.fn(),
    suggestWords: vi.fn(),
    drawFromScene: vi.fn(),
    sceneKinds: [],
    generators: [],
    runGenerator: vi.fn(),
    closeTab: vi.fn(),
    cycleTab: vi.fn(),
    undo: vi.fn(),
    redo: vi.fn(),
    choose: vi.fn(),
    ...extra
  };
}

const ids = (c: CommandContext) => buildCommands(c).map((command) => command.id);
const run = (c: CommandContext, id: string) =>
  buildCommands(c)
    .find((command) => command.id === id)
    ?.run();

const digit = (n: number) => ({
  key: String(n),
  code: `Digit${n}`,
  ctrlKey: true,
  metaKey: false,
  shiftKey: false,
  altKey: false
});

describe('buildCommands', () => {
  it('opens every module, the rail ones with Ctrl+1 to 9 in rail order', () => {
    const c = context();
    const commands = buildCommands(c);
    findByShortcut(commands, digit(3), null)?.run();
    expect(c.openModule).toHaveBeenCalledWith('dice');
    findByShortcut(commands, digit(9), null)?.run();
    expect(c.openModule).toHaveBeenLastCalledWith('settings');
    expect(ids(c)).toContain('open:trash');
  });

  it('offers only what applies', () => {
    expect(ids(context())).not.toEqual(expect.arrayContaining(['undo']));
    expect(ids(context())).not.toContain('tab:close');
    expect(ids(context())).not.toContain('tab:next');
    expect(ids(context())).not.toContain('skin:fantasy');
    expect(ids(context())).not.toContain('language:fr-CA');

    const busy = context({ tabs: ['dashboard', 'dice'], active: 'dice', nextUndo: 'x' });
    expect(ids(busy)).toEqual(expect.arrayContaining(['tab:close', 'tab:next', 'undo']));
    expect(ids(busy)).not.toContain('redo');
  });

  it('steps the text size and stops at both ends', () => {
    const c = context();
    run(c, 'textBigger');
    expect(c.choose).toHaveBeenLastCalledWith({ fontScale: 1.15 });
    run(c, 'textSmaller');
    expect(c.choose).toHaveBeenLastCalledWith({ fontScale: 0.9 });

    const largest = context({ textSize: 1.15 });
    run(largest, 'textBigger');
    expect(largest.choose).toHaveBeenLastCalledWith({ fontScale: 1.15 });
  });

  it('toggles density and animations', () => {
    const c = context({ tableMode: true, animations: false });
    run(c, 'density');
    expect(c.choose).toHaveBeenLastCalledWith({ density: 'standard' });
    run(c, 'animations');
    expect(c.choose).toHaveBeenLastCalledWith({ animations: true });
  });
});

describe('macro commands', () => {
  it('rolls each macro, found by its name or notation', () => {
    const c = context({ macros: [{ id: 'a', name: 'Fouille', notation: '2d6+3' }] });
    const command = buildCommands(c).find((item) => item.id === 'macro:a');
    expect(command?.title).toBe('Lancer « Fouille » (2d6+3)');
    command?.run();
    expect(c.rollNotation).toHaveBeenCalledWith('2d6+3');
  });
});

describe('oracle commands', () => {
  it('asks at any likelihood, even odds first, and draws either pair of words', () => {
    const current = context();
    const commands = buildCommands(current).filter((command) => command.group === 'oracles');
    expect(commands).toHaveLength(9);
    expect(commands[0]!.title).toBe('Oracle oui/non\u00a0: Une chance sur deux (50\u00a0%)');

    for (const command of commands) command.run();
    expect(current.consultOracle).toHaveBeenNthCalledWith(1, 'even');
    expect(current.consultOracle).toHaveBeenCalledTimes(7);
    expect(current.suggestWords).toHaveBeenNthCalledWith(1, 'actionTheme');
    expect(current.suggestWords).toHaveBeenNthCalledWith(2, 'traitSubject');
  });
});

describe('scene commands', () => {
  const scene = (current: CommandContext) =>
    buildCommands(current).filter((command) => command.id.startsWith('scene:'));

  it('draws from the lists that have something, and only from them', () => {
    expect(scene(context())).toEqual([]);
    const current = context({ sceneKinds: ['character'] });
    const [command, ...others] = scene(current);
    expect(others).toEqual([]);
    expect(command!.title).toBe('Tirer un personnage');
    command!.run();
    expect(current.drawFromScene).toHaveBeenCalledWith('character');
  });
});

describe('generator commands', () => {
  it('runs each generator, naming the pack of the imported ones', () => {
    const current = context({
      generators: [
        { packId: 'tome-generators', id: 'npc', name: 'PNJ' },
        { packId: 'mine', id: 'npc', name: 'PNJ', pack: 'Mes PNJ' }
      ]
    });
    const commands = buildCommands(current).filter(({ id }) => id.startsWith('generator:'));
    expect(commands.map(({ title }) => title)).toEqual([
      'Générer\u00a0: PNJ',
      'Générer\u00a0: PNJ (Mes PNJ)'
    ]);
    commands[1]!.run();
    expect(current.runGenerator).toHaveBeenCalledWith('mine', 'npc');
  });

  it('plays each of the other campaigns', () => {
    const c = context({ campaigns: [{ id: 'c1', name: 'Les Terres Grises' }] });
    expect(ids(c)).toContain('campaign:c1');
    run(c, 'campaign:c1');
    expect(c.openCampaign).toHaveBeenCalledWith('c1');
  });

  it('plays a scene of the current campaign', () => {
    const c = context({ scenes: [{ id: 's1', name: 'Le quai', session: 'Session 1' }] });
    run(c, 'play-scene:s1');
    expect(c.openScene).toHaveBeenCalledWith('s1');
  });

  it('starts a journal entry, only while a campaign is played', () => {
    expect(ids(context())).not.toContain('journal:new');
    const c = context({ inCampaign: true });
    run(c, 'journal:new');
    expect(c.newJournalEntry).toHaveBeenCalled();
  });

  it('shows each kind of element, only while a campaign is played', () => {
    expect(ids(context()).filter((id) => id.startsWith('elements:'))).toEqual([]);
    const c = context({ inCampaign: true });
    expect(ids(c).filter((id) => id.startsWith('elements:'))).toHaveLength(ELEMENT_KINDS.length);
    run(c, 'elements:faction');
    expect(c.openElements).toHaveBeenCalledWith('faction');
    expect(ids(c).filter((id) => id.startsWith('media:'))).toHaveLength(MEDIA_KINDS.length);
    run(c, 'media:map');
    expect(c.openMedia).toHaveBeenCalledWith('map');
  });
});

describe('window commands', () => {
  const windows = (detached: boolean) => ({
    detached,
    detach: vi.fn(),
    attach: vi.fn(),
    close: vi.fn()
  });

  it('are absent in a plain browser', () => {
    const c = context({ tabs: ['dashboard', 'dice'], active: 'dice' });
    expect(ids(c).filter((id) => id.startsWith('window:'))).toEqual([]);
  });

  it('detaches the active tab, never the dashboard', () => {
    expect(ids(context({ windows: windows(false) }))).not.toContain('window:detach');
    const actions = windows(false);
    const c = context({ tabs: ['dashboard', 'dice'], active: 'dice', windows: actions });
    run(c, 'window:detach');
    expect(actions.detach).toHaveBeenCalledWith('dice');
  });

  it('closes or reattaches a detached window, with Ctrl+W to close', () => {
    const actions = windows(true);
    const c = context({ tabs: [], active: 'dice', windows: actions });
    expect(ids(c)).not.toContain('tab:close');
    run(c, 'window:attach');
    expect(actions.attach).toHaveBeenCalled();
    const ctrlW = { ...digit(0), key: 'w', code: 'KeyW' };
    findByShortcut(buildCommands(c), ctrlW, null)?.run();
    expect(actions.close).toHaveBeenCalled();
  });
});

describe('typed roll', () => {
  it('offers to roll a valid notation, as typed', () => {
    setLocale('fr-CA');
    const roll = vi.fn();
    const command = rollCommand('d20adv', t, roll);
    expect(command?.title).toBe('Lancer 2d20kh1');
    command?.run();
    expect(roll).toHaveBeenCalledWith('d20adv');
  });

  it.each(['', 'thème', '2', 'd', '2d6+'])('offers nothing for %j', (query) => {
    expect(rollCommand(query, t, vi.fn())).toBeUndefined();
  });
});
