<script lang="ts">
  import type { Snippet } from 'svelte';

  let { title, help, children }: { title: string; help?: string; children: Snippet } = $props();
</script>

<div class="row">
  <div class="about">
    <h3>{title}</h3>
    {#if help}<p>{help}</p>{/if}
  </div>
  <div class="control">{@render children()}</div>
</div>

<style>
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.75rem 1.5rem;
    padding: 0.875rem 0;
    border-bottom: 1px solid var(--line);
  }

  .about {
    flex: 1 1 14rem;
  }

  .control {
    flex: 0 1 auto;
    min-width: 0;
  }

  h3 {
    margin: 0;
    font-size: inherit;
  }

  p {
    margin: 0.125rem 0 0;
    color: var(--muted);
  }
</style>
