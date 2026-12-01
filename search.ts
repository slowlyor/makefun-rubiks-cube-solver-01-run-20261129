// search.ts — Herbert Kociemba's two-phase search, budgeted by work.
//
// Phase 1 searches by iterative deepening for a sequence that reaches the
// subgroup H (corners oriented, edges oriented, slice edges in the slice).
// Phase 2 finishes inside H with U/D quarter turns and half turns of the
// other faces. Both phases are depth-first searches pruned by the tables in
// tables.ts, so the distance estimates never overestimate and no solution
// within the length cap is missed while the node budget lasts.
//
// The search keeps the shortest solution it finds: it starts with a cap of
// 22 moves and tightens the cap every time a shorter solution turns up,
// until the node budget is spent. The budget counts search nodes, never the
// wall clock, so two runs of the same program answer byte-identically.
//
// Phase 1 is pruned by three pair distances at once — (flip, slice),
// (twist, slice) and (flip, twist) — the third being independent of the
// slice, so branches the slice tables alone would still walk get cut.
// The hot loops hoist each coordinate's table base (coord * 18) once per
// node instead of recomputing it for every candidate move, and the distance
// bounds are inlined comparisons rather than Math.max calls.

import {
  N_SLICE, N_TWIST, cornerParity, frToBrOf, twistOf, flipOf, urToUlOf,
  ubToDfOf, urfToDlfOf, type MoveTables,
} from './coords.ts';
import { MOVES2, NEXT1, NEXT2, type PruningTables } from './tables.ts';

const IN_MOVES2 = new Uint8Array(18);
for (const m of MOVES2) IN_MOVES2[m] = 1;

export interface Solver {
  solve(cube: import('./cube.ts').Cubie, nodeBudget: number): { moves: number[] | null; nodes: number };
}

export function makeSolver(tables: MoveTables, pruning: PruningTables): Solver {
  const T = tables;
  const P = pruning;

  // Phase-1 lower bound: the largest of the three pair distances.
  const dist1 = (flip: number, twist: number, slice: number): number => {
    let d = P.sliceFlip[flip * N_SLICE + slice];
    const d2 = P.sliceTwist[twist * N_SLICE + slice];
    if (d2 > d) d = d2;
    const d3 = P.flipTwist[flip * N_TWIST + twist];
    if (d3 > d) d = d3;
    return d;
  };

  // Phase-2 lower bound: the larger of the two corner/edge pair distances.
  const dist2 = (urToDf: number, urfToDlf: number, slicePerm: number, parity: number): number => {
    const a = P.sliceUrd[(urToDf * 24 + slicePerm) * 2 + parity];
    const b = P.sliceUrf[(urfToDlf * 24 + slicePerm) * 2 + parity];
    return a > b ? a : b;
  };

  function solve(cube: import('./cube.ts').Cubie, nodeBudget: number): { moves: number[] | null; nodes: number } {
    const flip0 = flipOf(cube);
    const twist0 = twistOf(cube);
    const frToBr0 = frToBrOf(cube);
    const slice0 = (frToBr0 / 24) | 0;
    const parity0 = cornerParity(cube);
    const urfToDlf0 = urfToDlfOf(cube);
    const urToUl0 = urToUlOf(cube);
    const ubToDf0 = ubToDfOf(cube);

    const path = new Int8Array(40);
    let best: number[] | null = null;
    let bestLen = 23; // accept at most 22 moves at first, then only shorter
    let spent = 0;
    let stop = false;

    function phase2(
      depth: number, togo: number,
      urToDf: number, urfToDlf: number, frToBr: number, parity: number, last: number,
    ): boolean {
      if (++spent > nodeBudget) {
        stop = true;
        return false;
      }
      if (togo === 0) return dist2(urToDf, urfToDlf, frToBr, parity) === 0;
      if (dist2(urToDf, urfToDlf, frToBr, parity) > togo) return false;
      const next = NEXT2[last];
      const urToDfBase = urToDf * 18;
      const urfToDlfBase = urfToDlf * 18;
      const frToBrBase = frToBr * 18;
      for (let k = 0; k < next.length; k++) {
        const m = next[k];
        path[depth] = m;
        if (
          phase2(
            depth + 1, togo - 1,
            T.urToDf[urToDfBase + m], T.urfToDlf[urfToDlfBase + m],
            T.frToBr[frToBrBase + m], parity ^ (m % 3 === 1 ? 0 : 1), (m / 3) | 0,
          )
        ) {
          return true;
        }
        if (stop) return false;
      }
      return false;
    }

    function startPhase2(d1: number): void {
      let urfToDlf = urfToDlf0;
      let frToBr = frToBr0;
      let parity = parity0;
      let urToUl = urToUl0;
      let ubToDf = ubToDf0;
      for (let i = 0; i < d1; i++) {
        const m = path[i];
        urfToDlf = T.urfToDlf[urfToDlf * 18 + m];
        frToBr = T.frToBr[frToBr * 18 + m];
        parity ^= (m % 3 === 1 ? 0 : 1);
        urToUl = T.urToUl[urToUl * 18 + m];
        ubToDf = T.ubToDf[ubToDf * 18 + m];
      }
      const urToDf = T.merge[urToUl * 336 + ubToDf];
      if (urToDf < 0) return; // the two halves disagree: not a real cube state
      const last = d1 === 0 ? 6 : (path[d1 - 1] / 3) | 0;
      const d2min = dist2(urToDf, urfToDlf, frToBr, parity);
      for (let d2 = d2min; d1 + d2 < bestLen; d2++) {
        if (phase2(d1, d2, urToDf, urfToDlf, frToBr, parity, last)) {
          best = Array.from(path.subarray(0, d1 + d2));
          bestLen = d1 + d2;
          return;
        }
        if (stop) return;
      }
    }

    function phase1(
      depth: number, togo: number,
      flip: number, twist: number, slice: number, last: number,
    ): void {
      if (++spent > nodeBudget) {
        stop = true;
        return;
      }
      if (togo === 0) {
        // In the subgroup, and not ending on a phase-2 move: that sequence
        // is found again with a shorter phase 1, so skip it here.
        if (dist1(flip, twist, slice) === 0 && (depth === 0 || !IN_MOVES2[path[depth - 1]])) {
          startPhase2(depth);
        }
        return;
      }
      if (dist1(flip, twist, slice) > togo) return;
      const next = NEXT1[last];
      const flipBase = flip * 18;
      const twistBase = twist * 18;
      const sliceBase = slice * 18;
      for (let k = 0; k < next.length; k++) {
        const m = next[k];
        path[depth] = m;
        phase1(
          depth + 1, togo - 1,
          T.flip[flipBase + m], T.twist[twistBase + m],
          T.slice[sliceBase + m], (m / 3) | 0,
        );
        if (stop) return;
      }
    }

    for (let d1 = 0; d1 < bestLen && !stop; d1++) {
      phase1(0, d1, flip0, twist0, slice0, 6);
    }
    return { moves: best, nodes: spent };
  }

  return { solve };
}
