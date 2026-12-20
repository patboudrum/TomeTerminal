import type { MessageKey } from '$lib/i18n';

export type ModuleId =
  | 'dashboard'
  | 'play'
  | 'dice'
  | 'tables'
  | 'oracles'
  | 'campaigns'
  | 'sheets'
  | 'assistant'
  | 'trash'
  | 'settings';

export interface AppModule {
  readonly id: ModuleId;
  readonly path: `/${string}`;
  readonly label: MessageKey;
  /** Where the module sits in the icon rail; `status`: reached from the status bar instead. */
  readonly section: 'main' | 'footer' | 'status';
  /** Roadmap entry that brings the real screen; absent once the module has one. */
  readonly plannedIn?: { readonly kind: 'phase' | 'stage'; readonly number: string };
}

/** The dashboard is always open: its tab cannot be closed. */
export const HOME: ModuleId = 'dashboard';

export const MODULES: readonly AppModule[] = [
  {
    id: 'dashboard',
    path: '/',
    label: 'module.dashboard',
    section: 'main'
  },
  {
    id: 'play',
    path: '/play',
    label: 'module.play',
    section: 'main'
  },
  {
    id: 'dice',
    path: '/dice',
    label: 'module.dice',
    section: 'main'
  },
  {
    id: 'tables',
    path: '/tables',
    label: 'module.tables',
    section: 'main'
  },
  {
    id: 'oracles',
    path: '/oracles',
    label: 'module.oracles',
    section: 'main'
  },
  {
    id: 'campaigns',
    path: '/campaigns',
    label: 'module.campaigns',
    section: 'main'
  },
  {
    id: 'sheets',
    path: '/sheets',
    label: 'module.sheets',
    section: 'main'
  },
  {
    id: 'assistant',
    path: '/assistant',
    label: 'module.assistant',
    section: 'main'
  },
  {
    id: 'trash',
    path: '/trash',
    label: 'module.trash',
    section: 'status'
  },
  {
    id: 'settings',
    path: '/settings',
    label: 'module.settings',
    section: 'footer'
  }
];

export function getModule(id: ModuleId): AppModule {
  const found = MODULES.find((m) => m.id === id);
  if (!found) throw new Error(`Unknown module: ${id}`);
  return found;
}

export function moduleFromPath(pathname: string): AppModule | undefined {
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return MODULES.find((m) => m.path === normalized);
}
