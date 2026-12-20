<script lang="ts" module>
  import type { ModuleId } from './modules';

  export type IconName = ModuleId | 'close' | 'search' | 'detach' | 'attach';

  // Hand-drawn for this project, on a 24×24 grid, stroke only.
  const PATHS: Record<IconName, string> = {
    dashboard: 'M4 4h7v7H4z M13 4h7v4h-7z M13 11h7v9h-7z M4 14h7v6H4z',
    play: 'M12 6c-2-2-5-2-8-1v13c3-1 6-1 8 1 2-2 5-2 8-1V5c-3-1-6-1-8 1z M12 6v13',
    dice: 'M4 4h16v16H4z M8.5 8.5h.01 M15.5 8.5h.01 M12 12h.01 M8.5 15.5h.01 M15.5 15.5h.01',
    tables: 'M4 5h16v14H4z M4 10h16 M4 14.5h16 M9.5 5v14',
    oracles:
      'M12 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14z M7 21h10 M9 17l-1 4 M15 17l1 4 M9 9a3 3 0 0 1 3-3',
    campaigns: 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z M9 4v14 M15 6v14',
    sheets: 'M6 3h9l4 4v14H6z M15 3v4h4 M9 11h7 M9 15h7',
    assistant: 'M4 5h16v11H11l-5 4v-4H4z M8 9h8 M8 12h5',
    settings: 'M4 7h9 M17 7h3 M15 5v4 M4 17h3 M11 17h9 M9 15v4',
    trash: 'M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13 M10 11v5 M14 11v5',
    close: 'M7 7l10 10 M17 7L7 17',
    search: 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14z M16 16l4 4',
    detach: 'M14 4h6v6 M20 4l-8 8 M18 14v6H4V6h6',
    attach: 'M12 6v6h6 M12 12l8-8 M18 14v6H4V6h4'
  };
</script>

<script lang="ts">
  let { name, size = 22 }: { name: IconName; size?: number } = $props();
</script>

<svg
  width="{size / 16}rem"
  height="{size / 16}rem"
  viewBox="0 0 24 24"
  fill="none"
  stroke="currentColor"
  stroke-width="1.6"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
>
  <path d={PATHS[name]} />
</svg>
