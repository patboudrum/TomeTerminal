<script lang="ts">
  import { resolve } from '$app/paths';
  import AiIndicator from '$lib/ai/ui/AiIndicator.svelte';
  import { getCurrentCampaign } from '$lib/campaigns/service.svelte';
  import { currentScene } from '$lib/campaigns/story';
  import { APP_NAME, APP_VERSION } from '$lib/app-info';
  import { getNextRedo, getNextUndo, getNotice, redo, undo } from '$lib/history/undo.svelte';
  import { t } from '$lib/i18n';
  import { getSettingsWarning } from '$lib/settings/preferences.svelte';
  import { getEntries } from '$lib/trash/service.svelte';

  const warning = $derived(getSettingsWarning());
  const notice = $derived(getNotice());
  const nextUndo = $derived(getNextUndo());
  const nextRedo = $derived(getNextRedo());
  const entries = $derived(getEntries());

  const message = $derived.by(() => {
    if (notice) {
      const action = t(notice.action.key, notice.action.values);
      return t(`status.${notice.outcome}`, { action });
    }
    if (warning) return t(`status.settings.${warning}`);
    const campaign = getCurrentCampaign();
    if (!campaign) return t('status.noCampaign');
    const scene = currentScene(campaign)?.scene;
    return scene
      ? t('status.scene', { campaign: campaign.name, scene: scene.name })
      : t('status.campaign', { name: campaign.name });
  });
</script>

<footer>
  <span class="message" role="status">{message}</span>
  <div class="end">
    {#if nextUndo}
      <button
        type="button"
        class="undo"
        title={t('status.undo.title', { action: t(nextUndo.key, nextUndo.values) })}
        onclick={undo}
      >
        {t('status.undo')}
      </button>
    {/if}
    {#if nextRedo}
      <button
        type="button"
        class="redo"
        title={t('status.redo.title', { action: t(nextRedo.key, nextRedo.values) })}
        onclick={redo}
      >
        {t('status.redo')}
      </button>
    {/if}
    <AiIndicator />
    <a href={resolve('/trash')}>
      {entries ? t('status.trash', { count: entries.length }) : t('module.trash')}
    </a>
  </div>
  <span class="version">{APP_NAME} {APP_VERSION}</span>
</footer>

<style>
  footer {
    display: flex;
    align-items: center;
    gap: 1rem;
    padding: 0 0.75rem;
    overflow: hidden;
    background: var(--accent);
    color: var(--on-accent);
    font-size: 0.75rem;
    white-space: nowrap;
  }

  .message {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    font-weight: 700;
  }

  .end {
    display: flex;
    flex: none;
    gap: 1rem;
  }

  /* The least useful piece gives way first when the window is narrow. */
  .version {
    flex: 0 100 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  button,
  a {
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-decoration: underline;
    cursor: pointer;
  }

  /* The status bar is accent-coloured: the default outline would be invisible there. */
  button:focus-visible,
  a:focus-visible {
    outline-color: var(--on-accent);
  }
</style>
