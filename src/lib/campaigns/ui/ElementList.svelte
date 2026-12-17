<script lang="ts">
  import { tick } from 'svelte';
  import { getLocale, t } from '$lib/i18n';
  import ChoiceGroup from '$lib/settings/ui/ChoiceGroup.svelte';
  import { editElementDraft, newElementDraft } from '../draft';
  import { deleteElement, toggleElement } from '../element-service.svelte';
  import { sortElements } from '../elements';
  import { isProgressKind } from '../progress';
  import { ELEMENT_KINDS, type ElementKind, type LoadedCampaign } from '../types';
  import ElementForm from './ElementForm.svelte';
  import Progress from './Progress.svelte';
  import { screen } from './screen.svelte';

  let { campaign }: { campaign: LoadedCampaign } = $props();

  let section: HTMLElement;
  const kind = $derived(screen.kind);
  const shown = $derived(
    sortElements(
      campaign.elements.filter((element) => element.kind === kind),
      getLocale()
    )
  );
  const draft = $derived(
    screen.element?.campaignId === campaign.id && screen.element.kind === kind
      ? screen.element
      : null
  );
  const kinds = $derived(
    ELEMENT_KINDS.map((value) => ({
      value,
      label: t('elements.count', {
        name: t(`elements.${value}.title`),
        count: campaign.elements.filter((element) => element.kind === value).length
      })
    }))
  );

  const control = (name: string) => section?.querySelector<HTMLElement>(`[data-control="${name}"]`);

  // Asked for from elsewhere, such as a link of the journal.
  function reveal(node: HTMLElement) {
    node.scrollIntoView({ block: 'center' });
    node.focus({ preventScroll: true });
    screen.reveal = null;
  }

  // Keyboard users go back where the form was opened from.
  async function close(from: string) {
    screen.element = null;
    await tick();
    (control(from) ?? control('add'))?.focus();
  }

  // Resolving an element moves it down the list, and its button loses the focus: give it back.
  async function toggle(id: string) {
    await toggleElement(campaign.id, id);
    await tick();
    control(`toggle-${id}`)?.focus();
  }

  async function remove(id: string) {
    await deleteElement(campaign.id, id);
    await tick();
    control('add')?.focus();
  }
</script>

<section bind:this={section} aria-labelledby="elements-title">
  <h3 id="elements-title">{t('campaigns.view.elements')}</h3>
  <ChoiceGroup
    label={t('elements.kind')}
    name="element-kind"
    value={kind}
    options={kinds}
    onchange={(value) => (screen.kind = value as ElementKind)}
  />

  {#if shown.length === 0}
    <p class="empty">{t(`elements.${kind}.none`)}</p>
  {:else}
    <ul>
      {#each shown as element (element.id)}
        {@const toggled = kind === 'thread' || kind === 'character' ? kind : undefined}
        <li
          class:closed={!element.active}
          tabindex="-1"
          {@attach screen.reveal === element.id && reveal}
        >
          {#if draft?.id === element.id}
            <ElementForm onclose={() => close(`edit-${element.id}`)} />
          {:else}
            <div class="about">
              <strong>{element.name}</strong>
              {#if element.player}<em class="badge">{t('elements.player.badge')}</em>{/if}
              <!-- Said in words, not only by the faded colour. -->
              {#if !element.active && toggled}<em>({t(`scene.${toggled}.closed`)})</em>{/if}
              {#if element.description}<p>{element.description}</p>{/if}
            </div>
            {#if isProgressKind(element.kind)}
              <Progress campaignId={campaign.id} {element} />
            {/if}
            <span class="actions">
              {#if toggled}
                <button
                  type="button"
                  class="button"
                  data-control="toggle-{element.id}"
                  onclick={() => toggle(element.id)}
                >
                  {t(element.active ? `scene.${toggled}.close` : `scene.${toggled}.reopen`)}
                </button>
              {/if}
              <button
                type="button"
                class="button"
                data-control="edit-{element.id}"
                onclick={() => (screen.element = editElementDraft(campaign.id, element))}
              >
                {t('campaigns.edit')}
              </button>
              <button type="button" class="button" onclick={() => remove(element.id)}>
                {t('campaigns.delete')}
              </button>
            </span>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}

  {#if draft?.isNew}
    <ElementForm onclose={() => close('add')} />
  {:else}
    <button
      type="button"
      class="button"
      data-control="add"
      onclick={() => (screen.element = newElementDraft(campaign.id, kind))}
    >
      {t(`elements.${kind}.add`)}
    </button>
  {/if}
</section>

<style>
  h3 {
    margin: 0.75rem 0 0.5rem;
    color: var(--accent);
    font-family: var(--font-head);
    font-size: 1rem;
  }

  .empty {
    color: var(--muted);
  }

  ul {
    margin: 0.5rem 0;
    padding: 0;
    list-style: none;
  }

  li {
    padding: 0.5rem 0;
    border-bottom: 1px solid var(--line);
  }

  li:focus-visible {
    outline: 2px solid var(--accent);
  }

  .about {
    overflow-wrap: anywhere;
  }

  .about em {
    margin-left: 0.5rem;
    color: var(--muted);
    font-style: normal;
  }

  .about em.badge {
    color: var(--accent);
    font-weight: 600;
  }

  .closed strong {
    color: var(--muted);
  }

  .about p {
    margin: 0.125rem 0 0;
    color: var(--muted);
    white-space: pre-wrap;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 0.375rem;
  }
</style>
