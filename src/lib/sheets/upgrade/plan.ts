/**
 * Moving a sheet to another version of its template (ADR-051): what its values become, and what
 * is left behind. Pure: the values are kept under the id of each variable, which stays the same
 * across versions, so a renamed variable keeps its value and only a removed one loses it.
 */
import type { TemplateVersion, Variable } from '../template/types';
import { cleanValue } from '../play/values';
import type { SheetValue, SheetValues } from '../play/types';

/** Why a value does not go along: its variable is gone, changed type, is now worked out, or was never one. */
export type DropReason = 'removed' | 'retyped' | 'calculated' | 'unknown';

export interface Dropped {
  /** The id the value was kept under. */
  readonly id: string;
  /** The variable as it was; none for a key that no version of the template has. */
  readonly variable?: Variable;
  readonly value: SheetValue;
  readonly reason: DropReason;
}

export interface Renamed {
  readonly before: Variable;
  readonly after: Variable;
}

export interface UpgradePlan {
  readonly from: number;
  readonly to: number;
  /** What the sheet holds on the new version. */
  readonly values: SheetValues;
  /** Ids whose value goes along, whatever the variable is now called. */
  readonly carried: readonly string[];
  /** Variables the new version has and the old one had not. */
  readonly added: readonly Variable[];
  /** Variables that kept their id and changed name or label; their values go along. */
  readonly renamed: readonly Renamed[];
  /** Variables the new version no longer has, with what they held (the value is lost). */
  readonly removed: readonly { readonly variable: Variable; readonly value?: SheetValue }[];
  /** Values that do not go along though their variable is still there, or has no variable. */
  readonly dropped: readonly Dropped[];
}

const entries = (values: SheetValues): [string, SheetValue][] => Object.entries(values);

/** What `values`, made on `from`, become on `to`. */
export function planUpgrade(
  values: SheetValues,
  from: TemplateVersion,
  to: TemplateVersion
): UpgradePlan {
  const before = new Map(from.variables.map((variable) => [variable.id, variable]));
  const after = new Map(to.variables.map((variable) => [variable.id, variable]));

  const kept: [string, SheetValue][] = [];
  const dropped: Dropped[] = [];
  const removed: { variable: Variable; value?: SheetValue }[] = [];

  for (const variable of from.variables) {
    if (after.has(variable.id)) continue;
    const held = Object.hasOwn(values, variable.id) ? values[variable.id] : undefined;
    removed.push(held === undefined ? { variable } : { variable, value: held });
  }

  for (const [id, value] of entries(values)) {
    const was = before.get(id);
    const now = after.get(id);
    if (!now) {
      // A removed variable is reported as removed, not twice.
      if (!was) dropped.push({ id, value, reason: 'unknown' });
    } else if (now.formula !== undefined) {
      dropped.push({ id, variable: was ?? now, value, reason: 'calculated' });
    } else if (cleanValue(now, value) === undefined) {
      dropped.push({ id, variable: was ?? now, value, reason: 'retyped' });
    } else {
      kept.push([id, value]);
    }
  }

  const renamed: Renamed[] = [];
  for (const variable of to.variables) {
    const was = before.get(variable.id);
    if (was && (was.name !== variable.name || was.label !== variable.label)) {
      renamed.push({ before: was, after: variable });
    }
  }

  return {
    from: from.number,
    to: to.number,
    // Not a spread: a key such as `__proto__` must stay data.
    values: Object.fromEntries(kept),
    carried: kept.map(([id]) => id),
    added: to.variables.filter((variable) => !before.has(variable.id)),
    renamed,
    removed,
    dropped
  };
}

/** Whether something is left behind: the player is told before it is. */
export const losesValues = (plan: UpgradePlan): boolean =>
  plan.dropped.length > 0 || plan.removed.some((item) => item.value !== undefined);

/** Whether the variables are the same on both versions, so that there is nothing to tell. */
export const isUnchanged = (plan: UpgradePlan): boolean =>
  plan.added.length === 0 &&
  plan.renamed.length === 0 &&
  plan.removed.length === 0 &&
  plan.dropped.length === 0;

/**
 * The values to go back with when the move is undone: what the sheet held before for everything
 * that was left behind, and what is typed now for everything that went along.
 */
export function undoValues(
  before: SheetValues,
  current: SheetValues,
  carried: readonly string[]
): SheetValues {
  const along = new Set(carried);
  const kept = entries(before).filter(([id]) => !along.has(id));
  const typed = entries(current).filter(([id]) => along.has(id));
  return Object.fromEntries([...kept, ...typed]);
}

/** A value as the report shows it: a text cut short, a number, a tick. */
export function shortValue(value: SheetValue, max = 40): string {
  if (typeof value === 'boolean') return '✓';
  if (typeof value === 'number') return String(value);
  const line = value.replace(/\s+/g, ' ').trim();
  return line.length > max ? `${line.slice(0, max - 1)}…` : line;
}
