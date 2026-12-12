<script lang="ts">
  import { t } from '$lib/i18n';
  import type { AppModule } from './modules';

  let { module }: { module: AppModule } = $props();
</script>

<section>
  <h1 class="ornate">{t(module.label)}</h1>
  {#if module.plannedIn}
    <p>{t('placeholder.body', { ...module.plannedIn })}</p>
  {/if}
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
