<script lang="ts">
  import { formatDate, t, type MessageKey } from '$lib/i18n';
  import { SNAPSHOT_LIMITS, type SheetSnapshot, type SnapshotOrigin } from '../types';

  let {
    name,
    snapshots,
    busy = false,
    ontake,
    onrestore,
    ondelete,
    onclose
  }: {
    name: string;
    /** `null` when the history could not be read. */
    snapshots: readonly SheetSnapshot[] | null;
    busy?: boolean;
    ontake: (label: string) => void;
    onrestore: (snapshot: SheetSnapshot) => void;
    ondelete: (snapshot: SheetSnapshot) => void;
    onclose: () => void;
  } = $props();

  const ORIGIN: Readonly<Record<Exclude<SnapshotOrigin, 'manual'>, MessageKey>> = {
    upgrade: 'sheets.history.origin.upgrade',
    restore: 'sheets.history.origin.restore'
  };

  let label = $state('');

  const nameOf = (snapshot: SheetSnapshot): string =>
    snapshot.origin !== 'manual'
      ? t(ORIGIN[snapshot.origin])
      : snapshot.label || t('sheets.history.unnamed');

  const when = (iso: string) =>
    formatDate(new Date(iso), { dateStyle: 'medium', timeStyle: 'short' });

  function take(event: SubmitEvent) {
    event.preventDefault();
    ontake(label);
    label = '';
  }
</script>

<div class="history" role="group" aria-label={t('sheets.history.title', { name })}>
  <h3>{t('sheets.history.title', { name })}</h3>
  <p class="note">{t('sheets.history.help')}</p>

  <form onsubmit={take}>
    <label>
      <span>{t('sheets.history.label')}</span>
      <input type="text" bind:value={label} maxlength={SNAPSHOT_LIMITS.label} autocomplete="off" />
    </label>
    <button type="submit" class="button" disabled={busy}>{t('sheets.history.take')}</button>
  </form>

  {#if snapshots === null}
    <p class="alert" role="alert">{t('sheets.history.unreadable')}</p>
  {:else if snapshots.length === 0}
    <p class="note">{t('sheets.history.empty')}</p>
  {:else}
    <ul>
      {#each snapshots as snapshot (snapshot.id)}
        <li>
          <div class="what">
            <strong>{nameOf(snapshot)}</strong>
            <span class="note">
              {t('sheets.history.entry', {
                date: when(snapshot.takenAt),
                version: snapshot.templateVersion,
                count: Object.keys(snapshot.values).length
              })}
            </span>
          </div>
          <div class="actions">
            <button
              type="button"
              class="button"
              disabled={busy}
              aria-label={t('sheets.history.restore.named', { name: nameOf(snapshot) })}
              onclick={() => onrestore(snapshot)}
            >
              {t('sheets.history.restore')}
            </button>
            <button
              type="button"
              class="button"
              disabled={busy}
              aria-label={t('sheets.history.delete.named', { name: nameOf(snapshot) })}
              onclick={() => ondelete(snapshot)}
            >
              {t('sheets.history.delete')}
            </button>
          </div>
        </li>
      {/each}
    </ul>
  {/if}

  <div class="actions">
    <button type="button" class="button" onclick={onclose}>{t('sheets.history.close')}</button>
  </div>
</div>

<style>
  .history {
    display: grid;
    gap: 0.5rem;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--bg);
  }

  h3 {
    margin: 0;
    color: var(--accent);
    font-family: var(--font-head);
    font-size: 0.95rem;
  }

  p {
    margin: 0;
  }

  .note {
    color: var(--muted);
  }

  .alert {
    padding: 0.25rem 0.5rem;
    border: 1px solid var(--accent);
    border-radius: var(--radius);
  }

  form,
  .actions,
  .what {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: 0.5rem 0.75rem;
  }

  .what {
    align-items: baseline;
  }

  label {
    display: grid;
    gap: 0.125rem;
  }

  input {
    min-width: 12rem;
    padding: 0.25rem 0.5rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
    color: var(--fg);
    font: inherit;
  }

  ul {
    display: grid;
    gap: 0.5rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li {
    display: grid;
    gap: 0.25rem;
    padding-top: 0.5rem;
    border-top: 1px solid var(--line);
  }

  button:disabled {
    cursor: default;
    opacity: 0.5;
  }
</style>
