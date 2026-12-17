<script lang="ts">
  import { t, type MessageKey } from '$lib/i18n';
  import { copyName, type CopyMode } from '../archive';
  import { duplicateCampaign, exportCampaign, setArchived } from '../archive-service.svelte';
  import type { LoadedCampaign } from '../types';

  let { campaign, onCopied }: { campaign: LoadedCampaign; onCopied: (id: string) => void } =
    $props();

  let busy = $state(false);
  let done = $state('');
  let failed = $state(false);

  const LABELS: Readonly<Record<CopyMode, MessageKey>> = {
    full: 'campaigns.duplicate.name',
    template: 'campaigns.template.name'
  };

  async function run(operation: () => Promise<void>) {
    busy = true;
    done = '';
    failed = false;
    try {
      await operation();
    } catch (error) {
      console.error(error);
      failed = true;
    }
    busy = false;
  }

  const duplicate = (mode: CopyMode) =>
    run(async () => {
      const copyId = crypto.randomUUID();
      const name = copyName(campaign.name, (name) => t(LABELS[mode], { name }));
      // The screen says when it fails.
      if (await duplicateCampaign({ id: campaign.id, copyId, name, mode })) onCopied(copyId);
    });

  const save = () =>
    run(async () => {
      const missing = await exportCampaign(campaign, t('campaigns.export.title'), [
        { name: t('campaigns.archive.files'), extensions: ['zip'] }
      ]);
      if (missing === null) return;
      done = missing
        ? t('campaigns.export.missing', { count: missing })
        : t('campaigns.export.done');
    });
</script>

<div class="tools" role="group" aria-label={t('campaigns.tools')} aria-busy={busy}>
  <button type="button" class="button" disabled={busy} onclick={() => duplicate('full')}>
    {t('campaigns.duplicate')}
  </button>
  <button type="button" class="button" disabled={busy} onclick={() => duplicate('template')}>
    {t('campaigns.template')}
  </button>
  <button type="button" class="button" disabled={busy} onclick={save}>
    {t('campaigns.export')}
  </button>
  <button type="button" class="button" onclick={() => setArchived(campaign.id, !campaign.archived)}>
    {t(campaign.archived ? 'campaigns.unarchive' : 'campaigns.archive')}
  </button>
</div>
<p class="help">{t('campaigns.tools.help')}</p>
<p class="status" role="status">{done}</p>
{#if failed}
  <p class="alert" role="alert">{t('campaigns.failed')}</p>
{/if}

<style>
  .tools {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 0.75rem;
  }

  .tools button {
    overflow-wrap: anywhere;
  }

  .help {
    margin: 0.5rem 0 0;
    color: var(--muted);
    font-size: 0.875rem;
  }

  .status:not(:empty) {
    margin: 0.5rem 0 0;
    color: var(--accent);
  }

  .status:empty {
    margin: 0;
  }

  .alert {
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--accent);
    border-radius: var(--radius);
  }
</style>
