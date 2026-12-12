<script lang="ts">
  import { formatNumber, t } from '$lib/i18n';
  import type { OracleEntry } from '../types';

  let { entry }: { entry: OracleEntry } = $props();

  const answer = $derived(entry.answer);
  const meaning = $derived(entry.meaning);
  const focus = $derived(entry.focus);
  const generated = $derived(entry.generated);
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

{#if generated}
  <p class="detail">{generated.name}</p>
  <dl class="generated" class:single={generated.parts.length === 1} lang={generated.language}>
    {#each generated.parts as part, index (index)}
      <!-- A lone column often bears the name of its generator: said once. -->
      <dt class:visually-hidden={generated.parts.length === 1}>{part.name}</dt>
      <dd>{part.text}</dd>
    {/each}
  </dl>
  <p class="detail">
    {generated.parts
      .map((part) =>
        t('oracle.die', { sides: formatNumber(part.outOf), roll: formatNumber(part.roll) })
      )
      .join(' · ')}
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

  /* Name and result side by side: a generator of several columns stays short. */
  .generated {
    display: grid;
    grid-template-columns: auto minmax(0, auto);
    justify-content: center;
    align-items: baseline;
    gap: 0.25rem 1rem;
    margin: 0.25rem 0 0.5rem;
    overflow-wrap: anywhere;
  }

  .generated.single {
    display: block;
  }

  dt {
    color: var(--muted);
    text-align: right;
  }

  dd {
    margin: 0;
    color: var(--accent);
    font-family: var(--font-head);
    font-size: 1.5rem;
    text-align: left;
  }

  .single dd {
    text-align: center;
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
