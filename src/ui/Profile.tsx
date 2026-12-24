import { useEffect, useRef, useState } from 'react'
import { Flex, Slider, Text } from '@radix-ui/themes'
import { elevation, fmt, niceStep, pathLength, sectionPath, walk, type SectionId } from '../geo'
import { useStore } from '../store'

/** Flat view of one section with distance and depth axes. */
export function Profile({ id }: { id: SectionId }) {
  const ref = useRef<HTMLCanvasElement>(null), [w, setW] = useState(0)
  const { sections, depth, terrain, theme } = useStore(), path = sectionPath(id, sections[id]), L = pathLength(path), [win, setWin] = useState([0, 100])
  const h = matchMedia('(max-width: 767px)').matches ? 190 : 210
  useEffect(() => { const o = new ResizeObserver(([e]) => setW(e.contentRect.width)); o.observe(ref.current!); return () => o.disconnect() }, [])
  const d0 = L * win[0] / 100, d1 = L * win[1] / 100, box = { l: 44, r: 8, t: 8, b: 36 }, pw = w - box.l - box.r, ph = h - box.t - box.b, up = 4
  const exag = pw > 0 ? (ph / (depth + up)) / (pw / (d1 - d0)) : 1
  useEffect(() => {
    const c = ref.current; if (!c || pw < 20) return
    const dpr = Math.min(3, devicePixelRatio), g = c.getContext('2d')!
    c.width = w * dpr; c.height = h * dpr; g.scale(dpr, dpr)
    const dark = theme === 'dark', ink = dark ? '#b0b4ba' : '#5b6067', faint = dark ? '#ffffff26' : '#00000022', strong = dark ? '#edeef0' : '#1c2024'
    const X = (d: number) => box.l + (d - d0) / (d1 - d0) * pw, Y = (y: number) => box.t + (up - y) / (depth + up) * ph
    g.font = '12px system-ui, sans-serif'; g.fillStyle = ink; g.strokeStyle = faint; g.textBaseline = 'middle'
    const dz = niceStep(depth, 4), dx = niceStep(d1 - d0, Math.max(3, pw / 90))
    g.textAlign = 'right'
    for (let y = 0; y <= depth + 1e-6; y += dz) { g.beginPath(); g.moveTo(box.l, Y(-y)); g.lineTo(w - box.r, Y(-y)); g.stroke(); g.fillText(fmt(y), box.l - 6, Y(-y)) }
    g.textAlign = 'center'
    for (let d = Math.ceil(d0 / dx) * dx; d <= d1 + 1e-6; d += dx) { g.beginPath(); g.moveTo(X(d), box.t); g.lineTo(X(d), h - box.b); g.stroke(); g.fillText(fmt(d), Math.max(box.l + 8, Math.min(w - 14, X(d))), h - box.b + 11) }
    g.fillText('Distance along section (km)', box.l + pw / 2, h - 8)
    g.save(); g.translate(8, box.t + ph / 2); g.rotate(-Math.PI / 2); g.fillText('Depth (km)', 0, 0); g.restore()
    if (terrain) {
      g.save(); g.beginPath(); g.rect(box.l, box.t, pw, ph); g.clip(); g.beginPath()
      const pts = walk(path, 1200)
      pts.forEach(({ p, d }, i) => { const x = X(d), y = Y(elevation(terrain, p[0], p[1])); i ? g.lineTo(x, y) : g.moveTo(x, y) })
      g.strokeStyle = strong; g.lineWidth = 1.25; g.stroke(); g.restore()
    }
  })
  const ends = id === 'ew' ? ['West', 'East'] : id === 'ns' ? ['South', 'North'] : ['Start', 'End']
  return <>
    <canvas ref={ref} style={{ height: h }} data-theme={theme} />
    <Flex align="center" gap="3" mt="2"><Text size="1" color="gray">{ends[0]}</Text><Slider size="1" aria-label="Part of the section shown" min={0} max={100} minStepsBetweenThumbs={2} value={win} onValueChange={setWin} /><Text size="1" color="gray">{ends[1]}</Text><Text size="1" color="gray" style={{ whiteSpace: 'nowrap' }}>{fmt(+exag.toPrecision(2))}× vertical</Text></Flex>
  </>
}
