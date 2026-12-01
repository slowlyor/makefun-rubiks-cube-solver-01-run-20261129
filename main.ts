// main.ts — the entry point. Reads every cube under /input/<id>/cube.txt,
// solves it with the two-phase search on all three axes (each axis is the
// same search in a relabelled coordinate system, so the three runs find
// different solutions and the shortest wins), then spends deep searches on
// the cubes whose solutions came out longest — those have the most room to
// shorten — and writes /output/<id>/solution.txt, verifying every answer
// by replay.
//
// Every budget counts nodes, never the wall clock, so two runs answer
// byte-identically. No clock, environment, network or file outside /input,
// /output and this program is read.
//
// Budget plan (measured on the kit practice set; the pass budget is the
// cheapest that still finds every pass solution, so the deep stages get
// the rest of the wall):
//   pass   12M nodes per cube per axis — finds the same lengths as 25M
//   deep 1 the two longest cubes, all three axes at 50M each: the axis
//          that looks worst in the pass can be the one that jumps furthest
//          once its phase-1 depth level completes
//   deep 2 the next longest cube, all three axes at 100M each
//   deep 3 the next longest cube, its best axis at 50M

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

/** Search nodes spent on one cube on one axis in the pass. */
const NODES_PER_AXIS = 12000000;
/** Deep stage 1: nodes per axis, and how many of the longest cubes it covers. */
const DEEP1_NODES = 50000000;
const DEEP1_COUNT = 2;
/** Deep stage 2: nodes per axis for the next longest cube. */
const DEEP2_NODES = 100000000;
/** Deep stage 3: nodes on the best axis for the next longest cube. */
const DEEP3_NODES = 50000000;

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

/** Solves the cube on all three axes and keeps the shortest solution. */
function solveOnAllAxes(cube: Cubie, facelets: string, nodes: number): Solved | null {
  let cur: Solved | null = null;
  for (let axis = 0; axis < AXES.length; axis++) {
    const moves = solveOnAxis(cube, facelets, axis, nodes);
    if (moves === null) throw new Error(`deep: no solution on axis ${axis}`);
    if (cur === null || moves.length < cur.moves.length) cur = { moves, axis };
  }
  return cur;
}

/** The ids of the `count` longest current solutions, longest first. */
function longestIds(best: Map<string, Solved>, count: number): string[] {
  return [...best.keys()]
    .sort((a, b) => best.get(b)!.moves.length - best.get(a)!.moves.length)
    .slice(0, count);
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
  const solved = solveOnAllAxes(cube, facelets, NODES_PER_AXIS);
  if (solved === null) throw new Error(`${id}: no solution found`);
  best.set(id, solved);
}

// Deep stage 1: the two longest solutions, re-solved on every axis.
for (const id of longestIds(best, DEEP1_COUNT)) {
  const cube = cubes.get(id)!;
  const facelets = faceletsById.get(id)!;
  const cur = best.get(id)!;
  const deep = solveOnAllAxes(cube, facelets, DEEP1_NODES);
  if (deep !== null && deep.moves.length < cur.moves.length) best.set(id, deep);
}

// Deep stage 2: the next longest solution, re-solved on every axis deeper.
for (const id of longestIds(best, 1)) {
  const cube = cubes.get(id)!;
  const facelets = faceletsById.get(id)!;
  const cur = best.get(id)!;
  const deep = solveOnAllAxes(cube, facelets, DEEP2_NODES);
  if (deep !== null && deep.moves.length < cur.moves.length) best.set(id, deep);
}

// Deep stage 3: the next longest solution, re-solved on its best axis.
for (const id of longestIds(best, 1)) {
  const cube = cubes.get(id)!;
  const facelets = faceletsById.get(id)!;
  const cur = best.get(id)!;
  const deep = solveOnAxis(cube, facelets, cur.axis, DEEP3_NODES);
  if (deep !== null && deep.length < cur.moves.length) {
    best.set(id, { moves: deep, axis: cur.axis });
  }
}

for (const id of ids) {
  const moves = best.get(id)!.moves;
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), moves.map(moveName).join(' ') + '\n');
}
