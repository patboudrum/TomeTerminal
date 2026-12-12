<script lang="ts">
  import { resolve } from '$app/paths';
  import { formatChord, moduleChord } from '$lib/commands/keymap';
  import { t } from '$lib/i18n';
  import Icon from './Icon.svelte';
  import { MODULES, type ModuleId } from './modules';

  let { active, detached }: { active: ModuleId | undefined; detached: readonly ModuleId[] } =
    $props();

  const inRail = MODULES.filter((module) => module.section !== 'status');
</script>

<nav class="rail" aria-label={t('nav.modules')}>
  {#each inRail as module, index (module.id)}
    {@const elsewhere = detached.includes(module.id)}
    {@const name = elsewhere ? t('rail.elsewhere', { name: t(module.label) }) : t(module.label)}
    <a
      class:footer={module.section === 'footer'}
      class:elsewhere
      href={resolve(module.path)}
      title={`${name} (${formatChord(moduleChord(index + 1), t)})`}
      aria-keyshortcuts={`Control+${index + 1}`}
      aria-label={name}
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

  /* The module is in its own window. */
  .elsewhere {
    position: relative;
  }

  .elsewhere::after {
    content: '';
    position: absolute;
    top: 0.25rem;
    right: 0.25rem;
    width: 0.375rem;
    height: 0.375rem;
    border-radius: 50%;
    background: var(--accent);
  }
</style>
