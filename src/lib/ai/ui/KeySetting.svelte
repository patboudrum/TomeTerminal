<script lang="ts">
  import { isTauri } from '$lib/app-info';
  import { t } from '$lib/i18n';
  import { getChoices } from '$lib/settings/preferences.svelte';
  import SettingRow from '$lib/settings/ui/SettingRow.svelte';
  import { tauriKeys } from '$lib/storage/tauri';
  import { clearKey, hasKey, keyState, saveKey, type KeyOutcome, type KeyState } from '../keys';
  import { addressOf, providerOf } from '../providers';
  import { refreshAi } from '../service.svelte';
  import { errorText } from './messages';

  const choices = $derived(getChoices());
  const kind = $derived(providerOf(choices.aiProvider));
  const address = $derived(
    addressOf(kind, { ollamaUrl: choices.aiUrl, openAiUrl: choices.aiOpenAiUrl })
  );

  // The key is typed here and goes straight to the native side: it is not kept in any state of
  // the page past the click, and it is never read back.
  let typed = $state('');
  let held = $state<KeyState | null>(null);
  let message = $state<string | null>(null);
  let problem = $state<string | null>(null);

  async function look() {
    if (!hasKey(kind) || address === null) {
      held = null;
      return;
    }
    held = await keyState(tauriKeys, kind, address);
  }

  $effect(() => {
    // Another provider or another address: another key, and nothing typed for the first.
    void [kind, address];
    typed = '';
    message = problem = null;
    void look();
  });

  async function done(outcome: KeyOutcome, said: string) {
    if (outcome.ok) {
      message = said;
      problem = null;
    } else {
      message = null;
      problem = errorText(outcome.error, kind);
    }
    await look();
    // The server is asked again, now that it is told who is asking.
    void refreshAi();
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    if (!hasKey(kind) || address === null) return;
    const outcome = await saveKey(tauriKeys, kind, address, typed);
    if (outcome.ok) typed = '';
    await done(outcome, t('ai.key.done.saved'));
  }

  async function clear() {
    if (!hasKey(kind)) return;
    await done(await clearKey(tauriKeys, kind), t('ai.key.done.cleared'));
  }
</script>

{#if isTauri() && hasKey(kind) && address !== null}
  <SettingRow title={t('ai.key')} help={t(`ai.key.help.${kind}`)}>
    <form class="key" onsubmit={save}>
      <label>
        <span class="visually-hidden">{t('ai.key.input')}</span>
        <input
          type="password"
          autocomplete="off"
          spellcheck="false"
          bind:value={typed}
          aria-describedby="ai-key-status"
          disabled={held === 'unavailable'}
        />
      </label>
      <button type="submit" class="button" disabled={typed.trim() === '' || held === 'unavailable'}>
        {t('ai.key.save')}
      </button>
      {#if held === 'saved' || held === 'otherAddress'}
        <button type="button" class="button" onclick={clear}>{t('ai.key.clear')}</button>
      {/if}
    </form>
    <p id="ai-key-status" class="status" role="status">
      {#if held !== null}{t(`ai.key.state.${held}`)}{/if}
      {#if message !== null}{message}{/if}
    </p>
    {#if problem !== null}
      <p class="problem" role="alert">{problem}</p>
    {/if}
  </SettingRow>
{/if}

<style>
  .key {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }

  .key label {
    flex: 1 1 14rem;
    min-width: 0;
  }

  input {
    width: 100%;
    padding: 0.25rem 0.5rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
    color: var(--fg);
    font: inherit;
  }

  button:disabled,
  input:disabled {
    opacity: 0.5;
    cursor: default;
  }

  p {
    margin: 0.5rem 0 0;
    overflow-wrap: anywhere;
  }

  .problem {
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--accent);
    border-radius: var(--radius);
  }
</style>
