import type { Condition, DiceExpression, DiceTerm, Term } from './types';

const condition = ({ compare, value }: Condition) => `${compare === '=' ? '' : compare}${value}`;

function formatDiceTerm(term: DiceTerm): string {
  const { count, sides, reroll, success, explode, selection } = term;
  let text = `${count}d${sides}`;
  if (reroll) text += `${reroll.once ? 'ro' : 'r'}${condition(reroll.condition)}`;
  // Before the explosion: after a bare `!`, a comparison would be read as its condition.
  if (success) text += `${success.compare}${success.value}`;
  if (explode) {
    const onMaximum = explode.compare === '=' && explode.value === sides;
    text += onMaximum ? '!' : `!${condition(explode)}`;
  }
  if (selection) {
    const { mode, end, count: kept } = selection;
    text += `${mode === 'keep' ? 'k' : 'd'}${end === 'highest' ? 'h' : 'l'}${kept}`;
  }
  return text;
}

function formatTerm(term: Term): string {
  switch (term.kind) {
    case 'dice':
      return formatDiceTerm(term);
    case 'd66':
      return 'd66';
    case 'constant':
      return String(term.value);
  }
}

/** Canonical notation: parsing it gives the same expression back. */
export function formatDice({ terms }: DiceExpression): string {
  return terms
    .map((term, index) => {
      const operator = term.sign < 0 ? '-' : index === 0 ? '' : '+';
      return operator + formatTerm(term);
    })
    .join('');
}
