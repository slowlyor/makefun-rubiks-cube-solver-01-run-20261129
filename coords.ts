// coords.ts — Kociemba's coordinates for the two-phase search, and their
// move tables.
//
// A "partial permutation" coordinate tracks k named cubies among n positions:
//   index = combRank * k! + permRank
// combRank ranks WHICH positions hold the tracked cubies (combinadic: the
// sum of C(p, i+1) over the tracked positions p in ascending order, i
// counting from 0); permRank ranks their ORDER at those positions (Lehmer
// code). With fromEnd the position ranking counts from the far end, so the
// last k positions rank 0 — that is how the slice edges (whose home is the
// last four edge positions) rank 0 exactly when they sit in the slice.
//
// Coordinates used:
//   twist    corner orientation, 3^7 = 2187
//   flip     edge orientation, 2^11 = 2048
//   slice    positions of the 4 slice edges (FR FL BL BR) among 12: C(12,4) = 495
//   frToBr   the 4 slice edges, positions and order: 11880
//   urfToDlf corners URF..DLF among 8 positions: C(8,6)*6! = 20160
//   urToDf   edges UR..DF among 12 positions: 20160 while they stay in the
//            8 non-slice positions (true once phase 1 has finished)
//   urToUl   edges UR UF UL among 12: 1320; ubToDf edges UB DR DF: 1320
//            (both under 336 once phase 1 has finished; merged into urToDf)
//   parity   corner permutation parity, 0 or 1
//
// Move tables are built once from these definitions: for every coordinate
// value and every one of the 18 moves, the coordinate of the cube after the
// move. A quarter turn of a face moves the cubie at position p to position
// dest[p], where dest is the inverse of the face's permutation.

import { BASIC, type Cubie } from './cube.ts';

export function binom(n: number, k: number): number {
  if (k < 0 || n < k) return 0;
  if (k === 0) return 1;
  if (k > n - k) k = n - k;
  let s = 1;
  for (let i = 0; i < k; i++) s = (s * (n - i)) / (i + 1);
  return s;
}

