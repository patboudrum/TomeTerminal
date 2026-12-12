<script lang="ts">
  import { t } from '$lib/i18n';
  import type { AppModule } from './modules';

  let { module }: { module: AppModule } = $props();
</script>

<section>
  <h1>{t(module.label)}</h1>
  <p>{t('placeholder.body', { ...module.plannedIn })}</p>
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

  /* Skin ornament, decorative only: empty alternative text for screen readers. */
  h1::before,
  h1::after {
    content: var(--ornament) / '';
    margin: 0 0.4em;
    font-size: 0.7em;
  }

  p {
    margin: 0;
    color: var(--muted);
  }
</style>
