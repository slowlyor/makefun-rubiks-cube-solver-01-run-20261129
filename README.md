# Rubik's Cube Solver

[![make.fun bounty](https://img.shields.io/badge/make.fun-rubiks--cube--solver--01--run--20261129-blue)](https://make.fun/bounty/rubiks-cube-solver-01-run-20261129)

A fast, deterministic two-phase solver for the 3x3x3 Rubik's Cube, built for
make.fun's "Build the best Rubik's Cube solver, 29 November 2026" bounty
($175 in USDC).

## What it does

`main.ts` reads ten scrambled cubes from `/input/<id>/cube.txt` (54-letter
facelet strings, Kociemba order U,R,F,D,L,B) and writes a solution for each
to `/output/<id>/solution.txt`, in the half-turn metric. It implements
Herbert Kociemba's two-phase algorithm with its own pruning tables, built at
startup by breadth-first search — including a (flip, twist) pair table on
top of the classic slice pairs — and keeps searching within a fixed
node budget for the shortest solution it can find, then spends staged deep
searches on the longest solutions (re-solving them on every axis, where a
different axis can jump several moves shorter once its phase-1 depth level
completes). Well under the 60-second wall for the whole set, and
byte-identical across runs because the budget counts search nodes, never
the clock. Every solution is verified by replay before it is written out.

On the kit's practice set it scores **774,055** (house baseline: 564,967),
with solutions of 15–19 moves against pars of 14–16.

## Layout

- `cube.ts` — the cube in cubie form: facelet parsing, the 18 moves, replay
- `coords.ts` — Kociemba coordinates (twist, flip, slice, corner/edge
  partial permutations) and their move tables
- `tables.ts` — pruning tables, built by breadth-first search
- `search.ts` — the node-budgeted two-phase search
- `main.ts` — the driver: read, solve, verify, write

## Run it locally

Requires Node 22 or later. Against the kit's practice set, from the kit
directory:

```sh
mkdir -p out
MAKEFUN_INPUT_DIR=practice/input MAKEFUN_OUTPUT_DIR=out node main.ts
```

Then score the answers with the kit's scorer:

```sh
MAKEFUN_OUTPUT_DIR=out MAKEFUN_REFERENCE_DIR=practice/reference \
  MAKEFUN_SCORES_DIR=scores node program/scorer/score.ts
```

## Try make.fun

Enter bounties like this one at https://make.fun/?ref=vxw5vmyv
