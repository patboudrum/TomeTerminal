<script lang="ts">
  import { formatNumber, t } from '$lib/i18n';
  import type { OracleEntry } from '../types';

  let { entry }: { entry: OracleEntry } = $props();

  const answer = $derived(entry.answer);
  const meaning = $derived(entry.meaning);
  const focus = $derived(entry.focus);
</script>

{#if entry.question}
  <p class="question">{entry.question}</p>
{/if}

{#if answer}
  <p class="answer">{t(`oracle.answer.${answer.answer}`)}</p>
  <p class="detail">
    {t('oracle.roll', {
      roll: formatNumber(answer.roll),
      chance: formatNumber(answer.chance),
      likelihood: t(`oracle.likelihood.${answer.likelihood}`)
    })}
  </p>
  {#if answer.tension}
    <p class="detail">
      {t('oracle.tension.roll', {
        level: formatNumber(answer.tension.level),
        roll: formatNumber(answer.tension.roll)
      })}
    </p>
  {/if}
  {#if answer.event}
    <p class="event">{t(answer.tension ? 'oracle.event.tension' : 'oracle.event')}</p>
  {/if}
{/if}

{#if meaning}
  {#if !answer}
    <p class="detail">{t(`oracle.meaning.${meaning.oracle}`)}</p>
  {/if}
  <ul class="drawn" class:small={answer} lang={meaning.language}>
    {#each meaning.draws as draw, index (index)}
      <li>{draw.word}</li>
    {/each}
  </ul>
  <p class="detail">
    {t('oracle.words.rolls', {
      rolls: meaning.draws.map((draw) => formatNumber(draw.roll)).join(' · ')
    })}
  </p>
{/if}

{#if focus}
  <p class="detail subject">{t(`oracle.focus.${focus.kind}`)}</p>
  <p class="focus" class:small={answer}>{focus.name}</p>
  <p class="detail">
    {t('oracle.focus.roll', { roll: formatNumber(focus.roll), count: formatNumber(focus.outOf) })}
  </p>
{/if}

<style>
  p {
    margin: 0;
  }

  .question {
    overflow-wrap: anywhere;
    font-style: italic;
  }

  .answer,
  .drawn,
  .focus {
    color: var(--accent);
    font-family: var(--font-head);
  }

  .answer {
    font-size: 2.75rem;
    line-height: 1.2;
  }

  .drawn {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0 0.75rem;
    margin: 0;
    padding: 0;
    font-size: 2rem;
    list-style: none;
  }

  .drawn.small {
    margin-top: 0.5rem;
    font-size: 1.5rem;
  }

  .drawn li:not(:first-child)::before {
    content: '·' / '';
    margin-right: 0.75rem;
    color: var(--muted);
  }

  .detail {
    color: var(--muted);
  }

  .focus {
    overflow-wrap: anywhere;
    font-size: 2rem;
  }

  .focus.small {
    font-size: 1.5rem;
  }

  .subject {
    margin-top: 0.5rem;
  }

  .event {
    width: fit-content;
    margin: 0.5rem auto 0;
    padding: 0.125rem 0.75rem;
    border: 1px solid var(--accent);
    border-radius: var(--radius);
    font-weight: 600;
  }
</style>
