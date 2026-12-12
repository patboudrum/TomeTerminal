/**
 * Stand-in until phase 1.2 picks an i18n library: every user-facing string lives here, keyed,
 * so that components never hard-code text. Only fr-CA (the reference locale) for now.
 */
const messages = {
  'module.dashboard': 'Tableau de bord',
  'module.play': 'Jeu',
  'module.dice': 'Dés',
  'module.tables': 'Tables aléatoires',
  'module.oracles': 'Oracles',
  'module.campaigns': 'Campagnes',
  'module.sheets': 'Feuilles de personnage',
  'module.settings': 'Réglages',
  'nav.modules': 'Modules',
  'nav.tabs': 'Onglets de travail',
  'tab.close': 'Fermer l’onglet {name}',
  'status.noCampaign': 'Aucune campagne ouverte',
  'placeholder.body': 'Ce module n’est pas encore disponible (prévu : {step}).',
  'step.phase': 'phase {number}',
  'step.stage': 'étape {number}',
  'error.notFound': 'Page introuvable',
  'error.back': 'Retour au tableau de bord'
} as const;

export type MessageKey = keyof typeof messages;

export function t(key: MessageKey, params: Record<string, string> = {}): string {
  return messages[key].replace(/\{(\w+)\}/g, (match, name: string) => params[name] ?? match);
}
