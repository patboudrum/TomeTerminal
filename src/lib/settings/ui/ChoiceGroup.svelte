<script lang="ts">
  // Native radio buttons dressed as a segmented control: arrows and Tab work as expected.
  let {
    label,
    name,
    value,
    options,
    onchange
  }: {
    label: string;
    name: string;
    value: string;
    options: readonly { value: string; label: string; lang?: string }[];
    onchange: (value: string) => void;
  } = $props();
</script>

<div class="group" role="radiogroup" aria-label={label}>
  {#each options as option (option.value)}
    <label lang={option.lang}>
      <input
        type="radio"
        {name}
        value={option.value}
        checked={option.value === value}
        onchange={() => onchange(option.value)}
      />
      {option.label}
    </label>
  {/each}
</div>

<style>
  .group {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
  }

  label {
    position: relative;
    padding: 0.25rem 0.75rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--raised);
    cursor: pointer;
  }

  label:has(input:checked) {
    border-color: var(--accent);
    background: var(--accent);
    color: var(--on-accent);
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
</style>
