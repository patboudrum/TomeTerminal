<script lang="ts">
  import { getCurrentCampaign } from '$lib/campaigns/service.svelte';
  import { formatDate, t } from '$lib/i18n';
  import { dateOf, entryName } from '../name';
  import { say, sendToJournal, type Sent } from '../send';
  import type { Say } from '../results';

  let { id, block }: { id: string; block: (say: Say) => string } = $props();

  const campaign = $derived(getCurrentCampaign());
  let sending = $state(false);
  /** What came of the last press, for the result it was pressed for. */
  let done = $state.raw<{ id: string; sent: Sent } | null>(null);

  const message = $derived.by(() => {
    if (done?.id !== id) return '';
    const { sent } = done;
    if (!sent) return t('journal.send.failed');
    if (sent === 'elsewhere') return t('journal.send.sent');
    const untitled = (createdAt: string) =>
      t('journal.untitled', {
        date: formatDate(dateOf(createdAt), { dateStyle: 'medium', timeStyle: 'short' })
      });
    return t('journal.send.done', { name: entryName(sent, untitled) });
  });

  async function send() {
    if (!campaign || sending) return;
    sending = true;
    const sentFor = id;
    done = { id: sentFor, sent: await sendToJournal(campaign.id, block(say)) };
    sending = false;
  }
</script>

<!-- The journal belongs to a campaign: without one, there is nowhere to send to. -->
{#if campaign}
  <div class="send">
    <button type="button" class="button" onclick={send}>{t('journal.send')}</button>
    <span role="status">{message}</span>
  </div>
{/if}

<style>
  .send {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    align-items: center;
    gap: 0.25rem 0.75rem;
    margin: 0.5rem 0;
  }

  span {
    color: var(--muted);
    overflow-wrap: anywhere;
  }
</style>
