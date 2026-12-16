<script lang="ts">
  import { tick } from 'svelte';
  import { getLocale, t } from '$lib/i18n';
  import ChoiceGroup from '$lib/settings/ui/ChoiceGroup.svelte';
  import { tauriMedia } from '$lib/storage/tauri';
  import { editMediaDraft } from '../draft';
  import { sortMedia } from '../media';
  import { deleteMedia, pickMedia, type Refusals } from '../media-service.svelte';
  import { MEDIA_KINDS, type LoadedCampaign, type MediaKind } from '../types';
  import MediaForm from './MediaForm.svelte';
  import MediaViewer from './MediaViewer.svelte';
  import { screen } from './screen.svelte';

  let { campaign }: { campaign: LoadedCampaign } = $props();

  const EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'webp'];

  let section: HTMLElement;
  let picking = $state(false);
  let failed = $state(false);
  let refused = $state.raw<Refusals>([]);
  let viewed = $state<string | null>(null);
  /** Files that could not be shown, such as not yet synchronised. */
  let missing = $state<Record<string, boolean>>({});

  const kind = $derived(screen.mediaKind);
  const shown = $derived(
    sortMedia(
      campaign.media.filter((media) => media.kind === kind),
      getLocale()
    )
  );
  const draft = $derived(screen.media?.campaignId === campaign.id ? screen.media : null);
  // Gone if it is deleted from elsewhere: the viewer closes with it.
  const open = $derived(campaign.media.find((media) => media.id === viewed));
  const kinds = $derived(
    MEDIA_KINDS.map((value) => ({
      value,
      label: t('elements.count', {
        name: t(`media.${value}.title`),
        count: campaign.media.filter((media) => media.kind === value).length
      })
    }))
  );

  const control = (name: string) => section?.querySelector<HTMLElement>(`[data-control="${name}"]`);

  function show(next: MediaKind) {
    screen.mediaKind = next;
    refused = [];
    failed = false;
  }

  async function add() {
    if (picking) return;
    picking = true;
    failed = false;
    refused = [];
    try {
      refused = await pickMedia(campaign.id, kind, t('media.pick.title'), [
        { name: t('media.pick.files'), extensions: EXTENSIONS }
      ]);
    } catch (error) {
      console.error(error);
      failed = true;
    }
    picking = false;
  }

  // Keyboard users go back to what they were working on, even if it moved to the other list.
  async function closeForm(id: string) {
    screen.media = null;
    await tick();
    (control(`edit-${id}`) ?? control('add'))?.focus();
  }

  async function closeViewer(id: string) {
    viewed = null;
    await tick();
    control(`view-${id}`)?.focus();
  }

  async function remove(id: string) {
    await deleteMedia(campaign.id, id);
    await tick();
    control('add')?.focus();
  }
</script>

<section bind:this={section} aria-labelledby="media-title">
  <h3 id="media-title">{t('campaigns.view.media')}</h3>
  <ChoiceGroup
    label={t('media.kind')}
    name="media-kind"
    value={kind}
    options={kinds}
    onchange={(value) => show(value as MediaKind)}
  />

  <div class="add">
    <button type="button" class="button" data-control="add" disabled={picking} onclick={add}>
      {t(`media.${kind}.add`)}
    </button>
    <small>{t('media.formats')}</small>
  </div>

  {#if failed || refused.length > 0}
    <div class="alert" role="alert">
      {#if failed}<p>{t('media.failed')}</p>{/if}
      {#each refused as { name, reason }, index (index)}
        <p>{t(`media.refused.${reason}`, { name })}</p>
      {/each}
    </div>
  {/if}

  {#if shown.length === 0}
    <p class="empty">{t(`media.${kind}.none`)}</p>
  {:else}
    <ul>
      {#each shown as media (media.id)}
        <li class:editing={draft?.id === media.id}>
          {#if draft?.id === media.id}
            <MediaForm onclose={() => closeForm(media.id)} />
          {:else}
            <button
              type="button"
              class="thumbnail"
              data-control="view-{media.id}"
              aria-label={t('media.view', { name: media.name })}
              onclick={() => (viewed = media.id)}
            >
              {#if missing[media.id]}
                <span>{t('media.missing')}</span>
              {:else}
                <img
                  src={tauriMedia.url(campaign.id, media.file)}
                  alt=""
                  loading="lazy"
                  onerror={() => (missing[media.id] = true)}
                />
              {/if}
            </button>
            <div class="about">
              <strong>{media.name}</strong>
              {#if media.description}<p>{media.description}</p>{/if}
            </div>
            <span class="actions">
              <button
                type="button"
                class="button"
                data-control="edit-{media.id}"
                onclick={() => (screen.media = editMediaDraft(campaign.id, media))}
              >
                {t('campaigns.edit')}
              </button>
              <button type="button" class="button" onclick={() => remove(media.id)}>
                {t('campaigns.delete')}
              </button>
            </span>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}

  {#if open}
    <MediaViewer
      name={open.name}
      url={tauriMedia.url(campaign.id, open.file)}
      onclose={() => closeViewer(open.id)}
    />
  {/if}
</section>

<style>
  h3 {
    margin: 0.75rem 0 0.5rem;
    color: var(--accent);
    font-family: var(--font-head);
    font-size: 1rem;
  }

  .add {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem 0.75rem;
    margin-top: 0.75rem;
  }

  small,
  .empty {
    color: var(--muted);
  }

  .alert {
    margin-top: 0.5rem;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--accent);
    border-radius: var(--radius);
    overflow-wrap: anywhere;
  }

  .alert p {
    margin: 0;
  }

  ul {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(11rem, 100%), 1fr));
    gap: 0.75rem;
    margin: 0.75rem 0 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    flex-direction: column;
    gap: 0.375rem;
    min-width: 0;
    padding: 0.5rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
  }

  li.editing {
    grid-column: 1 / -1;
  }

  .thumbnail {
    display: grid;
    place-items: center;
    height: 8rem;
    padding: 0;
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--raised);
    color: var(--muted);
    font: inherit;
    cursor: zoom-in;
  }

  .thumbnail img {
    width: 100%;
    height: 8rem;
    object-fit: contain;
  }

  .about {
    flex: 1;
    overflow-wrap: anywhere;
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
  }
</style>
