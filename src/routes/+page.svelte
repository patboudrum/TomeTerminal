<script lang="ts">
  import { onMount } from 'svelte';
  import { invoke } from '@tauri-apps/api/core';
  import { APP_NAME, isTauri } from '$lib/app-info';

  // Tells the Rust side that the page, the CSP and the IPC bridge all work (used by the CI smoke test).
  onMount(() => {
    if (isTauri()) void invoke('app_ready');
  });
</script>

<main>
  <h1>{APP_NAME}</h1>
</main>

<style>
  :global(body) {
    margin: 0;
    background: #14110c;
    color: #ece1c8;
    font-family: system-ui, sans-serif;
  }
  main {
    display: grid;
    place-items: center;
    min-height: 100vh;
  }
  h1 {
    font-family: Georgia, serif;
    color: #d4a43a;
  }
</style>
