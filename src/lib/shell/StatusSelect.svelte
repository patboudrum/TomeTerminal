<script lang="ts">
  import Icon from './Icon.svelte';

  let {
    label,
    value,
    options,
    onchange
  }: {
    label: string;
    value: string;
    options: readonly { value: string; label: string; lang?: string }[];
    onchange: (value: string) => void;
  } = $props();
</script>

<label>
  <select
    aria-label={label}
    title={label}
    {value}
    onchange={(event) => onchange(event.currentTarget.value)}
  >
    {#each options as option (option.value)}
      <option value={option.value} lang={option.lang}>{option.label}</option>
    {/each}
  </select>
  <Icon name="chevron" size={12} />
</label>

<style>
  label {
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
    /* As wide as the longest option: keep the current one next to the chevron. */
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

  label :global(svg) {
    pointer-events: none;
  }
</style>
