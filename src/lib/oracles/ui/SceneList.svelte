<script lang="ts">
  import { tick } from 'svelte';
  import { t } from '$lib/i18n';
  import {
    deleteSceneItem,
    getSceneItems,
    saveSceneItem,
    sceneFailed,
    toggleSceneItem
  } from '../scene/service.svelte';
  import { SCENE_NAME_MAX } from '../scene/store';
  import type { SceneKind } from '../types';
  import { drawFromScene, oracleForm } from './oracle.svelte';

  /** `ondraw`: the result shows elsewhere on the page. */
  let { kind, ondraw }: { kind: SceneKind; ondraw: () => void } = $props();

  const items = $derived(getSceneItems()?.filter((item) => item.kind === kind) ?? null);

  let added = $state('');
  let editing = $state<{ id: string; name: string } | null>(null);
  let section: HTMLElement;
  let heading: HTMLHeadingElement;
  let field: HTMLInputElement | undefined = $state();

  // Resolving an item moves its row, and a moved button loses the focus: give it back.
  $effect.pre(() => {
    void items;
    const focused = document.activeElement as HTMLElement | null;
    if (!section?.contains(focused)) return;
    void tick().then(() => {
      if (focused?.isConnected && document.activeElement === document.body) focused.focus();
    });
  });

  async function add(event: SubmitEvent) {
    event.preventDefault();
    const typed = added;
    field?.focus();
    if (!typed.trim()) return;
    await saveSceneItem({ kind, name: typed });
    // What was typed is kept when it could not be saved.
    if (!sceneFailed() && added === typed) added = '';
  }

  async function closeEditor(id: string) {
    editing = null;
    await tick();
    section.querySelector<HTMLElement>(`[data-edit="${CSS.escape(id)}"]`)?.focus();
  }

  async function rename(event: SubmitEvent) {
    event.preventDefault();
    if (!editing?.name.trim()) return;
    const { id, name } = editing;
    await saveSceneItem({ id, kind, name });
    await closeEditor(id);
  }

  async function remove(id: string) {
    await deleteSceneItem(id);
    // The button is gone. Not a text field: Ctrl+Z must undo the deletion.
    await tick();
    heading.focus();
  }

  const selectAll = (input: HTMLInputElement) => {
    input.focus();
    input.select();
  };

  const named = (action: string, name: string) => t('scene.action.named', { action, name });
</script>

<section aria-labelledby="scene-{kind}-title" bind:this={section}>
  <header>
    <h2 id="scene-{kind}-title" tabindex="-1" bind:this={heading}>{t(`scene.${kind}.title`)}</h2>
    <button
      type="button"
      class="button"
      disabled={!items?.some((item) => item.active)}
      onclick={() => {
        drawFromScene(oracleForm.question, kind);
        ondraw();
      }}
    >
      {t(`scene.${kind}.draw`)}
    </button>
  </header>

  {#if items === null}
    <p class="empty">{t('scene.unavailable')}</p>
  {:else}
    <form class="add" onsubmit={add}>
      <input
        bind:this={field}
        bind:value={added}
        type="text"
        maxlength={SCENE_NAME_MAX}
        aria-label={t(`scene.${kind}.new`)}
        placeholder={t(`scene.${kind}.new`)}
        autocomplete="off"
      />
      <button type="submit" class="button">{t('scene.add')}</button>
    </form>

    {#if items.length === 0}
      <p class="empty">{t(`scene.${kind}.empty`)}</p>
    {:else}
      <ul>
        {#each items as item (item.id)}
          <li class:closed={!item.active}>
            {#if editing?.id === item.id}
              <form class="rename" onsubmit={rename}>
                <input
                  use:selectAll
                  bind:value={editing.name}
                  type="text"
                  maxlength={SCENE_NAME_MAX}
                  aria-label={named(t('scene.edit'), item.name)}
                  autocomplete="off"
                  onkeydown={(event) => event.key === 'Escape' && closeEditor(item.id)}
                />
                <button type="submit" class="button">{t('scene.save')}</button>
                <button type="button" class="button" onclick={() => closeEditor(item.id)}>
                  {t('scene.cancel')}
                </button>
              </form>
            {:else}
              <span class="name">
                {item.name}
                <!-- Said in words, not only by the faded colour. -->
                {#if !item.active}<em>({t(`scene.${kind}.closed`)})</em>{/if}
              </span>
              <span class="actions">
                <button
                  type="button"
                  class="button"
                  aria-label={named(
                    t(item.active ? `scene.${kind}.close` : `scene.${kind}.reopen`),
                    item.name
                  )}
                  onclick={() => toggleSceneItem(item.id)}
                >
                  {t(item.active ? `scene.${kind}.close` : `scene.${kind}.reopen`)}
                </button>
                <button
                  type="button"
                  class="button"
                  aria-label={named(t('scene.edit'), item.name)}
                  data-edit={item.id}
                  onclick={() => (editing = { id: item.id, name: item.name })}
                >
                  {t('scene.edit')}
                </button>
                <button
                  type="button"
                  class="button"
                  aria-label={named(t('scene.delete'), item.name)}
                  onclick={() => remove(item.id)}
                >
                  {t('scene.delete')}
                </button>
              </span>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
</section>

<style>
  section {
    min-width: 0;
  }

  header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 1rem;
    border-bottom: 1px solid var(--line);
    padding-bottom: 0.5rem;
  }

  h2 {
    flex: 1;
    margin: 0;
    color: var(--accent);
    font-family: var(--font-head);
    font-size: 1.25rem;
  }

  form {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .add {
    margin-top: 0.5rem;
  }

  .rename {
    flex: 1;
  }

  input {
    flex: 1 1 8rem;
    min-width: 0;
    padding: 0.25rem 0.5rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
    color: var(--fg);
    font: inherit;
  }

  .empty,
  .closed .name {
    color: var(--muted);
  }

  .button:disabled {
    color: var(--muted);
    cursor: default;
  }

  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem 0.75rem;
    padding: 0.375rem 0;
    border-bottom: 1px solid var(--line);
  }

  .name {
    flex: 1 1 8rem;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
  }
</style>
