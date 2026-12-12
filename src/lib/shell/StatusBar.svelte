<script lang="ts">
  import { APP_NAME, APP_VERSION } from '$lib/app-info';
  import { getLocale, languageName, LOCALES, setLocale, t } from '$lib/i18n';
  import { DENSITIES, getDensity, getSkin, setDensity, setSkin, skinName, SKINS } from '$lib/skins';
  import StatusSelect from './StatusSelect.svelte';
</script>

<footer>
  <span class="campaign">{t('status.noCampaign')}</span>
  <div class="end">
    <StatusSelect
      label={t('status.skin')}
      value={getSkin().id}
      options={SKINS.map((skin) => ({ value: skin.id, label: skinName(skin, getLocale()) }))}
      onchange={setSkin}
    />
    <StatusSelect
      label={t('status.density')}
      value={getDensity()}
      options={DENSITIES.map((density) => ({ value: density, label: t(`density.${density}`) }))}
      onchange={setDensity}
    />
    <StatusSelect
      label={t('status.language')}
      value={getLocale()}
      options={LOCALES.map((locale) => ({
        value: locale,
        label: languageName(locale),
        lang: locale
      }))}
      onchange={setLocale}
    />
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
</style>
