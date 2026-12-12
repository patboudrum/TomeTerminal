<script lang="ts">
  import { resolve } from '$app/paths';
  import { formatChord, moduleChord } from '$lib/commands/keymap';
  import { t } from '$lib/i18n';
  import Icon from './Icon.svelte';
  import { MODULES, type ModuleId } from './modules';

  let { active }: { active: ModuleId | undefined } = $props();

  const inRail = MODULES.filter((module) => module.section !== 'status');
</script>

<nav class="rail" aria-label={t('nav.modules')}>
  {#each inRail as module, index (module.id)}
    <a
      class:footer={module.section === 'footer'}
      href={resolve(module.path)}
      title={`${t(module.label)} (${formatChord(moduleChord(index + 1), t)})`}
      aria-keyshortcuts={`Control+${index + 1}`}
      aria-label={t(module.label)}
      aria-current={module.id === active ? 'page' : undefined}
    >
      <Icon name={module.id} />
    </a>
  {/each}
</nav>

<style>
  .rail {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.25rem;
    padding: 0.5rem 0;
    overflow-y: auto;
    background: var(--panel);
    border-right: 1px solid var(--line);
  }

  a {
    display: grid;
    place-items: center;
    flex: none;
    width: var(--rail-target);
    height: var(--rail-target);
    border-radius: var(--radius);
    color: var(--muted);
  }

  a:hover {
    background: var(--raised);
    color: var(--fg);
  }

  a[aria-current='page'] {
    background: var(--raised);
    color: var(--accent);
    box-shadow: inset 2px 0 var(--accent);
  }

  .footer {
    margin-top: auto;
  }
</style>
