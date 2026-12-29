import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import type { Layer } from '../catalog'
import { SIZE, toX, toZ } from '../geo'
import { ageAt, at, describe, ERUPTION, EVENTS, PAST_SECONDS, QUAKE, recent, type PastEvent } from '../past'
import { useTime } from '../simulation'
import { useStore } from '../store'
import { Label } from './Labels'

const cone = new THREE.ConeGeometry(1, 1.7, 20).translate(0, 0.85, 0), ball = new THREE.SphereGeometry(1, 20, 14)
const color = (c: number[]) => new THREE.Color(...c.map(v => v / 255) as [number, number, number])
const v = new THREE.Vector3()
/** Age at which a study site's next earthquake takes over its mark, so that marks do not pile up. */
const UNTIL = EVENTS.map((e, i) => e.ref ? EVENTS.slice(i + 1).find(o => o.name === e.name)?.age ?? -Infinity : -Infinity)

/** Cones for eruptions and balls for earthquakes, kept a steady size on screen. They swell when they happen, then stay as faint marks. */
export function Past({ l }: { l: Layer }) {
  const on = useStore(s => s.layers[l.id].on), ve = useStore(s => s.ve), pos = useTime(s => s.past), { invalidate } = useThree(), group = useRef<THREE.Group>(null)
  const mats = useMemo(() => EVENTS.map(e => new THREE.MeshBasicMaterial({ color: color(e.kind === 'quake' ? QUAKE : ERUPTION), transparent: true, depthTest: false })), [])
  useEffect(() => () => mats.forEach(m => m.dispose()), [mats])
  useEffect(() => { if (on) return () => useTime.setState({ playing: false }) }, [on])
  useEffect(() => { invalidate() }, [pos, on, ve, invalidate])
  useFrame(({ camera }, dt) => {
    if (!on || !group.current) return
    const st = useTime.getState(); let p = st.past
    if (st.playing) { p = Math.min(1, p + Math.min(dt, 0.1) / PAST_SECONDS); useTime.setState({ past: p, playing: p < 1 }); invalidate() }
    const age = ageAt(p), opacity = useStore.getState().layers[l.id].opacity
    group.current.children.forEach((m, i) => {
      const e = EVENTS[i], r = recent(e, age); m.visible = e.age >= age && UNTIL[i] < age
      if (!m.visible) return
      const s = camera.position.distanceTo(m.getWorldPosition(v)) * (e.kind === 'quake' ? 0.0035 + ((e.mag ?? 7.3) - 7) * 0.0035 : 0.006) * (1 + 0.9 * r)
      m.scale.set(s, s / ve, s); mats[i].opacity = opacity * (0.65 + 0.35 * r)
    })
  })
  if (!on) return null
  const click = (e: ThreeEvent<MouseEvent>, x: PastEvent) => { if (e.delta >= 6 || useStore.getState().drawing) return; e.stopPropagation(); useStore.getState().set({ info: { id: l.id, reading: describe(x) } }) }
  const age = ageAt(pos), named = EVENTS.filter((e, i) => recent(e, age) > 0 && UNTIL[i] < age)
  return <>
    <group ref={group}>{EVENTS.map((e, i) => <mesh key={i} geometry={e.kind === 'quake' ? ball : cone} material={mats[i]} position={[toX(at(e)[0]), 0.3, toZ(at(e)[1])]} renderOrder={90 + i} onClick={x => { if (x.eventObject.visible) click(x, e) }} />)}</group>
    {named.map(e => <Label key={e.kind + e.age + e.name} p={[toX(at(e)[0]), 0.3, toZ(at(e)[1]) + 28 * Math.max(1, SIZE)]} text={e.name} pri={5 + recent(e, age)} />)}
  </>
}
