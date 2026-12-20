import { describe, expect, it } from 'vitest';
import { estimateCost, tokenCount, usageOf } from './usage';

describe('estimateCost', () => {
  const pricing = { promptPerToken: 0.000003, completionPerToken: 0.000015 };

  it('multiplies the tokens by the prices', () => {
    expect(estimateCost({ promptTokens: 1000, completionTokens: 100 }, pricing)).toBeCloseTo(
      0.0045
    );
    expect(estimateCost({ promptTokens: 1000 }, pricing)).toBeCloseTo(0.003);
    expect(estimateCost({ completionTokens: 100 }, pricing)).toBeCloseTo(0.0015);
  });

  it('says nothing without a price or without a count', () => {
    expect(estimateCost({ promptTokens: 5 }, undefined)).toBeUndefined();
    expect(estimateCost(undefined, pricing)).toBeUndefined();
    expect(estimateCost({}, pricing)).toBeUndefined();
  });

  it('costs nothing at no price', () => {
    expect(estimateCost({ promptTokens: 5 }, { promptPerToken: 0, completionPerToken: 0 })).toBe(0);
  });
});

describe('tokenCount and usageOf', () => {
  it('accepts counts and nothing else', () => {
    expect(tokenCount(12)).toBe(12);
    expect(tokenCount(0)).toBe(0);
    for (const bad of [-1, 1.5, Number.NaN, Infinity, '3', null, undefined, 2 ** 60]) {
      expect(tokenCount(bad)).toBeUndefined();
    }
  });

  it('keeps what is there', () => {
    expect(usageOf(3, 4)).toEqual({ promptTokens: 3, completionTokens: 4 });
    expect(usageOf(3, 'x')).toEqual({ promptTokens: 3 });
    expect(usageOf(undefined, 4)).toEqual({ completionTokens: 4 });
    expect(usageOf('x', null)).toBeUndefined();
  });
});
