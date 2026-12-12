<script lang="ts">
  import { APP_NAME, APP_VERSION } from '$lib/app-info';
  import { t } from '$lib/i18n';
</script>

<footer>
  <span class="campaign">{t('status.noCampaign')}</span>
  <span class="version">{APP_NAME} {APP_VERSION}</span>
</footer>

<style>
  footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 0 0.75rem;
    overflow: hidden;
    background: var(--accent);
    color: var(--on-accent);
    font-size: 0.75rem;
    white-space: nowrap;
  }

  .campaign {
    font-weight: 700;
  }
</style>
