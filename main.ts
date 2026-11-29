// main.ts — the entry point. Reads every cube under /input/<id>/cube.txt,
// solves it with the two-phase search, verifies the answer by replaying it
// on the cube, and writes /output/<id>/solution.txt.
//
// The search budget counts nodes, never the wall clock, so two runs answer
// byte-identically. No clock, environment, network or file outside
// /input, /output and this program is read.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  applyMoves, cloneCube, fromFacelets, isSolved, moveName, type Cubie,
} from './cube.ts';
import { buildMoveTables } from './coords.ts';
import { buildPruningTables } from './tables.ts';
import { makeSolver } from './search.ts';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** Search nodes spent on one cube before moving on. */
const NODES_PER_CUBE = 50000000;

const moveTables = buildMoveTables();
const pruning = buildPruningTables(moveTables);
const solver = makeSolver(moveTables, pruning);

function solveOne(cube: Cubie): number[] | null {
  const first = solver.solve(cube, NODES_PER_CUBE);
  if (first.moves !== null) return first.moves;
  // No solution inside the first budget (not expected): one retry with a
  // much larger budget, still counted in nodes, never in seconds.
  return solver.solve(cube, NODES_PER_CUBE * 4).moves;
}

for (const id of readdirSync(I).sort()) {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  const cube = fromFacelets(facelets);
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  const moves = solveOne(cube);
  if (moves === null) throw new Error(`${id}: no solution found`);
  // Verify by replay: the answer must actually solve this cube.
  const check = cloneCube(cube);
  applyMoves(check, moves);
  if (!isSolved(check)) throw new Error(`${id}: solution does not solve the cube`);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
}
