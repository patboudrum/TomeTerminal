/** Which pieces the player has ticked. The ticks outlive the data: a piece that goes and comes keeps its tick. */
import type { Piece } from './pieces';

/** Ticks the player changed; a piece not in it is as `Piece.on` says. */
export type Ticks = ReadonlyMap<string, boolean>;

export const NO_TICKS: Ticks = new Map();

export const isOn = (piece: Piece, ticks: Ticks): boolean => ticks.get(piece.id) ?? piece.on;

export function tick(ticks: Ticks, id: string, on: boolean): Ticks {
  return new Map(ticks).set(id, on);
}

export const chosen = (pieces: readonly Piece[], ticks: Ticks): Piece[] =>
  pieces.filter((piece) => isOn(piece, ticks));

export const tokensOf = (pieces: readonly Piece[]): number =>
  pieces.reduce((sum, piece) => sum + piece.tokens, 0);
