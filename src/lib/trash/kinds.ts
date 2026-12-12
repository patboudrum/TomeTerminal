import type { MessageKey } from '$lib/i18n';
import type { TrashKinds } from './trash';

/** Items that can be deleted and restored; each module adds its own. */
export const KINDS: TrashKinds = {
  // Test item of development builds: it lives nowhere but in the trash.
  sample: { remove: () => [], restore: () => [] }
};

export const KIND_LABELS: Readonly<Record<string, MessageKey>> = {
  sample: 'trash.kind.sample'
};