export function fact(n: number): number {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

/** Combinadic rank of sorted positions `pos` (length k) among nPos positions. */
export function combRank(pos: number[], fromEnd: boolean, nPos: number): number {
  const k = pos.length;
  let a = 0;
  if (!fromEnd) {
    for (let i = 0; i < k; i++) a += binom(pos[i], i + 1);
  } else {
    for (let i = 0; i < k; i++) a += binom(nPos - 1 - pos[i], k - i);
  }
  return a;
}

/** The sorted positions of combinadic rank `a` (the inverse of combRank). */
export function combUnrank(a: number, k: number, fromEnd: boolean, nPos: number): number[] {
  const pos = new Array<number>(k);
  if (!fromEnd) {
    for (let i = k - 1; i >= 0; i--) {
      let p = i;
      while (binom(p + 1, i + 1) <= a) p++;
      pos[i] = p;
      a -= binom(p, i + 1);
    }
  } else {
    // rank = sum_j C(r_j, j+1) with r ascending; pos[i] = nPos-1 - r[k-1-i].
    const r = new Array<number>(k);
    for (let j = k - 1; j >= 0; j--) {
      let q = j;
      while (binom(q + 1, j + 1) <= a) q++;
      r[j] = q;
      a -= binom(q, j + 1);
    }
    for (let i = 0; i < k; i++) pos[i] = nPos - 1 - r[k - 1 - i];
  }
  return pos;
}

/** Lehmer rank of `order`, a permutation of the sorted `values`. */
export function permRank(order: number[], values: number[]): number {
  const k = order.length;
  const rest = values.slice();
  let b = 0;
  for (let i = 0; i < k; i++) {
    const d = rest.indexOf(order[i]);
    b = b * (k - i) + d;
    rest.splice(d, 1);
  }
  return b;
}

/** The permutation of `values` of Lehmer rank `b` (the inverse of permRank). */
export function permUnrank(b: number, values: number[]): number[] {
  const k = values.length;
  const rest = values.slice();
  const order = new Array<number>(k);
  for (let i = 0; i < k; i++) {
    const f = fact(k - 1 - i);
    const d = (b / f) | 0;
    order[i] = rest[d];
    rest.splice(d, 1);
    b -= d * f;
  }
  return order;
}

/**
 * Encodes a partial permutation: `valueAt[p]` is the tracked cubie value at
 * position p, or -1. `values` are the tracked cubie values, sorted.
 */
export function partialEncode(valueAt: number[], values: number[], fromEnd: boolean): number {
  const pos: number[] = [];
  const order: number[] = [];
  for (let p = 0; p < valueAt.length; p++) {
    if (valueAt[p] >= 0) {
      pos.push(p);
      order.push(valueAt[p]);
    }
  }
  return combRank(pos, fromEnd, valueAt.length) * fact(values.length) + permRank(order, values);
}

/** The inverse of partialEncode: the valueAt array of a coordinate value. */
export function partialDecode(index: number, values: number[], fromEnd: boolean, nPos: number): number[] {
  const k = values.length;
  const f = fact(k);
  const b = index % f;
  const a = (index / f) | 0;
  const pos = combUnrank(a, k, fromEnd, nPos);
  const order = permUnrank(b, values);
  const valueAt = new Array<number>(nPos).fill(-1);
  for (let i = 0; i < k; i++) valueAt[pos[i]] = order[i];
  return valueAt;
}

// Where the cubie at position p of a basic quarter turn ends up, per face.
function inversePerm(perm: number[]): number[] {
  const inv = new Array<number>(perm.length);
  for (let to = 0; to < perm.length; to++) inv[perm[to]] = to;
  return inv;
}
const CORNER_DEST = BASIC.map((m) => inversePerm(m.cp));
const EDGE_DEST = BASIC.map((m) => inversePerm(m.ep));

// ---------------------------------------------------------------- coordinates

export const N_TWIST = 2187;
export const N_FLIP = 2048;
export const N_SLICE = 495;
export const N_FRTOBR = 11880;
export const N_URFTODLF = 20160;
export const N_URTODF = 20160;
export const N_URTOUL = 1320;
export const N_UBTODF = 1320;

const SLICE_EDGES = [8, 9, 10, 11]; // FR FL BL BR
const URF_EDGES = [0, 1, 2, 3, 4, 5]; // UR UF UL UB DR DF
const URF_CORNERS = [0, 1, 2, 3, 4, 5]; // URF UFL ULB UBR DFR DLF
const UR_EDGES = [0, 1, 2];
const UB_EDGES = [3, 4, 5];

export function twistOf(c: Cubie): number {
  let v = 0;
  for (let i = 0; i <= 6; i++) v = 3 * v + c.co[i];
  return v;
}

export function flipOf(c: Cubie): number {
  let v = 0;
  for (let i = 0; i <= 10; i++) v = 2 * v + c.eo[i];
  return v;
}

/** Corner permutation parity: inversions of cp, mod 2. */
export function cornerParity(c: Cubie): number {
  let s = 0;
  for (let i = 7; i >= 1; i--) for (let j = i - 1; j >= 0; j--) if (c.cp[j] > c.cp[i]) s++;
  return s % 2;
}

function valueAtEdges(c: Cubie, values: number[]): number[] {
  const valueAt = new Array<number>(12).fill(-1);
  for (let p = 0; p < 12; p++) if (values.includes(c.ep[p])) valueAt[p] = c.ep[p];
  return valueAt;
}

function valueAtCorners(c: Cubie, values: number[]): number[] {
  const valueAt = new Array<number>(8).fill(-1);
  for (let p = 0; p < 8; p++) if (values.includes(c.cp[p])) valueAt[p] = c.cp[p];
  return valueAt;
}

export function frToBrOf(c: Cubie): number {
  return partialEncode(valueAtEdges(c, SLICE_EDGES), SLICE_EDGES, true);
}

export function sliceOf(c: Cubie): number {
  return (frToBrOf(c) / 24) | 0;
}

export function urfToDlfOf(c: Cubie): number {
  return partialEncode(valueAtCorners(c, URF_CORNERS), URF_CORNERS, false);
}

export function urToUlOf(c: Cubie): number {
  return partialEncode(valueAtEdges(c, UR_EDGES), UR_EDGES, false);
}

export function ubToDfOf(c: Cubie): number {
  return partialEncode(valueAtEdges(c, UB_EDGES), UB_EDGES, false);
}

// ---------------------------------------------------------------- move tables

export interface MoveTables {
  twist: Int32Array;
  flip: Int32Array;
  slice: Int32Array;
  frToBr: Int32Array;
  urfToDlf: Int32Array;
  urToDf: Int32Array;
  urToUl: Int32Array;
  ubToDf: Int32Array;
  merge: Int32Array; // 336 x 336: (urToUl, ubToDf) -> urToDf, -1 when they clash
}

function orientationTable(
  size: number,
  base: number,
  decode: (v: number) => number[],
  encode: (o: number[]) => number,
  perm: (m: { cp: number[]; co: number[]; ep: number[]; eo: number[] }) => number[],
  delta: (m: { cp: number[]; co: number[]; ep: number[]; eo: number[] }) => number[],
  mod: number,
): Int32Array {
  const table = new Int32Array(size * 18);
  const o = new Array<number>(base);
  for (let i = 0; i < size; i++) {
    const start = decode(i);
    for (let face = 0; face < 6; face++) {
      for (let p = 0; p < 3; p++) {
        for (let to = 0; to < base; to++) {
          const from = perm(BASIC[face])[to];
          o[to] = (start[from] + delta(BASIC[face])[to]) % mod;
        }
        // o now holds the orientation after this quarter turn; encode it,
        // then keep turning for the next power.
        table[i * 18 + face * 3 + p] = encode(o);
        for (let t = 0; t < base; t++) start[t] = o[t];
      }
      // restore start for the next face: re-decode.
      const again = decode(i);
      for (let t = 0; t < base; t++) start[t] = again[t];
    }
  }
  return table;
}

/** Move table of a partial-permutation coordinate. */
function permTable(size: number, values: number[], fromEnd: boolean, nPos: number, dest: number[][]): Int32Array {
  const table = new Int32Array(size * 18);
  const valueAt = new Array<number>(nPos);
  const next = new Array<number>(nPos);
  for (let i = 0; i < size; i++) {
    const start = partialDecode(i, values, fromEnd, nPos);
    for (let face = 0; face < 6; face++) {
      for (let t = 0; t < nPos; t++) valueAt[t] = start[t];
      for (let p = 0; p < 3; p++) {
        for (let t = 0; t < nPos; t++) next[t] = -1;
        for (let t = 0; t < nPos; t++) {
          if (valueAt[t] >= 0) next[dest[face][t]] = valueAt[t];
        }
        table[i * 18 + face * 3 + p] = partialEncode(next, values, fromEnd);
        for (let t = 0; t < nPos; t++) valueAt[t] = next[t];
      }
    }
  }
  return table;
}

/** The slice-position move table: slice coordinate transitions, 495 x 18. */
function sliceTable(): Int32Array {
  const table = new Int32Array(N_SLICE * 18);
  for (let i = 0; i < N_SLICE; i++) {
    const pos = combUnrank(i, 4, true, 12);
    for (let face = 0; face < 6; face++) {
      let cur = pos;
      for (let p = 0; p < 3; p++) {
        const moved = cur.map((q) => EDGE_DEST[face][q]).sort((a, b) => a - b);
        table[i * 18 + face * 3 + p] = combRank(moved, true, 12);
        cur = moved;
      }
    }
  }
  return table;
}

export function buildMoveTables(): MoveTables {
  const twist = orientationTable(
    N_TWIST, 8,
    (v) => {
      const co = new Array<number>(8);
      let parity = 0;
      let t = v;
      for (let i = 6; i >= 0; i--) {
        co[i] = t % 3;
        t = (t / 3) | 0;
        parity += co[i];
      }
      co[7] = (3 - (parity % 3)) % 3;
      return co;
    },
    (co) => {
      let v = 0;
      for (let i = 0; i <= 6; i++) v = 3 * v + co[i];
      return v;
    },
    (m) => m.cp, (m) => m.co, 3,
  );
  const flip = orientationTable(
    N_FLIP, 12,
    (v) => {
      const eo = new Array<number>(12);
      let parity = 0;
      let t = v;
      for (let i = 10; i >= 0; i--) {
        eo[i] = t % 2;
        t = (t / 2) | 0;
        parity += eo[i];
      }
      eo[11] = (2 - (parity % 2)) % 2;
      return eo;
    },
    (eo) => {
      let v = 0;
      for (let i = 0; i <= 10; i++) v = 2 * v + eo[i];
      return v;
    },
    (m) => m.ep, (m) => m.eo, 2,
  );
  const slice = sliceTable();
  const frToBr = permTable(N_FRTOBR, SLICE_EDGES, true, 12, EDGE_DEST);
  const urfToDlf = permTable(N_URFTODLF, URF_CORNERS, false, 8, CORNER_DEST);
  const urToDf = permTable(N_URTODF, URF_EDGES, false, 12, EDGE_DEST);
  const urToUl = permTable(N_URTOUL, UR_EDGES, false, 12, EDGE_DEST);
  const ubToDf = permTable(N_UBTODF, UB_EDGES, false, 12, EDGE_DEST);

  // merge[urToUl * 336 + ubToDf] = urToDf, or -1 when the two disagree.
  const merge = new Int32Array(336 * 336);
  for (let x = 0; x < 336; x++) {
    const a = partialDecode(x, UR_EDGES, false, 12);
    for (let y = 0; y < 336; y++) {
      const b = partialDecode(y, UB_EDGES, false, 12);
      let bad = false;
      for (let p = 0; p < 12; p++) {
        if (a[p] >= 0) {
          if (b[p] >= 0) {
            bad = true;
            break;
          }
          b[p] = a[p];
        }
      }
      merge[x * 336 + y] = bad ? -1 : partialEncode(b, URF_EDGES, false);
    }
  }
  return { twist, flip, slice, frToBr, urfToDlf, urToDf, urToUl, ubToDf, merge };
}
