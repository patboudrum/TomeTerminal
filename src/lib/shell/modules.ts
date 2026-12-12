import type { MessageKey } from '$lib/i18n';

export type ModuleId =
  'dashboard' | 'play' | 'dice' | 'tables' | 'oracles' | 'campaigns' | 'sheets' | 'settings';

export interface AppModule {
  readonly id: ModuleId;
  readonly path: `/${string}`;
  readonly label: MessageKey;
  /** Where the module sits in the icon rail. */
  readonly section: 'main' | 'footer';
  /** Roadmap entry that brings the real screen, shown on the placeholder page. */
  readonly plannedIn: { readonly kind: 'phase' | 'stage'; readonly number: string };
}

/** The dashboard is always open: its tab cannot be closed. */
export const HOME: ModuleId = 'dashboard';

export const MODULES: readonly AppModule[] = [
  {
    id: 'dashboard',
    path: '/',
    label: 'module.dashboard',
    section: 'main',
    plannedIn: { kind: 'phase', number: '5.6' }
  },
  {
    id: 'play',
    path: '/play',
    label: 'module.play',
    section: 'main',
    plannedIn: { kind: 'stage', number: '6' }
  },
  {
    id: 'dice',
    path: '/dice',
    label: 'module.dice',
    section: 'main',
    plannedIn: { kind: 'stage', number: '2' }
  },
  {
    id: 'tables',
    path: '/tables',
    label: 'module.tables',
    section: 'main',
    plannedIn: { kind: 'stage', number: '3' }
  },
  {
    id: 'oracles',
    path: '/oracles',
    label: 'module.oracles',
    section: 'main',
    plannedIn: { kind: 'stage', number: '4' }
  },
  {
    id: 'campaigns',
    path: '/campaigns',
    label: 'module.campaigns',
    section: 'main',
    plannedIn: { kind: 'stage', number: '5' }
  },
  {
    id: 'sheets',
    path: '/sheets',
    label: 'module.sheets',
    section: 'main',
    plannedIn: { kind: 'stage', number: '7' }
  },
  {
    id: 'settings',
    path: '/settings',
    label: 'module.settings',
    section: 'footer',
    plannedIn: { kind: 'phase', number: '1.5' }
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
