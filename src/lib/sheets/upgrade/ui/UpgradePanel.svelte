<script lang="ts">
  import { t, type MessageKey } from '$lib/i18n';
  import type { Variable } from '../../template/types';
  import { isUnchanged, losesValues, shortValue, type DropReason, type UpgradePlan } from '../plan';

  const WHY: Readonly<Record<DropReason, MessageKey>> = {
    removed: 'sheets.upgrade.removed',
    retyped: 'sheets.upgrade.retyped',
    calculated: 'sheets.upgrade.calculated',
    unknown: 'sheets.upgrade.unknown'
  };

  let {
    name,
    plan,
    note = '',
    busy = false,
    onconfirm,
    oncancel
  }: {
    name: string;
    plan: UpgradePlan;
    /** What the new version says changed; may be empty. */
    note?: string;
    busy?: boolean;
    onconfirm: () => void;
    oncancel: () => void;
  } = $props();

  const shown = (variable: Variable) => variable.label.trim() || variable.name;

  // What is left behind, one line each, so that the player knows before agreeing.
  const lost = $derived([
    ...plan.removed.flatMap(({ variable, value }) =>
      value === undefined
        ? []
        : [
            {
              key: `r-${variable.id}`,
              what: 'removed' as DropReason,
              label: shown(variable),
              value
            }
          ]
    ),
    ...plan.dropped.map((item) => ({
      key: `d-${item.id}`,
      what: item.reason,
      label: item.variable ? shown(item.variable) : item.id,
      value: item.value
    }))
  ]);
  const empty = $derived(plan.removed.filter(({ value }) => value === undefined));
</script>

<div
  class="upgrade"
  role="group"
  aria-label={t('sheets.upgrade.title', { name, from: plan.from, to: plan.to })}
>
  <h3>{t('sheets.upgrade.title', { name, from: plan.from, to: plan.to })}</h3>
  {#if note}<p class="note">{t('sheets.upgrade.versionNote', { number: plan.to, note })}</p>{/if}
  <p>{t('sheets.upgrade.carried', { count: plan.carried.length })}</p>

  {#if isUnchanged(plan)}
    <p class="note">{t('sheets.upgrade.unchanged')}</p>
  {:else}
    <ul>
      {#each plan.renamed as { before, after } (after.id)}
        <li>
          {t('sheets.upgrade.renamed', { before: shown(before), after: shown(after) })}
        </li>
      {/each}
      {#each plan.added as variable (variable.id)}
        <li>{t('sheets.upgrade.added', { label: shown(variable) })}</li>
      {/each}
      {#each empty as { variable } (variable.id)}
        <li>{t('sheets.upgrade.removedEmpty')} : {shown(variable)}</li>
      {/each}
    </ul>
  {/if}

  {#if losesValues(plan)}
    <p class="alert" role="alert">{t('sheets.upgrade.losing')}</p>
    <ul class="lost">
      {#each lost as item (item.key)}
        <li>
          {t('sheets.upgrade.lost', {
            what: t(WHY[item.what]),
            label: item.label,
            value: shortValue(item.value)
          })}
        </li>
      {/each}
    </ul>
  {/if}

  <div class="actions">
    <button type="button" class="button" disabled={busy} onclick={onconfirm}>
      {t('sheets.upgrade.confirm', { number: plan.to })}
    </button>
    <button type="button" class="button" disabled={busy} onclick={oncancel}>
      {t('sheets.upgrade.cancel')}
    </button>
  </div>
</div>

<style>
  .upgrade {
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

  ul {
    display: grid;
    gap: 0.25rem;
    margin: 0;
    padding-left: 1.25rem;
  }

  .lost {
    color: var(--fg);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 0.75rem;
  }

  button:disabled {
    cursor: default;
    opacity: 0.5;
  }
</style>
