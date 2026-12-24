import { useEffect, useState, type ReactNode } from 'react'
import { Button, Dialog, Flex, Heading, IconButton, Link, SegmentedControl, Slider, Switch, Text, Theme, Tooltip } from '@radix-ui/themes'
import { BarChartIcon, Cross2Icon, InfoCircledIcon, LayersIcon, MixerHorizontalIcon, MoonIcon, Pencil1Icon, RulerSquareIcon, SunIcon } from '@radix-ui/react-icons'
import { LAYERS, layerById } from '../catalog'
import { SECTION_NAMES, type SectionId } from '../geo'
import { useStore, type Panel } from '../store'
import { Scene } from '../scene/Scene'
import { LabelHost } from '../scene/Labels'
import { Profile } from './Profile'
import { Legend } from './Legend'

export function usePhone() {
  const q = '(max-width: 767px)', [p, set] = useState(() => matchMedia(q).matches)
  useEffect(() => { const m = matchMedia(q), f = () => set(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, [])
  return p
}

function Row({ label, value, children }: { label: string; value: string; children: ReactNode }) {
  return <div style={{ padding: '8px 0' }}><Flex justify="between" mb="2"><Text size="2">{label}</Text><Text size="2" color="gray">{value}</Text></Flex>{children}</div>
}

function LayersPanel() {
  const st = useStore(), groups = [...new Set(LAYERS.map(l => l.group))]
  return <>{groups.map(g => <div className="group" key={g}>
    <Text size="2" color="gray" as="div" mb="2">{g}</Text>
    {LAYERS.filter(l => l.group === g).map(l => {
      const s = st.layers[l.id]
      return <div className="row" key={l.id}>
        <Flex align="center" gap="3">
          <Switch size="2" checked={s.on} onCheckedChange={on => st.layer(l.id, { on })} aria-label={`Show ${l.name}`} />
          <Text size="2" style={{ flex: 1 }}>{l.name}</Text>
          <IconButton variant="ghost" color="gray" size="3" aria-label={`About ${l.name}`} onClick={() => st.set({ info: { id: l.id } })}><InfoCircledIcon /></IconButton>
        </Flex>
        {st.busy[l.id] && <Text size="1" color="gray" as="div" mt="2">{st.busy[l.id]}</Text>}
        {s.on && <Row label="Opacity" value={`${Math.round(s.opacity * 100)}%`}><Slider size="1" aria-label={`${l.name} opacity`} min={5} max={100} value={[s.opacity * 100]} onValueChange={([v]) => st.layer(l.id, { opacity: v / 100 })} /></Row>}
      </div>
    })}
  </div>)}</>
}

function SectionPanel() {
  const st = useStore(), s = st.sections, axis = (id: 'ew' | 'ns', min: number, max: number, name: string) => <div className="row">
    <Flex align="center" justify="between"><Text size="2">{SECTION_NAMES[id]}</Text><Switch size="2" aria-label={`${SECTION_NAMES[id]} section`} checked={s[id].on} onCheckedChange={on => { st.section(id, { on }); if (!on && st.profile === id) st.set({ profile: null }) }} /></Flex>
    {s[id].on && <Row label={name} value={`${s[id].pos} km NZTM`}><Slider size="1" aria-label={name} min={min} max={max} step={1} value={[s[id].pos]} onValueChange={([pos]) => st.section(id, { pos })} /></Row>}
  </div>
  const open = (Object.keys(s) as SectionId[]).filter(k => s[k].on)
  return <>
    <Text size="2" color="gray" as="p" mt="0" mb="3">Drag the round grip on the map, or use the sliders.</Text>
    {axis('ew', 4700, 6300, 'Northing')}
    {axis('ns', 1000, 2300, 'Easting')}
    <div className="row"><Flex align="center" justify="between"><Text size="2">Drawn line</Text>
      <Flex gap="2">{s.line.on && <Button size="2" variant="soft" color="gray" onClick={() => { st.section('line', { on: false, pts: [] }); if (st.profile === 'line') st.set({ profile: null }) }}>Remove</Button>}
        <Button size="2" variant="soft" color="gray" onClick={() => st.set({ drawing: true, panel: null })}><Pencil1Icon />{s.line.on ? 'Redraw' : 'Draw'}</Button></Flex></Flex></div>
    <div className="row"><Row label="Depth of sections" value={`${st.depth} km`}><Slider size="1" aria-label="Depth of sections" min={2} max={150} value={[st.depth]} onValueChange={([depth]) => st.set({ depth })} /></Row></div>
    {open.length > 0 && <div className="row"><Text size="2" as="div" mb="2">Open as a flat profile</Text><Flex gap="2" wrap="wrap">{open.map(id => <Button key={id} size="2" variant={st.profile === id ? 'solid' : 'soft'} color="gray" highContrast={st.profile === id} onClick={() => st.set({ profile: st.profile === id ? null : id, panel: null })}>{SECTION_NAMES[id]}</Button>)}</Flex></div>}
  </>
}

const ViewPanel = () => { const { ve, set } = useStore(); return <Row label="Vertical exaggeration" value={`${ve}×`}><Slider size="1" aria-label="Vertical exaggeration" min={1} max={40} value={[ve]} onValueChange={([v]) => set({ ve: v })} /></Row> }

function InfoDialog() {
  const { info, set } = useStore(), l = info && layerById(info.id)
  return <Dialog.Root open={!!l} onOpenChange={o => { if (!o) set({ info: null }) }}>
    {l && <Dialog.Content maxWidth="600px" style={{ maxHeight: '84dvh' }}>
      <Flex justify="between" align="start" gap="3"><Dialog.Title mb="2">{l.name}</Dialog.Title><Dialog.Close><IconButton variant="ghost" color="gray" size="3" aria-label="Close"><Cross2Icon /></IconButton></Dialog.Close></Flex>
      <Dialog.Description size="3" mb="4">{l.info.what}</Dialog.Description>
      {info.reading && <Text as="p" size="3" weight="bold" mt="0">{info.reading}</Text>}
      <Text size="2" asChild><dl className="facts">
        {([['Source', l.info.source], ['Date', l.info.date], ['Resolution', l.info.resolution], ['Processing', l.info.processing], ['Limitations', l.info.limitations]] as const).map(([k, v]) => <FactRow key={k} k={k} v={v} />)}
        <FactRow k="Licence" v={l.info.licenceUrl ? <Link href={l.info.licenceUrl} target="_blank" rel="noreferrer">{l.info.licence}</Link> : l.info.licence} />
        <FactRow k="Attribution" v={l.info.attribution} />
        <FactRow k="Link" v={<Link href={l.info.url} target="_blank" rel="noreferrer">{l.info.url}</Link>} />
      </dl></Text>
    </Dialog.Content>}
  </Dialog.Root>
}
const FactRow = ({ k, v }: { k: string; v: ReactNode }) => <><dt>{k}</dt><dd>{v}</dd></>

const Box = ({ cls, title, onClose, children }: { cls: string; title: string; onClose?: () => void; children: ReactNode }) =>
  <section className={`panel ${cls}`} aria-label={title}><header><Heading as="h2" size="3">{title}</Heading>{onClose ? <IconButton variant="ghost" color="gray" size="3" mr="2" aria-label={`Close ${title}`} onClick={onClose}><Cross2Icon /></IconButton> : <span style={{ height: 32 }} />}</header><div className="body">{children}</div></section>

export function App() {
  const st = useStore(), phone = usePhone(), [tab, setTab] = useState('layers')
  useEffect(() => { try { localStorage.setItem('theme', st.theme) } catch { /* private mode */ } }, [st.theme])
  const go = (p: Panel) => st.set({ panel: st.panel === p ? null : p, profile: null })
  const profile = st.profile && st.sections[st.profile].on ? st.profile : null
  const nav: [Exclude<Panel, null>, string, ReactNode][] = [['layers', 'Layers', <LayersIcon />], ['section', 'Sections', <RulerSquareIcon />], ['legend', 'Legend', <BarChartIcon />], ['view', 'View', <MixerHorizontalIcon />]]
  return <Theme appearance={st.theme} accentColor="gray" grayColor="slate" radius="medium">
    <div className="stage"><Scene /></div><LabelHost />
    <div className="top"><Heading as="h1" size="4">Subsurface NZ</Heading>
      <Tooltip content={st.theme === 'dark' ? 'Light mode' : 'Dark mode'}><IconButton variant="ghost" color="gray" size="3" mr="1" aria-label="Switch between light and dark" onClick={() => st.set({ theme: st.theme === 'dark' ? 'light' : 'dark' })}>{st.theme === 'dark' ? <SunIcon /> : <MoonIcon />}</IconButton></Tooltip></div>
    <div className={`ve ${profile ? 'up' : ''}`}>{st.ve === 1 ? 'True scale' : `Vertical exaggeration ${st.ve}×`}</div>
    {st.drawing && <Flex className="hint panel" direction="row" align="center" gap="3" px="3" py="2" style={{ flexDirection: 'row' }}><Text size="2">Drag across the map to draw a line</Text><Button size="1" variant="soft" color="gray" onClick={() => st.set({ drawing: false })}>Cancel</Button></Flex>}
    {!phone && <>
      <section className="panel left" aria-label="Controls"><div style={{ padding: '14px 16px 8px' }}><SegmentedControl.Root size="2" value={tab} onValueChange={setTab} style={{ width: '100%' }}>
        <SegmentedControl.Item value="layers">Layers</SegmentedControl.Item><SegmentedControl.Item value="section">Sections</SegmentedControl.Item></SegmentedControl.Root></div>
        <div className="body">{tab === 'layers' ? <LayersPanel /> : <SectionPanel />}</div>
        <div style={{ padding: '4px 16px 10px', borderTop: '1px solid var(--gray-a4)' }}><ViewPanel /></div></section>
      <Box cls="right" title="Legend"><Legend /></Box></>}
    {phone && <>
      {st.panel && <Box cls="sheet" title={nav.find(n => n[0] === st.panel)![1]} onClose={() => st.set({ panel: null })}>{{ layers: <LayersPanel />, section: <SectionPanel />, legend: <Legend />, view: <ViewPanel /> }[st.panel]}</Box>}
      <nav className="nav">{nav.map(([id, t, icon]) => <button key={id} aria-pressed={st.panel === id} onClick={() => go(id)}>{icon}{t}</button>)}</nav></>}
    {profile && <Box cls={`profile ${phone ? 'sheet' : ''}`} title={`${SECTION_NAMES[profile]} profile`} onClose={() => st.set({ profile: null })}><Profile id={profile} /></Box>}
    <InfoDialog />
  </Theme>
}
