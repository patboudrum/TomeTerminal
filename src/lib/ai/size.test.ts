import { describe, expect, it } from 'vitest';
import { readableSize } from './size';

describe('readableSize', () => {
  it('counts in gigabytes from one billion bytes', () => {
    expect(readableSize(15_177_384_862)).toEqual({ value: 15.177384862, unit: 'gigabyte' });
    expect(readableSize(1e9)).toEqual({ value: 1, unit: 'gigabyte' });
  });

  it('counts in megabytes below', () => {
    expect(readableSize(274_302_450)).toEqual({ value: 274.30245, unit: 'megabyte' });
    expect(readableSize(0)).toEqual({ value: 0, unit: 'megabyte' });
  });
});
