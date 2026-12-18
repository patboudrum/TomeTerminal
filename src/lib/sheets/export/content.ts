/** What a sheet writes on the pages of its template: the zones that hold something, and what. */
import { compile, computeValues } from '../formula/compile';
import type { SheetValues } from '../play/types';
import { valueOf } from '../play/values';
import type { TemplateVersion, Zone } from '../template/types';

export type Mark =
  | { readonly kind: 'text'; readonly zone: Zone; readonly text: string }
  | { readonly kind: 'tick'; readonly zone: Zone };

/**
 * The marks of a sheet, in the order of the zones. A zone with no variable, no value, a box left
 * unticked, and a roll button write nothing. A calculated variable writes what its formula gives.
 */
export function marksOf(version: TemplateVersion, values: SheetValues): Mark[] {
  const byId = new Map(version.variables.map((variable) => [variable.id, variable]));
  const checked = compile(version.variables);
  const calculated = checked.ok ? computeValues(checked.compiled, values) : new Map();
  const marks: Mark[] = [];
  for (const zone of version.zones) {
    const variable = zone.variable === null ? undefined : byId.get(zone.variable);
    if (!variable) continue;
    const value =
      variable.formula === undefined ? valueOf(values, variable) : calculated.get(variable.id);
    if (value === undefined || value === false) continue;
    if (typeof value === 'boolean') marks.push({ kind: 'tick', zone });
    else marks.push({ kind: 'text', zone, text: String(value) });
  }
  return marks;
}
