<script lang="ts">
  import { APP_NAME, APP_VERSION } from '$lib/app-info';
  import { getLocale, languageName, LOCALES, setLocale, t } from '$lib/i18n';
  import Icon from './Icon.svelte';
</script>

<footer>
  <span class="campaign">{t('status.noCampaign')}</span>
  <div class="end">
    <label class="language">
      <select
        aria-label={t('status.language')}
        title={t('status.language')}
        value={getLocale()}
        onchange={(event) => setLocale(event.currentTarget.value)}
      >
        {#each LOCALES as locale (locale)}
          <option value={locale} lang={locale}>{languageName(locale)}</option>
        {/each}
      </select>
      <Icon name="chevron" size={12} />
    </label>
    <span>{APP_NAME} {APP_VERSION}</span>
  </div>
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
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .end {
    display: flex;
    flex: none;
    align-items: center;
    gap: 1rem;
  }

  .language {
    display: flex;
    align-items: center;
  }

  select {
    appearance: none;
    padding: 0 0.25rem;
    border: 0;
    border-radius: var(--radius);
    background: transparent;
    color: inherit;
    font: inherit;
    cursor: pointer;
    /* As wide as the longest language name: keep the current one next to the chevron. */
    text-align-last: right;
  }

  /* The status bar is accent-coloured: the default outline would be invisible there. */
  select:focus-visible {
    outline-color: var(--on-accent);
  }

  option {
    background: var(--panel);
    color: var(--fg);
  }

  .language :global(svg) {
    pointer-events: none;
  }
</style>
