<script lang="ts">
  import AiSettings from '$lib/ai/ui/AiSettings.svelte';
  import ShortcutList from '$lib/commands/ShortcutList.svelte';
  import { formatNumber, getLocale, languageName, LOCALES, systemLocale, t } from '$lib/i18n';
  import { choose, getChoices } from '$lib/settings/preferences.svelte';
  import ChoiceGroup from '$lib/settings/ui/ChoiceGroup.svelte';
  import DataFolderSetting from '$lib/settings/ui/DataFolderSetting.svelte';
  import SettingRow from '$lib/settings/ui/SettingRow.svelte';
  import SkinPicker from '$lib/settings/ui/SkinPicker.svelte';
  import {
    DENSITIES,
    FONT_SCALES,
    getAnimations,
    getDensity,
    getFontScale,
    getSkin
  } from '$lib/skins';

  // Empty value: follow the system.
  const languages = $derived([
    { value: '', label: t('settings.locale.system', { name: languageName(systemLocale()) }) },
    ...LOCALES.map((locale) => ({ value: locale, label: languageName(locale), lang: locale }))
  ]);
  // Re-read on a language change: percentages are written differently.
  const textSizes = $derived(
    getLocale() &&
      FONT_SCALES.map((scale) => ({
        value: String(scale),
        label: formatNumber(scale, { style: 'percent' })
      }))
  );
</script>

<div class="page">
  <h1 class="ornate">{t('module.settings')}</h1>

  <section>
    <h2>{t('settings.appearance')}</h2>
    <SettingRow title={t('settings.skin')}>
      <SkinPicker value={getSkin().id} onchange={(skin) => choose({ skin })} />
    </SettingRow>
    <SettingRow title={t('settings.textSize')}>
      <ChoiceGroup
        label={t('settings.textSize')}
        name="text-size"
        value={String(getFontScale())}
        options={textSizes || []}
        onchange={(scale) => choose({ fontScale: Number(scale) })}
      />
    </SettingRow>
    <SettingRow title={t('settings.density')} help={t('settings.density.help')}>
      <ChoiceGroup
        label={t('settings.density')}
        name="density"
        value={getDensity()}
        options={DENSITIES.map((density) => ({ value: density, label: t(`density.${density}`) }))}
        onchange={(density) => choose({ density })}
      />
    </SettingRow>
    <SettingRow title={t('settings.animations')} help={t('settings.animations.help')}>
      <label class="check">
        <input
          type="checkbox"
          checked={getAnimations()}
          onchange={(event) => choose({ animations: event.currentTarget.checked })}
        />
        {t('settings.animations.enabled')}
      </label>
    </SettingRow>
  </section>

  <section>
    <h2>{t('settings.language')}</h2>
    <SettingRow title={t('settings.locale')}>
      <ChoiceGroup
        label={t('settings.locale')}
        name="locale"
        value={getChoices().locale ?? ''}
        options={languages}
        onchange={(locale) => choose({ locale: locale || undefined })}
      />
    </SettingRow>
  </section>

  <section>
    <h2>{t('settings.ai')}</h2>
    <AiSettings />
  </section>

  <section>
    <h2>{t('settings.shortcuts')}</h2>
    <ShortcutList />
  </section>

  <section>
    <h2>{t('settings.data')}</h2>
    <SettingRow title={t('settings.dataFolder')} help={t('settings.dataFolder.help')}>
      <DataFolderSetting />
    </SettingRow>
  </section>
</div>

<style>
  .page {
    max-width: 52rem;
    margin: 0 auto;
    padding: 1.5rem 2rem 3rem;
  }

  h1,
  h2 {
    color: var(--accent);
    font-family: var(--font-head);
  }

  h1 {
    margin: 0 0 0.5rem;
    text-align: center;
  }

  h2 {
    margin: 1.5rem 0 0;
    font-size: 1.125rem;
  }

  .check {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    cursor: pointer;
  }

  input[type='checkbox'] {
    width: 1.125rem;
    height: 1.125rem;
    margin: 0;
    accent-color: var(--accent);
  }
</style>
