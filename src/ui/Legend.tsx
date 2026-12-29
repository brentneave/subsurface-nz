import { Flex, IconButton, Text } from '@radix-ui/themes'
import { InfoCircledIcon } from '@radix-ui/react-icons'
import { isVisible, LAYERS, type Layer } from '../catalog'
import { css, NONE, ramp, scaleT, unitColor } from '../colors'
import { FLASH, FLASH_COLOR } from '../simulation'
import { DATED, ERUPTION, QUAKE } from '../past'
import { useStore } from '../store'

const Ramp = ({ l }: { l: Layer }) => {
  const s = l.scale!, [a, b] = s.trim ?? [0, 1], pos = (v: number) => ((scaleT(l, v) - a) / (b - a)) * 100
  return <>
    <Text size="1" color="gray" as="div" mb="1">{s.label} ({s.unit}){s.log ? ', log scale' : ''}</Text>
    <div className="ramp" style={{ background: `linear-gradient(90deg,${Array.from({ length: 24 }, (_, i) => css(ramp(s.ramp, a + (i / 23) * (b - a)))).join()})` }} />
    <div style={{ position: 'relative', height: 18 }}>{s.ticks.map(t => { const p = pos(t); return <Text key={t} size="1" color="gray" style={{ position: 'absolute', left: `${p}%`, transform: `translateX(-${p < 3 ? 0 : p > 97 ? 100 : 50}%)` }}>{t}</Text> })}</div>
    {s.none && <Swatch c={css(NONE)} t={s.none} />}
  </>
}
const Swatch = ({ c, t }: { c: string; t: string }) => <Flex align="center" gap="2" py="1"><span className="swatch" style={{ background: c }} /><Text size="2" style={{ lineHeight: 1.3 }}>{t}</Text></Flex>

export function Legend() {
  const layers = useStore(s => s.layers), dark = useStore(s => s.theme === 'dark'), set = useStore(s => s.set), r = useStore(s => s.win.r), shown = LAYERS.filter(l => isVisible(l, layers[l.id].on, r))
  if (!shown.length) return <Text size="2" color="gray">No layers are visible.</Text>
  return <>{shown.map(l => <div className="legend" key={l.id}>
    <Flex align="center" justify="between" mb="1"><Text size="2" weight="medium">{l.name}</Text>
      <IconButton variant="ghost" color="gray" size="2" aria-label={`About ${l.name} (legend)`} onClick={() => set({ info: { id: l.id } })}><InfoCircledIcon /></IconButton></Flex>
    {l.scale && <Ramp l={l} />}
    {l.id === 'past' && (l.region ? <Swatch c={css(DATED)} t="Dated earthquake" /> : <><Swatch c={css(QUAKE)} t="Recorded earthquake, magnitude 7 or more" /><Swatch c={css(DATED)} t="Dated earthquake, at the study site" /><Swatch c={css(ERUPTION)} t="Eruption" /></>)}
    {l.mesh && !l.scale && !l.units && <Swatch c={css(NONE)} t="Slip rate not given" />}
    {l.simulation && <Swatch c={css(FLASH_COLOR)} t={`Ruptured in the last ${FLASH} model years`} />}
    {l.units?.map((u, i) => <Swatch key={u} c={css(unitColor(l, i))} t={u} />)}
    {l.kind === 'terrain' && <>
      <Text size="1" color="gray" as="div" mb="1">Elevation (m)</Text>
      <div className="ramp" style={{ background: `linear-gradient(90deg,${dark ? '#14171a,#23282d 50%,#4a4d50 50%,#7b7e80' : '#b4bcc3,#d3d9de 50%,#ecebe8 50%,#ffffff'})` }} />
      <Flex justify="between">{['−4,500', '0', '2,200'].map(t => <Text key={t} size="1" color="gray">{t}</Text>)}</Flex></>}
  </div>)}</>
}
