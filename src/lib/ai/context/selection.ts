/**
 * Which pieces the player has ticked. The ticks outlive the data: a piece that goes and comes keeps
 * its tick. An action ticks by kind, since the pieces of the journal are not all known yet when it
 * starts; a tick the player makes by hand on one piece wins over it.
 */
import { PIECE_KINDS, type Piece, type PieceKind } from './pieces';

export interface Ticks {
  /** What the player ticked or unticked by hand. */
  readonly ids: ReadonlyMap<string, boolean>;
  /** What an action asked for, for every kind. */
  readonly kinds: ReadonlyMap<PieceKind, boolean>;
}

/** A piece not in the maps is as `Piece.on` says. */
export const NO_TICKS: Ticks = { ids: new Map(), kinds: new Map() };

export const isOn = (piece: Piece, { ids, kinds }: Ticks): boolean =>
  ids.get(piece.id) ?? kinds.get(piece.kind) ?? piece.on;

export const tick = (ticks: Ticks, id: string, on: boolean): Ticks => ({
  ...ticks,
  ids: new Map(ticks.ids).set(id, on)
});

/** Only these kinds ticked, whatever was ticked before. */
export const ticksOfKinds = (on: readonly PieceKind[]): Ticks => ({
  ids: new Map(),
  kinds: new Map(PIECE_KINDS.map((kind) => [kind, on.includes(kind)]))
});

export const chosen = (pieces: readonly Piece[], ticks: Ticks): Piece[] =>
  pieces.filter((piece) => isOn(piece, ticks));

export const tokensOf = (pieces: readonly Piece[]): number =>
  pieces.reduce((sum, piece) => sum + piece.tokens, 0);
