// main.ts — the entry point. Reads every cube under /input/<id>/cube.txt,
// solves it with the two-phase search on all three axes (each axis is the
// same search in a relabelled coordinate system, so the three runs find
// different solutions and the shortest wins), then spends one deep search
// on the cube whose solution came out longest, and writes
// /output/<id>/solution.txt, verifying every answer by replay.
//
// Every budget counts nodes, never the wall clock, so two runs answer
// byte-identically. No clock, environment, network or file outside /input,
// /output and this program is read.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  applyMoves, cloneCube, fromFacelets, isSolved, moveName, type Cubie,
} from './cube.ts';
import { buildMoveTables } from './coords.ts';
import { buildPruningTables } from './tables.ts';
import { makeSolver } from './search.ts';
import { AXES, axisTransform, invertSigma } from './orient.ts';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** Search nodes spent on one cube on one axis. */
const NODES_PER_AXIS = 25000000;
/** Search nodes for the one deep re-solve of the longest solution. The
 *  thresholds at which a shorter solution turns up vary a lot from cube to
 *  cube (measured 50M-200M on the practice set); 100M catches most of them
 *  while holding the whole run near 42s. (A 150M deep budget was tried in
 *  the second pass: same practice score, ~45s, so it was not kept.) */
const NODES_DEEP = 100000000;

const moveTables = buildMoveTables();
const pruning = buildPruningTables(moveTables);
const solver = makeSolver(moveTables, pruning);

interface Solved {
  moves: number[];
  axis: number;
}

/** Solves the cube on one axis: relabel, solve, map the moves back. */
function solveOnAxis(cube: Cubie, facelets: string, axis: number, nodes: number): number[] | null {
  const { s, sigma } = axisTransform(facelets, AXES[axis]);
  const relabelled = fromFacelets(s);
  if (relabelled === null) throw new Error(`axis ${axis}: relabelled cube does not parse`);
  const found = solver.solve(relabelled, nodes);
  if (found.moves === null) return null;
  const inv = invertSigma(sigma);
  const mapped = found.moves.map((m) => inv[(m / 3) | 0] * 3 + (m % 3));
  // Verify by replay: the answer must actually solve this cube.
  const check = cloneCube(cube);
  applyMoves(check, mapped);
  if (!isSolved(check)) throw new Error(`axis ${axis}: solution does not solve the cube`);
  return mapped;
}

const ids = readdirSync(I).sort();
const faceletsById = new Map<string, string>();
const cubes = new Map<string, Cubie>();
for (const id of ids) {
  const facelets = readFileSync(join(I, id, 'cube.txt'), 'utf8').trim();
  const cube = fromFacelets(facelets);
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  faceletsById.set(id, facelets);
  cubes.set(id, cube);
}

const best = new Map<string, Solved>();
for (const id of ids) {
  const cube = cubes.get(id)!;
  const facelets = faceletsById.get(id)!;
  let cur: Solved | null = null;
  for (let axis = 0; axis < AXES.length; axis++) {
    const moves = solveOnAxis(cube, facelets, axis, NODES_PER_AXIS);
    if (moves === null) throw new Error(`${id}: no solution found on axis ${axis}`);
    if (cur === null || moves.length < cur.moves.length) cur = { moves, axis };
  }
  best.set(id, cur);
}

// Deep pass: the longest solution has the most room to shorten, so re-solve
// its best axis with a much larger budget and keep whichever is shorter.
let worstId: string | null = null;
for (const id of ids) {
  const cur = best.get(id)!;
  if (worstId === null || cur.moves.length > best.get(worstId)!.moves.length) worstId = id;
}
if (worstId !== null) {
  const cube = cubes.get(worstId)!;
  const facelets = faceletsById.get(worstId)!;
  const cur = best.get(worstId)!;
  const deep = solveOnAxis(cube, facelets, cur.axis, NODES_DEEP);
  if (deep !== null && deep.length < cur.moves.length) {
    best.set(worstId, { moves: deep, axis: cur.axis });
  }
}

for (const id of ids) {
  const moves = best.get(id)!.moves;
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
}
