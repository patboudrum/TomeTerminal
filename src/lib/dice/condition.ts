import type { Condition } from './types';

export function matches({ compare, value }: Condition, face: number): boolean {
  switch (compare) {
    case '=':
      return face === value;
    case '>':
      return face > value;
    case '>=':
      return face >= value;
    case '<':
      return face < value;
    case '<=':
      return face <= value;
  }
}
