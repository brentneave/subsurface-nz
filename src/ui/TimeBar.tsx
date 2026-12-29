import { useMemo } from 'react'
import { Button, Flex, IconButton, Slider, Text } from '@radix-ui/themes'
import { PauseIcon, PlayIcon, TrackNextIcon } from '@radix-ui/react-icons'
import { eventsBy, mainFault, useTime } from '../simulation'
import { useStore } from '../store'

const year = (y: number) => Math.round(y).toLocaleString('en-NZ')
export function TimeBar() {
  const { year: now, playing, sim } = useTime(), busy = useStore(s => s.busy.sim), done = sim ? eventsBy(sim, now) : 0
  const last = useMemo(() => {
    if (!sim) return null
    for (let i = done - 1; i >= 0; i--) if (sim.events[i][1] >= 7.5) return { e: sim.events[i], name: mainFault(sim, sim.events[i]).name }
    return null
  }, [sim, done])
  const next = sim?.events.slice(done).find(e => e[1] >= 8)
  return <section className="panel time" aria-label="Simulated time">
    <Flex justify="between" align="baseline" gap="3"><Text size="3" weight="bold" style={{ fontVariantNumeric: 'tabular-nums' }}>Model year {year(now)}</Text><Text size="1" color="gray">Simulation, not a forecast</Text></Flex>
    <Flex align="center" gap="3" my="2">
      <IconButton size="3" variant="solid" highContrast disabled={!sim} aria-label={playing ? 'Pause' : 'Play'} onClick={() => useTime.setState({ playing: !playing, ...(!playing && sim && now >= sim.span ? { year: 0 } : {}) })}>{playing ? <PauseIcon /> : <PlayIcon />}</IconButton>
      <Slider size="2" aria-label="Model year" min={0} max={sim?.span ?? 10000} step={10} value={[now]} disabled={!sim} onValueChange={([y]) => useTime.setState({ year: y })} />
      <Button size="3" variant="soft" color="gray" disabled={!next} aria-label="Go to the next magnitude 8 earthquake" onClick={() => next && useTime.setState({ year: next[0], playing: false })}><TrackNextIcon />M8+</Button>
    </Flex>
    <Text size="2" as="div" className="last">{!sim ? busy ?? 'Loading' : last ? `Last large quake: magnitude ${last.e[1].toFixed(1)}, ${last.name}, year ${year(last.e[0])}` : 'No large quake yet'}</Text>
  </section>
}
