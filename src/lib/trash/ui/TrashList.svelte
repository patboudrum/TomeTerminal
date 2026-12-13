<script lang="ts">
  import { getCampaigns } from '$lib/campaigns/service.svelte';
  import { t } from '$lib/i18n';
  import { emptyTrash, getKindLabel, purgeFromTrash, restoreFromTrash } from '../service.svelte';
  import type { PlacedEntry } from '../several';

  let { entries }: { entries: readonly PlacedEntry[] } = $props();

  const campaignName = (id: string) => getCampaigns()?.find((campaign) => campaign.id === id)?.name;

  // Permanent deletion takes two clicks: an entry id, or everything.
  let confirming = $state<string | null>(null);
  const ALL = '*';

  // Keyboard users land on the safe answer, then back where they were.
  const focus = (node: HTMLElement) => node.focus();
  let returnTo = $state<string | null>(null);

  function ask(id: string) {
    returnTo = null;
    confirming = id;
  }

  function keep() {
    returnTo = confirming;
    confirming = null;
  }

  function purge(id: string) {
    confirming = null;
    void (id === ALL ? emptyTrash() : purgeFromTrash(id));
  }
</script>

{#snippet confirmation(id: string, question: string)}
  <button type="button" class="button danger" onclick={() => purge(id)}>{question}</button>
  <button type="button" class="button" onclick={keep} {@attach focus}>
    {t('trash.keep')}
  </button>
{/snippet}

<ul>
  {#each entries as entry (entry.id)}
    {@const kind = getKindLabel(entry.kind)}
    {@const campaign = entry.campaign && campaignName(entry.campaign)}
    <li>
      <div class="about">
        <strong>{entry.label}</strong>
        <span>
          {kind ? t(kind) : entry.kind} ·
          {#if campaign}{campaign} ·{/if}
          {t('trash.deletedOn', { date: new Date(entry.deletedAt) })}
        </span>
      </div>
      <div class="actions">
        {#if confirming === entry.id}
          {@render confirmation(entry.id, t('trash.purge.confirm'))}
        {:else}
          <button type="button" class="button" onclick={() => restoreFromTrash(entry.id)}>
            {t('trash.restore')}
          </button>
          <button
            type="button"
            class="button"
            onclick={() => ask(entry.id)}
            {@attach returnTo === entry.id && focus}
          >
            {t('trash.purge')}
          </button>
        {/if}
      </div>
    </li>
  {/each}
</ul>

<div class="actions all">
  {#if confirming === ALL}
    {@render confirmation(ALL, t('trash.emptyAll.confirm', { count: entries.length }))}
  {:else}
    <button
      type="button"
      class="button"
      onclick={() => ask(ALL)}
      {@attach returnTo === ALL && focus}
    >
      {t('trash.emptyAll')}
    </button>
  {/if}
</div>

<style>
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 1rem;
    padding: 0.75rem 0;
    border-bottom: 1px solid var(--line);
  }

  .about {
    display: flex;
    flex: 1 1 16rem;
    flex-direction: column;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .about span {
    color: var(--muted);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .all {
    justify-content: flex-end;
    padding-top: 1rem;
  }

  .danger {
    border-color: var(--accent);
    background: var(--accent);
    color: var(--on-accent);
    font-weight: 600;
  }
</style>
