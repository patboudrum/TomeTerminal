<script lang="ts">
  import { t } from '$lib/i18n';
  import Icon from './Icon.svelte';
  import { getModule, type ModuleId } from './modules';

  let { module, onattach }: { module: ModuleId; onattach: () => void } = $props();
</script>

<div class="detached-bar">
  <span class="name">
    <Icon name={module} size={16} />
    <span class="label">{t(getModule(module).label)}</span>
  </span>
  <button
    type="button"
    title={t('window.attach')}
    aria-label={t('window.attach')}
    onclick={onattach}
  >
    <Icon name="attach" size={16} />
    <span class="action">{t('window.attach.short')}</span>
  </button>
</div>

<style>
  .detached-bar {
    container-type: inline-size;
    display: flex;
    align-items: stretch;
    justify-content: space-between;
    gap: 0.5rem;
    min-width: 0;
    background: var(--panel);
    border-bottom: 1px solid var(--line);
  }

  .name,
  button {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0 0.75rem;
    white-space: nowrap;
  }

  .name {
    min-width: 0;
  }

  .label {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  button {
    border: 0;
    border-left: 1px solid var(--line);
    background: none;
    color: var(--muted);
    font: inherit;
    cursor: pointer;
  }

  button:hover {
    color: var(--fg);
  }

  /* In `em`, so that it follows the text size: the module name matters more. */
  @container (max-width: 18em) {
    .action {
      display: none;
    }
  }
</style>
