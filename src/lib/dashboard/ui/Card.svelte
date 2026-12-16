<script lang="ts">
  import type { Snippet } from 'svelte';

  let { id, title, children }: { id: string; title: string; children: Snippet } = $props();
</script>

<section aria-labelledby={id}>
  <h3 {id}>{title}</h3>
  {@render children()}
</section>

<style>
  section {
    min-width: 0;
    /* Less on a narrow window: the clock buttons need the room. */
    padding: 0.75rem min(1rem, 3vw) 1rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
    overflow-wrap: anywhere;
  }

  h3 {
    margin: 0 0 0.5rem;
    color: var(--accent);
    font-family: var(--font-head);
    font-size: 1rem;
  }

  section :global(p) {
    margin: 0 0 0.5rem;
  }

  section :global(ul) {
    margin: 0 0 0.75rem;
    padding: 0;
    list-style: none;
  }

  section :global(li) {
    padding: 0.375rem 0;
    border-bottom: 1px solid var(--line);
  }

  section :global(.muted) {
    color: var(--muted);
  }
</style>
