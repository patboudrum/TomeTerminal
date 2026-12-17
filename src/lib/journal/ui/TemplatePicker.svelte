<script lang="ts">
  import { tick } from 'svelte';
  import { t } from '$lib/i18n';
  import { entryStart, TEMPLATES, type EntryStart, type Template } from '../templates';

  let {
    disabled,
    scene,
    onpick
  }: {
    disabled: boolean;
    /** The scene being played, if any: it names the entry of a scene. */
    scene: string;
    onpick: (start: EntryStart) => void;
  } = $props();

  let open = $state(false);
  let opener: HTMLButtonElement;
  let list: HTMLElement | undefined = $state();

  const name = (template: Template) => t(`journal.template.${template}` as const);

  function pick(template: Template) {
    open = false;
    const title =
      template === 'scene' && scene
        ? t('journal.template.scene.title', { name: scene })
        : name(template);
    onpick(entryStart(title, t(`journal.template.${template}.sections` as const)));
  }

  async function toggle() {
    open = !open;
    await tick();
    list?.querySelector('button')?.focus();
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key !== 'Escape' || !open) return;
    event.stopPropagation();
    open = false;
    opener.focus();
  }
</script>

<!-- Escape closes the list from anywhere in it. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="templates" {onkeydown}>
  <button
    type="button"
    class="button"
    bind:this={opener}
    {disabled}
    aria-expanded={open}
    aria-controls="journal-templates"
    onclick={toggle}
  >
    {t('journal.template')}
  </button>
  <div id="journal-templates" bind:this={list}>
    {#if open}
      <ul aria-label={t('journal.template.list')}>
        {#each TEMPLATES as template (template)}
          <li><button type="button" onclick={() => pick(template)}>{name(template)}</button></li>
        {/each}
      </ul>
    {/if}
  </div>
</div>

<style>
  .templates {
    margin-top: 0.5rem;
  }

  ul {
    margin: 0.5rem 0 0;
    padding: 0;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
    list-style: none;
  }

  li button {
    width: 100%;
    padding: 0.375rem 0.75rem;
    border: 0;
    border-bottom: 1px solid var(--line);
    background: none;
    color: var(--fg);
    font: inherit;
    text-align: left;
    overflow-wrap: anywhere;
    cursor: pointer;
  }

  li button:hover {
    background: var(--raised);
  }
</style>
