<script lang="ts">
  import { t } from '$lib/i18n';
  import type { AppModule } from './modules';

  let { module }: { module: AppModule } = $props();

  const step = $derived(
    t(module.plannedIn.kind === 'phase' ? 'step.phase' : 'step.stage', {
      number: module.plannedIn.number
    })
  );
</script>

<section>
  <h1>{t(module.label)}</h1>
  <p>{t('placeholder.body', { step })}</p>
</section>

<style>
  section {
    display: grid;
    place-content: center;
    min-height: 100%;
    padding: 1.5rem;
    text-align: center;
  }

  h1 {
    margin: 0 0 0.5rem;
    color: var(--accent);
    font-family: var(--font-head);
  }

  p {
    margin: 0;
    color: var(--muted);
  }
</style>
