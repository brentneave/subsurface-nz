import { useMemo, type ReactNode } from 'react'
import { Button, Flex, IconButton, Slider, Text } from '@radix-ui/themes'
import { PauseIcon, PlayIcon, TrackNextIcon } from '@radix-ui/react-icons'
import { ageAt, ago, describe, EVENTS, posOf } from '../past'
import { eventsBy, mainFault, PLAY, useTime } from '../simulation'
import { useStore } from '../store'

function Bar(p: { title: string; note: string; label: string; value: number; max: number; step: number; ready: boolean; onChange: (v: number) => void; next: number | null; nextLabel: string; nextText: string; children: ReactNode }) {
  const playing = useTime(s => s.playing)
  return <section className="panel time" aria-label={p.label}>
    <Flex justify="between" align="baseline" gap="3"><Text size="3" weight="bold" style={{ fontVariantNumeric: 'tabular-nums' }}>{p.title}</Text><Text size="1" color="gray" align="right">{p.note}</Text></Flex>
    <Flex align="center" gap="3" my="2">
      <IconButton size="3" variant="solid" highContrast disabled={!p.ready} aria-label={playing ? 'Pause' : 'Play'} onClick={() => { if (!playing && p.value >= p.max) p.onChange(0); useTime.setState({ playing: !playing }) }}>{playing ? <PauseIcon /> : <PlayIcon />}</IconButton>
      <Slider size="2" aria-label={p.label} min={0} max={p.max} step={p.step} value={[p.value]} disabled={!p.ready} onValueChange={([v]) => p.onChange(v)} />
      <Button size="3" variant="soft" color="gray" disabled={p.next == null} aria-label={p.nextLabel} onClick={() => { useTime.setState({ playing: false }); p.onChange(p.next!) }}><TrackNextIcon />{p.nextText}</Button>
    </Flex>
    <Text size="2" as="div" className="last">{p.children}</Text>
  </section>
}

const year = (y: number) => Math.round(y).toLocaleString('en-NZ')
export function SimBar() {
  const { year: now, sim } = useTime(), busy = useStore(s => s.busy.sim), done = sim ? eventsBy(sim, now) : 0
  const last = useMemo(() => {
    if (!sim) return null
    for (let i = done - 1; i >= 0; i--) if (sim.events[i][1] >= PLAY.large) return { e: sim.events[i], name: mainFault(sim, sim.events[i]).name }
    return null
  }, [sim, done])
  return <Bar title={`Model year ${year(now)}`} note="Simulation, not a forecast" label="Model year" value={now} max={sim?.span ?? 100 * PLAY.flash} step={10} ready={!!sim} onChange={y => useTime.setState({ year: y })}
    next={sim?.events.slice(done).find(e => e[1] >= PLAY.jump)?.[0] ?? null} nextLabel={`Go to the next magnitude ${PLAY.jump} earthquake`} nextText={`M${PLAY.jump}+`}>
    {!sim ? busy ?? 'Loading' : last ? `Last large quake: magnitude ${last.e[1].toFixed(1)}, ${last.name}, year ${year(last.e[0])}` : 'No large quake yet'}</Bar>
}

export function PastBar() {
  const p = useTime(s => s.past), age = ageAt(p), done = EVENTS.filter(e => e.age >= age), next = EVENTS[done.length]
  return <Bar title={ago(age)} note="Time slows towards today" label="Years ago" value={p} max={1} step={0.001} ready onChange={past => useTime.setState({ past })}
    // A hair past the event, so rounding cannot leave it in the future.
    next={next ? Math.min(1, posOf(next.age) + 1e-6) : null} nextLabel="Go to the next event" nextText="Next">
    {done.length ? describe(done[done.length - 1]) : 'Nothing dated yet'}</Bar>
}
