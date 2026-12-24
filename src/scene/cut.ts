import * as THREE from 'three'
import type { SectionId, P2 } from '../geo'
import { toX, toZ } from '../geo'

/** Shared uniforms that remove the part of solid layers between the camera and the visible sections. */
export const cutU = {
  uCutOn: { value: 0 },                                     // number of active sections
  uCutPts: { value: Array.from({ length: 24 }, () => new THREE.Vector2()) }, // 3 paths of up to 8 points
  uCutAny: { value: 0 },                                    // 1 = hide what is in front of any section, 0 = in front of all
  uCutN: { value: [0, 0, 0] }, uCutSign: { value: [1, 1, 1] },
}
export const cutGlsl = /* glsl */`
uniform float uCutOn, uCutAny; uniform vec2 uCutPts[24]; uniform int uCutN[3]; uniform float uCutSign[3];
float pathSide(int k, vec2 p){
  float best = 1e20, side = 1.; int n = uCutN[k];
  for (int i = 0; i < 7; i++) {
    if (i >= n - 1) break;
    vec2 a = uCutPts[k * 8 + i], d = uCutPts[k * 8 + i + 1] - a; float l = max(dot(d, d), 1e-9), t = dot(p - a, d) / l;
    if (i > 0) t = max(t, 0.); if (i < n - 2) t = min(t, 1.);
    vec2 q = p - a - t * d; float r = dot(q, q);
    if (r < best) { best = r; side = d.x * (p.y - a.y) - d.y * (p.x - a.x); }
  }
  return side;
}
bool cutAway(vec2 p){
  if (uCutOn < .5) return false;
  for (int k = 0; k < 3; k++) if (uCutN[k] > 1) {
    bool front = pathSide(k, p) * uCutSign[k] > 0.;
    if (front && uCutAny > .5) return true;
    if (!front && uCutAny < .5) return false;
  }
  return uCutAny < .5;
}`
export function side(path: THREE.Vector2[], n: number, x: number, y: number) {
  let best = Infinity, s = 1
  for (let i = 0; i < n - 1; i++) {
    const a = path[i], dx = path[i + 1].x - a.x, dy = path[i + 1].y - a.y
    let t = ((x - a.x) * dx + (y - a.y) * dy) / Math.max(dx * dx + dy * dy, 1e-9)
    if (i > 0) t = Math.max(t, 0)
    if (i < n - 2) t = Math.min(t, 1)
    const r = (x - a.x - t * dx) ** 2 + (y - a.y - t * dy) ** 2
    if (r < best) { best = r; s = dx * (y - a.y) - dy * (x - a.x) }
  }
  return s
}
const turn = (a: P2, b: P2, c: P2) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
const crosses = (p: P2[], q: P2[]) => p.slice(1).some((b, i) => q.slice(1).some((d, j) =>
  turn(p[i], b, q[j]) * turn(p[i], b, d) < 0 && turn(q[j], d, p[i]) * turn(q[j], d, b) < 0))
export function setCut(paths: Partial<Record<SectionId, P2[]>>, on: boolean, cam: THREE.Vector3) {
  let active = 0
  ;(['ew', 'ns', 'line'] as const).forEach((id, k) => {
    const p = (paths[id] ?? []).slice(0, 8)
    cutU.uCutN.value[k] = p.length
    if (p.length < 2) return
    active++
    p.forEach((q, i) => cutU.uCutPts.value[k * 8 + i].set(toX(q[0]), toZ(q[1])))
    cutU.uCutSign.value[k] = Math.sign(side(cutU.uCutPts.value.slice(k * 8, k * 8 + 8), p.length, cam.x, cam.z)) || 1
  })
  cutU.uCutOn.value = on ? active : 0
  // Crossing sections cut a corner out of the block. Separate ones each clear their own foreground.
  const l = Object.values(paths).filter(p => p.length > 1)
  cutU.uCutAny.value = l.some((a, i) => l.some((b, j) => j > i && crosses(a, b))) || l.length < 2 ? 0 : 1
}
/** Same test on the CPU, so a tap ignores what has been cut away. */
export function isCut(x: number, z: number) {
  if (!cutU.uCutOn.value) return false
  const any = cutU.uCutAny.value > 0
  for (let k = 0; k < 3; k++) if (cutU.uCutN.value[k] > 1) {
    const front = side(cutU.uCutPts.value.slice(k * 8, k * 8 + 8), cutU.uCutN.value[k], x, z) * cutU.uCutSign.value[k] > 0
    if (front === any) return any
  }
  return !any
}
