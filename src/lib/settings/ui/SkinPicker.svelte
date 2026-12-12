<script lang="ts">
  import { getLocale, t } from '$lib/i18n';
  import { skinName, SKINS } from '$lib/skins';

  let { value, onchange }: { value: string; onchange: (id: string) => void } = $props();
</script>

<div class="skins" role="radiogroup" aria-label={t('settings.skin')}>
  {#each SKINS as skin (skin.id)}
    <label>
      <input
        type="radio"
        name="skin"
        value={skin.id}
        checked={skin.id === value}
        onchange={() => onchange(skin.id)}
      />
      <span
        class="preview"
        aria-hidden="true"
        style:background={skin.colors.bg}
        style:--a={skin.colors.accent}
        style:--b={skin.colors.raised}
        style:--c={skin.colors.fg}
      >
        <i></i><i></i><i></i>
      </span>
      <span class="name">{skinName(skin, getLocale())}</span>
    </label>
  {/each}
</div>

<style>
  .skins {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  label {
    position: relative;
    width: 9rem;
    overflow: hidden;
    border: 2px solid var(--line);
    border-radius: var(--radius);
    background: var(--raised);
    cursor: pointer;
  }

  label:has(input:checked) {
    border-color: var(--accent);
    font-weight: 600;
  }

  label:has(input:focus-visible) {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }

  .preview {
    display: flex;
    align-items: flex-end;
    gap: 0.25rem;
    height: 2.75rem;
    padding: 0.375rem;
  }

  /* Swatches of the previewed skin, not of the current one. */
  i {
    flex: 1;
    height: 0.75rem;
    background: var(--a);
  }

  i:nth-child(2) {
    background: var(--b);
  }

  i:nth-child(3) {
    background: var(--c);
  }

  .name {
    display: block;
    padding: 0.25rem 0.5rem;
  }
</style>
