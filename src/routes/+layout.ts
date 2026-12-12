import { loadPreferences } from '$lib/settings/preferences.svelte';

// The app is a client-side SPA rendered inside the Tauri webview.
export const ssr = false;
export const prerender = false;

// Before the first render, so that the saved skin and language never flash in.
export const load = async () => {
  await loadPreferences();
};
