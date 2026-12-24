import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree } from '@react-three/fiber'

interface L { el: HTMLElement; p: [number, number, number]; pri: number }
const all = new Set<L>()
let host: HTMLDivElement | null = null
export const LabelHost = () => <div className="labels" aria-hidden ref={r => { host = r }} />

/** Screen-space text at a map position [x, y, z] in km (y before exaggeration). */
export function Label({ p, text, cls = '', pri = 0 }: { p: [number, number, number]; text: string; cls?: string; pri?: number }) {
  const ref = useRef<L | null>(null), { invalidate } = useThree()
  useEffect(() => {
    const el = document.createElement('span'); host?.append(el)
    const l = { el, p, pri }; ref.current = l; all.add(l)
    return () => { all.delete(l); el.remove() }
  }, [])
  useEffect(() => { const l = ref.current!; l.p = p; l.pri = pri; l.el.textContent = text; l.el.className = 'label ' + cls; invalidate() })
  return null
}

const v = new THREE.Vector3()
export function LabelLayout({ ve }: { ve: number }) {
  useFrame(({ camera, size }) => {
    const boxes: number[][] = []
    // Higher priority first; a label that would overlap one already placed is hidden.
    for (const l of [...all].sort((a, b) => b.pri - a.pri)) {
      v.set(l.p[0], l.p[1] * ve, l.p[2]).project(camera)
      const x = (v.x + 1) / 2 * size.width, y = (1 - v.y) / 2 * size.height, w = (l.el.textContent!.length * 6.6 + 8) / 2
      const hit = v.z > 1 || x < w || y < 8 || x > size.width - w || y > size.height - 8 || boxes.some(b => Math.abs(b[0] - x) < b[2] + w && Math.abs(b[1] - y) < 16)
      l.el.style.visibility = hit ? 'hidden' : 'visible'
      if (!hit) { boxes.push([x, y, w]); l.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%)` }
    }
  })
  return null
}
