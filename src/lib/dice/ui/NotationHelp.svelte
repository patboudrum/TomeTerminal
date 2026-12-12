<script lang="ts">
  import { t, type MessageKey } from '$lib/i18n';

  const EXAMPLES: readonly [string, MessageKey][] = [
    ['2d6+1d4-3', 'dice.help.sum'],
    ['4d6kh3 · 4d6dl1', 'dice.help.keep'],
    ['d20adv · d20dis', 'dice.help.advantage'],
    ['3d6! · 3d6!>=5', 'dice.help.explode'],
    ['2d6r · 2d6ro<3', 'dice.help.reroll'],
    ['6d10>=8', 'dice.help.pool'],
    ['10d10>=8!', 'dice.help.poolExplode'],
    ['4dF', 'dice.help.fudge'],
    ['d66 · d%', 'dice.help.special']
  ];
</script>

<details>
  <summary>{t('dice.help')}</summary>
  <dl>
    {#each EXAMPLES as [example, meaning] (example)}
      <dt><code>{example}</code></dt>
      <dd>{t(meaning)}</dd>
    {/each}
  </dl>
</details>

<style>
  details {
    margin-top: 2rem;
    color: var(--muted);
  }

  summary {
    cursor: pointer;
  }

  dl {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
    gap: 0.25rem 1rem;
    margin: 0.75rem 0 0;
  }

  dt {
    color: var(--fg);
  }

  dd {
    margin: 0;
  }
</style>
