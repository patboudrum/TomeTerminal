<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { resolve } from '$app/paths';
  import { getCurrentCampaign } from '$lib/campaigns/service.svelte';
  import { getHistory } from '$lib/dice/history/service.svelte';
  import { formatDate, formatNumber, t } from '$lib/i18n';
  import { getJournalRevision, readEntries, readEntry } from '$lib/journal/service.svelte';
  import type { JournalEntry } from '$lib/journal/types';
  import { getOracleHistory } from '$lib/oracles/history/service.svelte';
  import { ACTIONS, labelKey } from '../../actions/actions';
  import { getChoices } from '$lib/settings/preferences.svelte';
  import { chosenModel } from '../../check';
  import { pickEntries } from '../../context/journal';
  import { buildPieces } from '../../context/pieces';
  import { buildMessages, systemText } from '../../context/prompt';
  import { chosen } from '../../context/selection';
  import { providerOf } from '../../providers';
  import { currentProvider, getReport } from '../../service.svelte';
  import { errorText, providerName } from '../../ui/messages';
  import { history } from '../conversation';
  import {
    ask,
    clearTalk,
    getDraft,
    getStaged,
    getTalk,
    getTicks,
    retract,
    setDraft,
    setTick,
    stageAction,
    stopTalk,
    takeFocus,
    talkAbout
  } from '../service.svelte';
  import ContextPanel from './ContextPanel.svelte';
  import Transcript from './Transcript.svelte';

  const report = $derived(getReport());
  const enabled = $derived(getChoices().aiEnabled === true);
  const kind = $derived(providerOf(getChoices().aiProvider));
  const models = $derived(report.status === 'online' ? report.inspected.models : []);
  const choice = $derived(chosenModel(models, getChoices().aiModel));
  const model = $derived(choice.kind === 'chosen' ? choice.model : undefined);
  const provider = $derived(report.status === 'online' ? currentProvider() : null);

  const campaign = $derived(getCurrentCampaign());
  const talk = $derived(getTalk());

  // A new campaign is a new story.
  $effect(() => {
    const id = campaign?.id;
    untrack(() => talkAbout(id));
  });

  // The latest entries of the journal, and those of the scene being played, whole.
  let entries = $state.raw<readonly JournalEntry[]>([]);
  $effect(() => {
    const id = campaign?.id;
    const sceneId = campaign?.currentSceneId ?? '';
    void getJournalRevision();
    let current = true;
    void (async () => {
      let read: JournalEntry[] = [];
      try {
        if (id) {
          const picked = pickEntries(await readEntries(id), sceneId);
          const whole = await Promise.all(
            picked.map(({ id: entry }) => readEntry({ campaignId: id, id: entry }))
          );
          read = whole.filter((entry) => entry !== undefined);
        }
      } catch (error) {
        console.error(error);
      }
      if (current) entries = read;
    })();
    return () => {
      current = false;
    };
  });

  const pieces = $derived(
    buildPieces(
      {
        campaign,
        rolls: getHistory()?.rolls ?? [],
        oracles: getOracleHistory()?.entries ?? [],
        journal: entries
      },
      { t, number: (value) => formatNumber(value), date: (iso) => formatDate(new Date(iso)) }
    )
  );
  const ticks = $derived(getTicks());
  const system = $derived(systemText(chosen(pieces, ticks), t('ai.chat.rules')));
  const draft = $derived(getDraft());
  // What a click on "Send" would send, now.
  const messages = $derived(buildMessages(system, history(talk.turns), draft));
  const target = $derived(
    provider ? `${providerName(kind)} — ${new URL(provider.baseUrl).host}` : providerName(kind)
  );
  const canSend = $derived(
    provider !== null && model !== undefined && !talk.running && draft.trim() !== ''
  );

  function send() {
    if (!provider || !model || !canSend) return;
    void ask(provider, model.id, system);
  }

  function onkeydown(event: KeyboardEvent) {
    // Enter sends; Shift+Enter writes a new line. Not while a composition is under way.
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
    event.preventDefault();
    send();
  }

  // An action put its question in the box: the player is taken there, after it.
  let box = $state<HTMLTextAreaElement>();
  $effect(() => {
    void getStaged();
    if (!box || !takeFocus()) return;
    box.focus();
    box.setSelectionRange(box.value.length, box.value.length);
  });

  const lastOracle = $derived(getOracleHistory()?.entries[0]);

  // Follows the words as they come, unless the player has scrolled up to read.
  let log = $state<HTMLDivElement>();
  let following = true;
  const onscroll = () => {
    if (log) following = log.scrollHeight - log.scrollTop - log.clientHeight < 48;
  };
  $effect(() => {
    void talk;
    if (!following || !log) return;
    void tick().then(() => log && (log.scrollTop = log.scrollHeight));
  });
