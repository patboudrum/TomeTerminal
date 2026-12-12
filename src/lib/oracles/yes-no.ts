/** Answers a closed question with one d100: low rolls say yes, high rolls say no. */
import { createDie, type RollDie } from '$lib/dice';
import { ANSWERS, TENSION_MAX, type AnswerBand, type Likelihood, type OracleResult } from './types';

/** Percent chance of a yes. Multiples of 5, so that every band is a whole number of results. */
const CHANCES: Readonly<Record<Likelihood, number>> = {
  almostImpossible: 5,
  veryUnlikely: 15,
  unlikely: 30,
  even: 50,
  likely: 70,
  veryLikely: 85,
  almostCertain: 95
};

export const oracleChance = (likelihood: Likelihood): number => CHANCES[likelihood];

/**
 * The six answers of a likelihood. A fifth of the yes results, and of the no ones, are strong
 * ("and"), and another fifth are mixed ("but"), next to the line between yes and no.
 */
export function answerBands(likelihood: Likelihood): readonly AnswerBand[] {
  const yes = CHANCES[likelihood];
  const no = 100 - yes;
  const sizes = [yes / 5, (yes * 3) / 5, yes / 5, no / 5, (no * 3) / 5, no / 5];
  let to = 0;
  return ANSWERS.map((answer, index) => {
    const from = to + 1;
    to += sizes[index]!;
    return { answer, from, to };
  });
}

/** 11, 22… 99, and 100, which percentile dice show as a double zero. */
function isDouble(roll: number): boolean {
  return roll % 11 === 0 || roll === 100;
}

/** The level a saved setting stands for; anything unexpected reads as "off" (0). */
export const tensionLevel = (value: unknown): number =>
  Number.isInteger(value) && (value as number) > 0 && (value as number) <= TENSION_MAX
    ? (value as number)
    : 0;

/**
 * Without tension, an event comes with a double. With it, a d20 decides instead: an event when it
 * shows the level or less, from 5 % to 25 %.
 */
export function askOracle(
  likelihood: Likelihood,
  rollDie: RollDie = createDie(),
  tension = 0
): OracleResult {
  const roll = rollDie(100);
  // The bands end at 100, so one of them holds the roll.
  const { answer } = answerBands(likelihood).find(({ to }) => roll <= to)!;
  const result = { likelihood, chance: CHANCES[likelihood], roll, answer };
  const level = tensionLevel(tension);
  if (!level) return { ...result, event: isDouble(roll) };
  const die = rollDie(20);
  return { ...result, event: die <= level, tension: { level, roll: die } };
}
