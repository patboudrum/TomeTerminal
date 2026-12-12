<script lang="ts">
  import { t } from '$lib/i18n';
  import { formatChord, KEYMAP, moduleChord, type ShortcutName } from './keymap';

  const shown = (name: ShortcutName) =>
    // The other keys of "larger text" are only keyboard-layout variants of the first.
    (name === 'textBigger' ? KEYMAP[name].slice(0, 1) : KEYMAP[name])
      .map((chord) => formatChord(chord, t))
      .join(' · ');

  const NAMES: readonly ShortcutName[] = [
    'palette',
    'settings',
    'nextTab',
    'previousTab',
    'closeTab',
    'undo',
    'redo',
    'textBigger',
    'textSmaller',
    'textReset'
  ];

  const rows = $derived([
    ...NAMES.map((name) => ({ label: t(`shortcut.${name}`), keys: shown(name) })),
    {
      label: t('shortcut.modules'),
      keys: `${formatChord(moduleChord(1), t)} … ${formatChord(moduleChord(8), t)}`
    }
  ]);
</script>

<dl>
  {#each rows as row (row.label)}
    <dt>{row.label}</dt>
    <dd><kbd>{row.keys}</kbd></dd>
  {/each}
</dl>
<p>{t('shortcut.textFields')}</p>

<style>
  dl {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    margin: 0;
  }

  dt,
  dd {
    margin: 0;
    padding: 0.375rem 0;
    border-bottom: 1px solid var(--line);
  }

  dd {
    padding-left: 1rem;
    text-align: right;
  }

  kbd {
    font: inherit;
  }

  p {
    color: var(--muted);
  }
</style>
