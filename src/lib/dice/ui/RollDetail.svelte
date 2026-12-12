<script lang="ts">
  import { formatNumber, t } from '$lib/i18n';
  import { LIMITS } from '../types';
  import { face, isFresh, marks, termNotation, type Mark } from './present';
  import type { Roll } from '../history/store';

  let { roll }: { roll: Roll | null } = $props();

  const result = $derived(roll?.result);
  const fresh = $derived(roll !== null && isFresh(roll.rolledAt, Date.now()));
  const present = $derived(
    new Set(result?.terms.flatMap((term) => term.dice.flatMap(marks)) ?? [])
  );
  const LEGEND: readonly Mark[] = ['dropped', 'rerolled', 'explosion', 'success'];
</script>

{#if result}
  {#if result.truncated}
    <p class="warning" role="alert">{t('dice.truncated', { limit: LIMITS.draws })}</p>
  {/if}

  <!-- New dice for each roll, so that the animation plays again. -->
  {#key roll?.id}
    <ol class={['terms', { fresh }]} aria-label={t('dice.detail')}>
      {#each result.terms as { term, dice, subtotal }, index (index)}
        <li class="term">
          <div class="heading">
            <span>{term.sign < 0 ? '− ' : index > 0 ? '+ ' : ''}{termNotation(term)}</span>
            {#if dice.length}<strong>{formatNumber(Math.abs(subtotal))}</strong>{/if}
          </div>
          {#if dice.length}
            <ul>
              {#each dice as die, position (position)}
                {@const about = marks(die)}
                {@const words = [
                  face(term, die.value),
                  ...about.map((mark) => t(`dice.mark.${mark}`))
                ].join(', ')}
                <li class={['die', ...about]} title={words}>
                  <span aria-hidden="true">{face(term, die.value)}</span>
                  <span class="visually-hidden">{words}</span>
                </li>
              {/each}
            </ul>
          {/if}
        </li>
      {/each}
    </ol>
  {/key}

  {#if present.size}
    <ul class="legend" aria-hidden="true">
      {#each LEGEND.filter((mark) => present.has(mark)) as mark (mark)}
        <li><span class={['die', 'sample', mark]}>6</span> {t(`dice.mark.${mark}`)}</li>
      {/each}
    </ul>
  {/if}
{/if}

<style>
  p {
    margin: 0;
  }

  .warning {
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--accent);
    border-radius: var(--radius);
  }

  ol,
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .term {
    padding: 0.75rem 0;
    border-bottom: 1px solid var(--line);
  }

  .heading {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    overflow-wrap: anywhere;
  }

  .term ul {
    display: flex;
    flex-wrap: wrap;
    gap: 0.375rem;
    padding-top: 0.5rem;
  }

  .die {
    display: inline-grid;
    place-items: center;
    min-width: 2.25rem;
    height: 2.25rem;
    padding: 0 0.375rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--raised);
    font-weight: 600;
  }

  /*
   * Dice tumble into place, one after the other for the first ones. Beyond forty of a term they
   * just appear: a thousand moving dice would be neither sober nor smooth.
   */
  .fresh .die:nth-child(-n + 40) {
    animation: settle 0.25s ease-out backwards;
  }

  .fresh .die:nth-child(n + 2) {
    animation-delay: 30ms;
  }

  .fresh .die:nth-child(n + 4) {
    animation-delay: 70ms;
  }

  .fresh .die:nth-child(n + 7) {
    animation-delay: 110ms;
  }

  .fresh .die:nth-child(n + 11) {
    animation-delay: 150ms;
  }

  @keyframes settle {
    from {
      opacity: 0;
      transform: rotate(-90deg) scale(0.6);
    }
  }

  /* Each state differs by its shape, not only by its colour. */
  .dropped,
  .rerolled {
    border-style: dashed;
    background: transparent;
    color: var(--muted);
    font-weight: 400;
    text-decoration: line-through;
  }

  .rerolled {
    border-style: dotted;
    border-width: 2px;
    font-style: italic;
  }

  .explosion {
    border: 3px double var(--accent);
  }

  .success {
    background: var(--accent);
    color: var(--on-accent);
    border-color: var(--accent);
  }

  .explosion.success {
    border-color: var(--fg);
  }

  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1.25rem;
    padding-top: 0.75rem;
    color: var(--muted);
    font-size: 0.8125rem;
  }

  .legend li {
    display: flex;
    align-items: center;
    gap: 0.375rem;
  }

  .sample {
    min-width: 1.5rem;
    height: 1.5rem;
    color: var(--fg);
  }

  .sample.dropped,
  .sample.rerolled {
    color: var(--muted);
  }

  .sample.success {
    color: var(--on-accent);
  }
</style>
