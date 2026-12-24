import { Text } from '@radix-ui/themes'
import { useStore } from '../store'

export function Legend() {
  const terrain = useStore(s => s.layers.terrain.on), dark = useStore(s => s.theme === 'dark')
  const g = dark ? '#14171a,#23282d 50%,#4a4d50 50%,#7b7e80' : '#b4bcc3,#d3d9de 50%,#ecebe8 50%,#ffffff'
  return <>
    {!terrain && <Text size="2" color="gray">No layers are visible.</Text>}
    {terrain && <div><Text size="2" as="div" mb="2">Land and sea floor (m)</Text>
      <div className="ramp" style={{ background: `linear-gradient(90deg,${g})` }} />
      <div style={{ display: 'flex', justifyContent: 'space-between' }}>{['−4,500', '0', '2,200'].map(t => <Text key={t} size="1" color="gray">{t}</Text>)}</div></div>}
  </>
}
