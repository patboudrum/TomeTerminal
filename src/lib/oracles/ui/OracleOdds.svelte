<script lang="ts">
  import { formatNumber, t } from '$lib/i18n';
  import type { Likelihood } from '../types';
  import { answerBands } from '../yes-no';

  let { likelihood, tension }: { likelihood: Likelihood; tension: number } = $props();
</script>

<details>
  <summary>{t('oracle.odds')}</summary>
  <table>
    <caption>{t(`oracle.likelihood.${likelihood}`)}</caption>
    <thead>
      <tr>
        <th scope="col">{t('oracle.odds.die')}</th>
        <th scope="col">{t('oracle.odds.answer')}</th>
      </tr>
    </thead>
    <tbody>
      {#each answerBands(likelihood) as band (band.answer)}
        <tr>
          <td>
            {band.from === band.to
              ? formatNumber(band.from)
              : t('oracle.odds.band', {
                  from: formatNumber(band.from),
                  to: formatNumber(band.to)
                })}
          </td>
          <td>{t(`oracle.answer.${band.answer}`)}</td>
        </tr>
      {/each}
    </tbody>
  </table>
  <p>
    {tension
      ? t('oracle.odds.event.tension', { level: formatNumber(tension) })
      : t('oracle.odds.event')}
  </p>
</details>

<style>
  details {
    margin-top: 1rem;
  }

  summary {
    min-height: var(--close-target);
    cursor: pointer;
  }

  table {
    border-collapse: collapse;
  }

  caption {
    text-align: left;
    font-weight: 600;
  }

  th,
  td {
    padding: 0.125rem 1rem 0.125rem 0;
    border-bottom: 1px solid var(--line);
    text-align: left;
  }

  p {
    margin: 0.5rem 0 0;
    color: var(--muted);
  }
</style>
