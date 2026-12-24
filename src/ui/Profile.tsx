import { useEffect, useMemo, useRef, useState } from 'react'
import { Flex, Slider, Text } from '@radix-ui/themes'
import { isVisible, LAYERS } from '../catalog'
import { css, faultColor, unitColor, valueColor } from '../colors'
import { sample, type Mesh, type Volume } from '../data'
import { elevation, fmt, niceStep, pathLength, sectionPath, walk, type SectionId } from '../geo'
import { crossings, layerMesh, layerVolume } from '../scene/DataLayers'
import { useStore } from '../store'

/** Flat view of one section with distance and depth axes, sampled from the same data as the 3D view. */
export function Profile({ id }: { id: SectionId }) {
  const ref = useRef<HTMLCanvasElement>(null), [w, setW] = useState(0)
  const { sections, depth, terrain, theme, win: view, layers } = useStore(), path = sectionPath(id, sections[id], view), L = pathLength(path), [win, setWin] = useState([0, 100])
  const [data, setData] = useState<{ v: Record<string, Volume>; m: Record<string, Mesh> }>({ v: {}, m: {} })
  const vis = LAYERS.filter(l => l.kind === 'data' && isVisible(l, layers[l.id].on, view.r)).sort((a, b) => a.rank - b.rank), key = vis.map(l => l.id).join()
  useEffect(() => {
    let live = true
    for (const l of vis) {
      if (l.volume || l.units) layerVolume(l).then(v => live && setData(d => ({ ...d, v: { ...d.v, [l.id]: v } })), () => {})
      else layerMesh(l).then(m => live && setData(d => ({ ...d, m: { ...d.m, [l.id]: m } })), () => {})
    }
    return () => { live = false }
  }, [key])
  const h = matchMedia('(max-width: 767px)').matches ? 200 : 220
  useEffect(() => { const o = new ResizeObserver(([e]) => setW(e.contentRect.width)); o.observe(ref.current!); return () => o.disconnect() }, [])
  const up = Math.min(4, Math.max(0.3, depth * 0.12)), d0 = L * win[0] / 100, d1 = L * win[1] / 100, box = { l: 46, r: 8, t: 8, b: 36 }, pw = w - box.l - box.r, ph = h - box.t - box.b
  const exag = pw > 0 ? (ph / (depth + up)) / (pw / (d1 - d0)) : 1, pk = JSON.stringify(path)

  const fill = useMemo(() => {
    if (pw < 20 || !terrain) return null
    const nx = Math.ceil(pw / 1.5), ny = Math.ceil(ph / 1.5), c = document.createElement('canvas'); c.width = nx; c.height = ny
    const g = c.getContext('2d')!, img = g.createImageData(nx, ny), pts = walk(path, 600)
    const vols = [...vis].reverse().filter(l => data.v[l.id])
    for (let i = 0; i < nx; i++) {
      const d = d0 + (i + .5) / nx * (d1 - d0), a = Math.min(599, Math.floor(d / L * 600)), t = d / L * 600 - a
      const e = pts[a].p[0] + t * (pts[a + 1].p[0] - pts[a].p[0]), n = pts[a].p[1] + t * (pts[a + 1].p[1] - pts[a].p[1]), top = elevation(terrain, e, n)
      for (let j = 0; j < ny; j++) {
        const y = up - (j + .5) / ny * (depth + up)
        if (y > top) continue
        for (const l of vols) {
          const v = sample(data.v[l.id], e, n, y)
          if (v == null) continue
          img.data.set([...(l.units ? unitColor(l, v - 1) : valueColor(l, v)), 255], (j * nx + i) * 4); break
        }
      }
    }
    g.putImageData(img, 0, 0)
    return c
  }, [pk, key, data, depth, d0, d1, w, terrain])
  const lines = useMemo(() => vis.filter(l => data.m[l.id]).map(l => ({ l, m: data.m[l.id], q: crossings(data.m[l.id], path) })), [pk, key, data])

  useEffect(() => {
    const c = ref.current; if (!c || pw < 20) return
    const dpr = Math.min(3, devicePixelRatio), g = c.getContext('2d')!, dark = theme === 'dark', ink = dark ? '#b0b4ba' : '#5b6067', faint = dark ? '#ffffff30' : '#00000028', strong = dark ? '#edeef0' : '#1c2024'
    c.width = w * dpr; c.height = h * dpr; g.scale(dpr, dpr)
    const X = (d: number) => box.l + (d - d0) / (d1 - d0) * pw, Y = (y: number) => box.t + (up - y) / (depth + up) * ph
    if (fill) g.drawImage(fill, box.l, box.t, pw, ph)
    g.font = '12px system-ui, sans-serif'; g.fillStyle = ink; g.strokeStyle = faint; g.textBaseline = 'middle'
    const dz = niceStep(depth, 4), dx = niceStep(d1 - d0, Math.max(3, pw / 90))
    g.textAlign = 'right'
    for (let y = 0; y <= depth + 1e-6; y += dz) { g.beginPath(); g.moveTo(box.l, Y(-y)); g.lineTo(w - box.r, Y(-y)); g.stroke(); g.fillText(fmt(y), box.l - 6, Y(-y)) }
    g.textAlign = 'center'
    for (let d = Math.ceil(d0 / dx) * dx; d <= d1 + 1e-6; d += dx) { g.beginPath(); g.moveTo(X(d), box.t); g.lineTo(X(d), h - box.b); g.stroke(); g.fillText(fmt(d), Math.max(box.l + 8, Math.min(w - 14, X(d))), h - box.b + 11) }
    g.fillText('Distance along section (km)', box.l + pw / 2, h - 8)
    g.save(); g.translate(8, box.t + ph / 2); g.rotate(-Math.PI / 2); g.fillText('Depth (km)', 0, 0); g.restore()
    g.save(); g.beginPath(); g.rect(box.l, box.t, pw, ph); g.clip()
    for (const { l, m, q } of lines) for (let i = 0; i < q.length; i += 5) {
      if (Math.max(q[i], q[i + 2]) < d0 || Math.min(q[i], q[i + 2]) > d1) continue
      const line = (s: string, k: number) => { g.strokeStyle = s; g.lineWidth = k; g.beginPath(); g.moveTo(X(q[i]), Y(q[i + 1])); g.lineTo(X(q[i + 2]), Y(q[i + 3])); g.stroke() }
      line('#0008', 3.5); line(css(faultColor(l, m.parts[q[i + 4]])), 2)
    }
    if (terrain) {
      g.beginPath(); walk(path, 1200).forEach(({ p, d }, i) => { const x = X(d), y = Y(elevation(terrain, p[0], p[1])); i ? g.lineTo(x, y) : g.moveTo(x, y) })
      g.strokeStyle = strong; g.lineWidth = 1.25; g.stroke()
    }
    g.restore()
  })
  const ends = id === 'ew' ? ['West', 'East'] : id === 'ns' ? ['South', 'North'] : ['Start', 'End']
  return <>
    <canvas ref={ref} style={{ height: h }} role="img" aria-label="Cross-section with distance and depth in kilometres" />
    <Flex align="center" gap="3" mt="2"><Text size="1" color="gray">{ends[0]}</Text><Slider size="1" aria-label="Part of the section shown" min={0} max={100} minStepsBetweenThumbs={2} value={win} onValueChange={setWin} /><Text size="1" color="gray">{ends[1]}</Text><Text size="1" color="gray" style={{ whiteSpace: 'nowrap' }}>{fmt(+exag.toPrecision(2))}× vertical</Text></Flex>
  </>
}
