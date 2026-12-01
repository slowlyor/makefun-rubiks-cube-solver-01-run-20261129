// tables.ts — pruning tables for the two-phase search, built by breadth-first
// search from the solved state. Each table entry is a lower bound on the
// moves still needed: the distance of one coordinate (or a pair of them)
// from solved, so the search never explores a branch that cannot finish in
// the moves left.
//
//   sliceTwist  (twist, slice) -> distance, 2187 x 495
//   sliceFlip   (flip, slice)  -> distance, 2048 x 495
//   flipTwist   (flip, twist)  -> distance, 2048 x 2187
//   sliceUrf    (urfToDlf, slicePerm, parity) -> distance, 20160 x 24 x 2
//   sliceUrd    (urToDf, slicePerm, parity)   -> distance, 20160 x 24 x 2
// where slicePerm is the order of the four slice edges once phase 1 has put
// them in the slice (the frToBr coordinate's low part), and parity is the
// corner permutation parity. Phase 2's tables only ever see phase-2 moves
// (U, U2, U', R2, F2, D, D2, D', L2, B2), which keep the slice edges in the
// slice and the tracked edges out of it.
//
// The flipTwist table is the extra phase-1 bound over the classic pair:
// the (flip, twist) pair's own distance is independent of the slice, so
// max(sliceFlip, sliceTwist, flipTwist) prunes branches the two slice
// tables alone would still walk.

import {
  N_FLIP, N_FRTOBR, N_SLICE, N_TWIST, N_UBTODF, N_URFTODLF, N_URTODF, N_URTOUL,
  type MoveTables,
} from './coords.ts';

/** Phase 2's moves: U, U2, U', R2, F2, D, D2, D', L2, B2. */
export const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const ALL_MOVES = Array.from({ length: 18 }, (_, m) => m);

/** The moves allowed after a move of face `last` (6 = start): never the same
 *  face twice running, and opposite faces only in the order U D, R L, F B,
 *  so no sequence is tried twice with its opposite pair swapped. */
export function nextMoves(moves: number[], last: number): number[] {
  if (last === 6) return moves;
  return moves.filter((m) => {
    const f = (m / 3) | 0;
    return f !== last && f !== last - 3;
  });
}
export const NEXT1 = Array.from({ length: 7 }, (_, last) => nextMoves(ALL_MOVES, last));
export const NEXT2 = Array.from({ length: 7 }, (_, last) => nextMoves(MOVES2, last));

/** Breadth-first distances from 0 over `moves`, following `step`. */
function bfs(size: number, moves: number[], step: (i: number, m: number) => number): Uint8Array {
  const table = new Uint8Array(size).fill(255);
  table[0] = 0;
  const queue = new Int32Array(size);
  let head = 0;
  let tail = 0;
  queue[tail++] = 0;
  while (head < tail) {
    const i = queue[head++];
    const d = table[i] + 1;
    for (let m = 0; m < moves.length; m++) {
      const j = step(i, moves[m]);
      if (j >= 0 && j < size && table[j] === 255) {
        table[j] = d;
        queue[tail++] = j;
      }
    }
  }
  return table;
}

export interface PruningTables {
  sliceTwist: Uint8Array;
  sliceFlip: Uint8Array;
  flipTwist: Uint8Array;
  sliceUrf: Uint8Array;
  sliceUrd: Uint8Array;
}

export function buildPruningTables(t: MoveTables): PruningTables {
  const sliceTwist = bfs(N_TWIST * N_SLICE, ALL_MOVES, (i, m) => {
    const slice = i % N_SLICE;
    const twist = (i / N_SLICE) | 0;
    return t.twist[twist * 18 + m] * N_SLICE + t.slice[slice * 18 + m];
  });
  const sliceFlip = bfs(N_FLIP * N_SLICE, ALL_MOVES, (i, m) => {
    const slice = i % N_SLICE;
    const flip = (i / N_SLICE) | 0;
    return t.flip[flip * 18 + m] * N_SLICE + t.slice[slice * 18 + m];
  });
  // The (flip, twist) pair distance: index flip * N_TWIST + twist.
  const flipTwist = bfs(N_FLIP * N_TWIST, ALL_MOVES, (i, m) => {
    const twist = i % N_TWIST;
    const flip = (i / N_TWIST) | 0;
    return t.flip[flip * 18 + m] * N_TWIST + t.twist[twist * 18 + m];
  });
  // A quarter turn flips the corner parity; a half turn does not.
  const parityAfter = (parity: number, m: number): number => parity ^ (m % 3 === 1 ? 0 : 1);
  const sliceUrf = bfs(N_URFTODLF * 24 * 2, MOVES2, (i, m) => {
    const parity = i % 2;
    const slice = ((i / 2) | 0) % 24;
    const c = (i / 48) | 0;
    const next = t.urfToDlf[c * 18 + m] * 24 + t.frToBr[slice * 18 + m];
    return next * 2 + parityAfter(parity, m);
  });
  const sliceUrd = bfs(N_URTODF * 24 * 2, MOVES2, (i, m) => {
    const parity = i % 2;
    const slice = ((i / 2) | 0) % 24;
    const c = (i / 48) | 0;
    const next = t.urToDf[c * 18 + m] * 24 + t.frToBr[slice * 18 + m];
    return next * 2 + parityAfter(parity, m);
  });
  return { sliceTwist, sliceFlip, flipTwist, sliceUrf, sliceUrd };
}
