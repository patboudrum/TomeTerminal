<script lang="ts">
  import { resolve } from '$app/paths';
  import { t } from '$lib/i18n';
</script>

<section>
  <h1>{t('error.notFound')}</h1>
  <a href={resolve('/')}>{t('error.back')}</a>
</section>

<style>
  section {
    display: grid;
    place-content: center;
    min-height: 100%;
    text-align: center;
  }

  a {
    color: var(--accent);
  }
</style>
