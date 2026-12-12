<script lang="ts">
  import type { Snippet } from 'svelte';
  import { formatNumber, t } from '$lib/i18n';
  import ChoiceGroup from '$lib/settings/ui/ChoiceGroup.svelte';
  import { LIKELIHOODS, MEANING_ORACLES, QUESTION_LIMIT, type Likelihood } from '../types';
  import { oracleChance } from '../yes-no';
  import { askQuestion, drawWords, oracleForm } from './oracle.svelte';

  /** The result, below everything that can produce one. */
  let { children }: { children: Snippet } = $props();

  let field: HTMLInputElement;

  const options = $derived(
    LIKELIHOODS.map((value) => ({
      value,
      label: t('oracle.likelihood.option', {
        name: t(`oracle.likelihood.${value}`),
        chance: formatNumber(oracleChance(value))
      })
    }))
  );

  function onsubmit(event: SubmitEvent) {
    event.preventDefault();
    askQuestion(oracleForm.question, oracleForm.likelihood);
    // Typing replaces the question; Enter asks the same one again.
    field.focus();
    field.select();
  }
</script>

<form {onsubmit}>
  <div class="ask">
    <!-- Focused on arrival: Enter alone asks. -->
    <!-- svelte-ignore a11y_autofocus -->
    <input
      bind:this={field}
      bind:value={oracleForm.question}
      type="text"
      class="question"
      maxlength={QUESTION_LIMIT}
      aria-label={t('oracle.question')}
      placeholder={t('oracle.question')}
      autocomplete="off"
      autofocus
    />
    <button type="submit" class="button primary">{t('oracle.ask')}</button>
  </div>
  <ChoiceGroup
    label={t('oracle.likelihood')}
    name="likelihood"
    value={oracleForm.likelihood}
    {options}
    onchange={(value) => (oracleForm.likelihood = value as Likelihood)}
  />
</form>

<div class="words" role="group" aria-label={t('oracle.words')}>
  <span aria-hidden="true">{t('oracle.words')}</span>
  {#each MEANING_ORACLES as oracle (oracle)}
    <button type="button" class="button" onclick={() => drawWords(oracleForm.question, oracle)}>
      {t(`oracle.meaning.${oracle}`)}
    </button>
  {/each}
</div>

{@render children()}

<style>
  form {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  /* In a narrow window the button goes under the field, which keeps a readable width. */
  .ask {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .question {
    flex: 1 1 14rem;
    min-width: 0;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
    color: var(--fg);
    font: inherit;
    font-size: 1.25rem;
  }

  .primary {
    border-color: var(--accent);
    background: var(--accent);
    color: var(--on-accent);
    font-weight: 600;
  }

  .words {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    margin-top: 0.75rem;
  }

  .words span {
    color: var(--muted);
  }

  .words button {
    min-height: var(--rail-target);
  }
</style>
