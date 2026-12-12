import { describe, expect, it } from 'vitest';
import { ANSWERS, answerBands, askOracle, LIKELIHOODS, type Likelihood } from './index';

const ROLLS = Array.from({ length: 100 }, (_, index) => index + 1);
const askEveryRoll = (likelihood: Likelihood) =>
  ROLLS.map((roll) => askOracle(likelihood, () => roll));
const chanceOf = (likelihood: Likelihood) => askOracle(likelihood, () => 1).chance;

describe('likelihoods', () => {
  it('rise from 5 % to 95 %, symmetrically around one chance in two', () => {
    const chances = LIKELIHOODS.map(chanceOf);
    expect(chances).toEqual([5, 15, 30, 50, 70, 85, 95]);
    expect(chances.map((chance) => 100 - chance)).toEqual([...chances].reverse());
    expect(chanceOf('even')).toBe(50);
  });
});

describe.each(LIKELIHOODS)('%s', (likelihood) => {
  const bands = answerBands(likelihood);
  const size = (index: number) => bands[index]!.to - bands[index]!.from + 1;

  it('gives the six answers, over every result of the die exactly once', () => {
    expect(bands.map(({ answer }) => answer)).toEqual(ANSWERS);
    for (const index of bands.keys()) {
      expect(Number.isInteger(size(index))).toBe(true);
      expect(size(index)).toBeGreaterThan(0);
    }
    const covered = bands.flatMap((_, index) =>
      Array.from({ length: size(index) }, (__, offset) => bands[index]!.from + offset)
    );
    expect(covered).toEqual(ROLLS);
  });

  it('says yes as often as announced, one time in five with "and", as often with "but"', () => {
    const chance = chanceOf(likelihood);
    expect(size(0) + size(1) + size(2)).toBe(chance);
    expect([size(0), size(2)]).toEqual([chance / 5, chance / 5]);
    expect([size(3), size(5)]).toEqual([(100 - chance) / 5, (100 - chance) / 5]);
  });

  it('answers each roll from its band', () => {
    for (const { answer, roll } of askEveryRoll(likelihood)) {
      const band = bands.find((candidate) => candidate.answer === answer)!;
      expect(roll).toBeGreaterThanOrEqual(band.from);
      expect(roll).toBeLessThanOrEqual(band.to);
    }
  });

  it('adds an event on doubles only, one time in ten', () => {
    const events = askEveryRoll(likelihood).filter(({ event }) => event);
    expect(events.map(({ roll }) => roll)).toEqual([11, 22, 33, 44, 55, 66, 77, 88, 99, 100]);
  });
});

describe('askOracle', () => {
  it('rolls a d100 and keeps what was asked', () => {
    const sides: number[] = [];
    const result = askOracle('likely', (faces) => {
      sides.push(faces);
      return 66;
    });
    expect(sides).toEqual([100]);
    expect(result).toEqual({
      likelihood: 'likely',
      chance: 70,
      roll: 66,
      answer: 'yesBut',
      event: true
    });
  });

  it('rolls its own die by default', () => {
    const { roll } = askOracle('even');
    expect(ROLLS).toContain(roll);
  });
});