</script>

<div class="page">
  <h1 class="ornate">{t('module.assistant')}</h1>

  {#if !enabled}
    <p class="state">{t('ai.chat.off')}</p>
    <a class="button" href={resolve('/settings')}>{t('ai.chat.settings')}</a>
  {:else if report.status === 'checking' || report.status === 'off'}
    <p class="state" role="status">{t('ai.status.checking')}</p>
  {:else if report.status === 'error'}
    <p class="state" role="alert">{errorText(report.error, kind)}</p>
    <a class="button" href={resolve('/settings')}>{t('ai.chat.settings')}</a>
  {:else if !model}
    <p class="state">{t('ai.chat.noModel')}</p>
    <a class="button" href={resolve('/settings')}>{t('ai.chat.settings')}</a>
  {:else}
    <p class="who">{t('ai.chat.using', { model: model.name ?? model.id })}</p>
    {#if !campaign}
      <p class="free">{t('ai.chat.free')}</p>
    {/if}

    <div class="log" bind:this={log} {onscroll} role="log" aria-label={t('ai.chat.log')}>
      <Transcript turns={talk.turns} {kind} {model} />
    </div>

    <p class="status" role="status">
      {#if talk.running}
        <span aria-hidden="true">◌</span> {t('ai.try.running')}
      {:else if talk.turns.at(-1)?.end === 'done'}
        {t('ai.try.done')}
      {/if}
    </p>

    <form
      onsubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      <div class="actions-bar" role="group" aria-label={t('ai.action.title')}>
        <span class="muted">{t('ai.action.title')}</span>
        {#each ACTIONS as action (action.id)}
          <button
            type="button"
            class="button"
            disabled={talk.running || (action.needsOracle && !lastOracle)}
            title={action.needsOracle && !lastOracle ? t('ai.action.interpret.none') : undefined}
            onclick={() => stageAction(action.id, action.needsOracle ? lastOracle : undefined)}
          >
            {t(labelKey(action.id))}
          </button>
        {/each}
      </div>
      <p class="muted">{t('ai.action.help')}</p>
      <label for="ask">{t('ai.chat.write')}</label>
      <textarea
        id="ask"
        bind:this={box}
        rows="3"
        value={draft}
        oninput={(event) => setDraft(event.currentTarget.value)}
        {onkeydown}
        placeholder={t('ai.chat.write.placeholder')}></textarea>
      <div class="actions">
        <button type="submit" class="button" disabled={!canSend}>{t('ai.chat.send')}</button>
        {#if talk.running}
          <button type="button" class="button" onclick={stopTalk}>{t('ai.chat.stop')}</button>
        {:else if talk.turns.length > 0}
          <button type="button" class="button" onclick={retract}>{t('ai.chat.again')}</button>
          <button type="button" class="button" onclick={clearTalk}>{t('ai.chat.clear')}</button>
        {/if}
      </div>
    </form>

    <ContextPanel
      {pieces}
      {ticks}
      contextWindow={model.contextLength}
      {messages}
      {target}
      ontick={setTick}
    />
  {/if}
</div>

<style>
  .page {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    max-width: 52rem;
    margin: 0 auto;
    padding: 1.5rem min(2rem, 4vw) 3rem;
  }

  h1 {
    margin: 0;
    color: var(--accent);
    font-family: var(--font-head);
    font-size: min(2em, 7vw);
    text-align: center;
    overflow-wrap: anywhere;
  }

  p {
    margin: 0;
  }

  .who,
  .free {
    color: var(--muted);
    overflow-wrap: anywhere;
  }

  .state {
    text-align: center;
  }

  .button {
    align-self: center;
  }

  .log {
    min-height: 8rem;
    max-height: 55vh;
    overflow-y: auto;
  }

  .status {
    min-height: 1.5rem;
    color: var(--muted);
  }

  form {
    display: flex;
    flex-direction: column;
    gap: 0.375rem;
  }

  textarea {
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
    color: inherit;
    font: inherit;
    resize: vertical;
  }

  .actions-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.375rem 0.5rem;
  }

  .muted {
    color: var(--muted);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  button:disabled {
    opacity: 0.5;
    cursor: default;
  }
</style>
