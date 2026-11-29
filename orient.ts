// orient.ts — whole-cube orientations for the two-phase search.
//
// Kociemba's two-phase search measures everything against one axis (U/D):
// phase 1 reaches the subgroup H of cubes whose U/D faces carry the
// orientation, and phase 2 finishes inside it. Which physical faces play
// U/D changes the subgroup, so the same cube has a different (often
// shorter) two-phase solution on each of the three axes. This file
// re-expresses a cube in a rotated coordinate system: the cube itself does
// not move, only the labels do, so the solved state stays solved and a
// solution found in the relabelled frame maps back to a solution of the
// original cube.
//
// The relabelling for a rotation rho is done in two steps: first the
// stickers are moved the way the rotation moves them (rotateString, in
// 3-D), then every colour letter is renamed by rho's face map. Either step
// alone is wrong — rotating positions alone moves the centres, and
// renaming colours alone scrambles the pieces — but together they are the
// coordinate change, and they fix the solved state.

import { FACES } from './cube.ts';

/** A rotation as a 3x3 matrix with entries -1, 0, 1 and determinant +1. */
export type Mat = number[][];

/** The three axes: identity (U/D), R/L as U/D, F/B as U/D. */
export const AXES: Mat[] = [
  [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  [[0, -1, 0], [1, 0, 0], [0, 0, 1]], // about F +90: R -> U
  [[1, 0, 0], [0, 0, 1], [0, -1, 0]], // about R -90: F -> U
];

const NORMALS: [number, number, number][] = [
  [0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1],
];

/** The 3-D position of facelet (face, row, col). Faces are read row by row
 *  as seen from outside; row 0 is the edge towards the face's "up"
 *  neighbour (B for U, U for R/F/B, F for D, U for L). */
function posOf(face: number, r: number, c: number): [number, number, number] {
  switch (face) {
    case 0: return [c - 1, 1, r - 1]; // U
    case 1: return [1, 1 - r, 1 - c]; // R
    case 2: return [c - 1, 1 - r, 1]; // F
    case 3: return [c - 1, -1, 1 - r]; // D
    case 4: return [-1, 1 - r, c - 1]; // L
    default: return [1 - c, 1 - r, -1]; // B
  }
}

/** The (row, col) of a 3-D position on a face. */
function rcOf(face: number, p: [number, number, number]): [number, number] {
  const [x, y, z] = p;
  switch (face) {
    case 0: return [z + 1, x + 1];
    case 1: return [1 - y, 1 - z];
    case 2: return [1 - y, x + 1];
    case 3: return [1 - z, x + 1];
    case 4: return [1 - y, z + 1];
    default: return [1 - y, 1 - x];
  }
}

function matVec(m: Mat, v: [number, number, number]): [number, number, number] {
  return [
    m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
    m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
    m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
  ];
}

function faceOfNormal(n: [number, number, number]): number {
  return NORMALS.findIndex((m) => m[0] === n[0] && m[1] === n[1] && m[2] === n[2]);
}

/** The facelet string of the cube after the rotation `m`, and the face map
 *  sigma it induces (old face f now sits where face sigma[f] was). */
function rotateString(s: string, m: Mat): { s: string; sigma: number[] } {
  const out = new Array<string>(54);
  const sigma = new Array<number>(6);
  for (let f = 0; f < 6; f++) {
    const nf = faceOfNormal(matVec(m, NORMALS[f]));
    sigma[f] = nf;
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const np = matVec(m, posOf(f, r, c));
        const [nr, nc] = rcOf(nf, np);
        out[nf * 9 + nr * 3 + nc] = s[f * 9 + r * 3 + c];
      }
    }
  }
  return { s: out.join(''), sigma };
}

/** The inverse of a face map. */
export function invertSigma(sigma: number[]): number[] {
  const inv = new Array<number>(6);
  for (let f = 0; f < 6; f++) inv[sigma[f]] = f;
  return inv;
}

/** Re-express the facelet string `s` in the coordinate system rotated by
 *  `m`: rotate the stickers, then rename every colour by the face map.
 *  Returns the new string and the face map sigma (a move of face f in the
 *  original frame is a move of face sigma[f] in the new frame). */
export function axisTransform(s: string, m: Mat): { s: string; sigma: number[] } {
  const { s: rotated, sigma } = rotateString(s, m);
  const out = new Array<string>(54);
  for (let i = 0; i < 54; i++) out[i] = FACES[sigma[FACES.indexOf(rotated[i])]];
  return { s: out.join(''), sigma };
}
