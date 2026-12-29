import { useEffect, useState, type ReactNode } from 'react'
import { Button, Dialog, Flex, Heading, IconButton, Link, SegmentedControl, Select, Slider, Switch, Text, Theme, Tooltip } from '@radix-ui/themes'
import { BarChartIcon, Cross2Icon, InfoCircledIcon, LayersIcon, MixerHorizontalIcon, MoonIcon, Pencil1Icon, RulerSquareIcon, SunIcon, TargetIcon } from '@radix-ui/react-icons'
import { isVisible, LAYERS, layerById, type Layer } from '../catalog'
import { BOUNDS, SECTION_NAMES, type SectionId } from '../geo'
import { IS_WORLD, openRegion, REGION, REGION_ID, REGIONS, type RegionId } from '../regions'
import { useStore, type Panel } from '../store'
import { Scene } from '../scene/Scene'
import { LabelHost } from '../scene/Labels'
import { Profile } from './Profile'
import { Legend } from './Legend'
import { PastBar, SimBar } from './TimeBar'

export function usePhone() {
  const q = '(max-width: 767px)', [p, set] = useState(() => matchMedia(q).matches)
  useEffect(() => { const m = matchMedia(q), f = () => set(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f) }, [])
  return p
}

function Row({ label, value, children }: { label: string; value: string; children: ReactNode }) {
  return <div style={{ padding: '8px 0' }}><Flex justify="between" mb="2"><Text size="2">{label}</Text><Text size="2" color="gray">{value}</Text></Flex>{children}</div>
}

/** Time layers share one time bar, so only one is on at a time. They open on a clear view: the velocity and the cut-away are switched off,
 *  and for the simulation the slip-rate surfaces too (the same faults). All are put back when the time layer is switched off. */
let before: { cfm: boolean; vp: boolean; cut: boolean } | null = null
function toggle(l: Layer, on: boolean) {
  const { layer, layers, set, cut, ve } = useStore.getState()
  if (l.kind === 'time') {
    if (on && !before) { before = { cfm: layers.cfm.on, vp: !!layers.vp?.on, cut }; if (layers.vp) layer('vp', { on: false }); set({ cut: false, fly: { ...(REGION.home ?? { e: 1540, n: 5530, size: 1150 }), depth: 0, ve } }) }   // the whole region, clear of the time bar
    if (on) { for (const o of LAYERS) if (o.kind === 'time' && o !== l) layer(o.id, { on: false }); layer('cfm', { on: l.id !== 'sim' && before!.cfm }) }
    else if (before) { layer('cfm', { on: before.cfm || layers.cfm.on }); if (layers.vp) layer('vp', { on: before.vp || layers.vp.on }); set({ cut: before.cut || cut }); before = null }
  }
  layer(l.id, { on })
}

/** Move the view to a dataset and put the sections through it. */
function zoomTo(l: Layer) {
  const { set, section, layer, sections } = useStore.getState(), h = l.home!
  toggle(l, true); section('ew', { on: true, pos: h.n })
  if (l.local || sections.ns.on) section('ns', { on: true, pos: h.e })
  if (l.local) layer('cfm', { opacity: 0.2 })   // keep regional faults from hiding a small block
  set({ ve: h.ve, depth: h.depth, fly: { ...h }, panel: null })
}

function LayersPanel() {
  const st = useStore(), groups = [...new Set(LAYERS.map(l => l.group))]
  return <>{groups.map(g => <div className="group" key={g}>
    <Text size="2" color="gray" as="div" mb="2">{g}</Text>
    {LAYERS.filter(l => l.group === g).map(l => {
      const s = st.layers[l.id]
      return <div className="row" key={l.id}>
        <Flex align="center" gap="3">
          <Switch size="2" checked={s.on} onCheckedChange={on => toggle(l, on)} aria-label={`Show ${l.name}`} />
          <Text size="2" style={{ flex: 1 }}>{l.name}</Text>
          {l.home && <IconButton variant="ghost" color="gray" size="3" aria-label={`Zoom to ${l.name}`} onClick={() => zoomTo(l)}><TargetIcon /></IconButton>}
          <IconButton variant="ghost" color="gray" size="3" aria-label={`About ${l.name}`} onClick={() => st.set({ info: { id: l.id } })}><InfoCircledIcon /></IconButton>
        </Flex>
        {l.local && s.on && !isVisible(l, true, st.win.r) && <Text size="1" color="gray" as="div" mt="2">Appears when you zoom in</Text>}
        {st.busy[l.id] && <Text size="1" color="gray" as="div" mt="2">{st.busy[l.id]}</Text>}
        {s.on && <Row label="Opacity" value={`${Math.round(s.opacity * 100)}%`}><Slider size="1" aria-label={`${l.name} opacity`} min={5} max={100} value={[s.opacity * 100]} onValueChange={([v]) => st.layer(l.id, { opacity: v / 100 })} /></Row>}
        {s.on && l.slice != null && <>
          <Flex align="center" justify="between" mt="2"><Text size="2">Horizontal slice</Text><Switch size="1" aria-label={`${l.name} horizontal slice`} checked={s.slice} onCheckedChange={slice => st.layer(l.id, { slice })} /></Flex>
          {s.slice && <Row label="Slice depth" value={`${s.depth} km`}><Slider size="1" aria-label={`${l.name} slice depth`} min={1} max={150} value={[s.depth]} onValueChange={([depth]) => st.layer(l.id, { depth })} /></Row>}</>}
      </div>
    })}
  </div>)}</>
}

const DEPTHS = [0.5, 0.8, 1, 1.5, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 40, 50, 60, 80, 100, 150, 200, 250, 300, 370]
function SectionPanel() {
  const st = useStore(), s = st.sections, w = st.win, axis = (id: 'ew' | 'ns', name: string) => <div className="row">
    <Flex align="center" justify="between"><Text size="2">{SECTION_NAMES[id]}</Text><Switch size="2" aria-label={`${SECTION_NAMES[id]} section`} checked={s[id].on} onCheckedChange={on => { st.section(id, { on }); if (!on && st.profile === id) st.set({ profile: null }) }} /></Flex>
    {s[id].on && <Row label={name} value={`${s[id].pos} km ${REGION.grid}`}><Slider size="1" aria-label={name} min={Math.max(id === 'ew' ? BOUNDS.n0 : BOUNDS.e0, (id === 'ew' ? w.n : w.e) - w.r)} max={Math.min(id === 'ew' ? BOUNDS.n1 : BOUNDS.e1, (id === 'ew' ? w.n : w.e) + w.r)} step={w.r > 200 ? 1 : 0.1} value={[s[id].pos]} onValueChange={([pos]) => st.section(id, { pos })} /></Row>}
  </div>
  const open = (Object.keys(s) as SectionId[]).filter(k => s[k].on)
  return <>
    <Text size="2" color="gray" as="p" mt="0" mb="3">Drag the round grip on the map, or use the sliders.</Text>
    {axis('ew', 'Northing')}
    {axis('ns', 'Easting')}
    <div className="row"><Flex align="center" justify="between"><Text size="2">Drawn line</Text>
      <Flex gap="2">{s.line.on && <Button size="2" variant="soft" color="gray" onClick={() => { st.section('line', { on: false, pts: [] }); if (st.profile === 'line') st.set({ profile: null }) }}>Remove</Button>}
        <Button size="2" variant="soft" color="gray" onClick={() => st.set({ drawing: true, panel: null })}><Pencil1Icon />{s.line.on ? 'Redraw' : 'Draw'}</Button></Flex></Flex></div>
    <div className="row"><Row label="Depth of sections" value={`${st.depth} km`}><Slider size="1" aria-label="Depth of sections" min={0} max={DEPTHS.length - 1} value={[DEPTHS.findIndex(d => d >= st.depth)]} onValueChange={([i]) => st.set({ depth: DEPTHS[i] })} /></Row>
      <Flex align="center" justify="between" mt="2"><Text size="2">Cut away in front</Text><Switch size="2" aria-label="Cut away in front of sections" checked={st.cut} onCheckedChange={cut => st.set({ cut })} /></Flex></div>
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
  useEffect(() => { document.title = `Subsurface: ${REGION.name}` }, [])
  const go = (p: Panel) => st.set({ panel: st.panel === p ? null : p, profile: null })
  const profile = st.profile && st.sections[st.profile].on ? st.profile : null
  const nav = ([['layers', 'Layers', <LayersIcon />], ['section', 'Sections', <RulerSquareIcon />], ['legend', 'Legend', <BarChartIcon />], ['view', 'View', <MixerHorizontalIcon />]] as [Exclude<Panel, null>, string, ReactNode][]).filter(n => !IS_WORLD || n[0] !== 'section')   // the world map is too wide for sections
  return <Theme appearance={st.theme} accentColor="gray" grayColor="slate" radius="medium">
    <div className="stage"><Scene /></div><LabelHost />
    <div className="top"><Flex align="center" gap="3"><Heading as="h1" size="4">Subsurface</Heading>
      <Select.Root value={REGION_ID} onValueChange={v => openRegion(v as RegionId)}><Select.Trigger variant="surface" aria-label="Region" />
        <Select.Content position="popper">{(Object.keys(REGIONS) as RegionId[]).map(k => <Select.Item key={k} value={k}>{REGIONS[k].name}</Select.Item>)}</Select.Content></Select.Root></Flex>
      <Tooltip content={st.theme === 'dark' ? 'Light mode' : 'Dark mode'}><IconButton variant="ghost" color="gray" size="3" mr="1" aria-label="Switch between light and dark" onClick={() => st.set({ theme: st.theme === 'dark' ? 'light' : 'dark' })}>{st.theme === 'dark' ? <SunIcon /> : <MoonIcon />}</IconButton></Tooltip></div>
    <div className={`ve ${profile ? 'up' : ''}`}>{st.ve === 1 ? 'True scale' : `Vertical exaggeration ${st.ve}×`}</div>
    {!st.drawing && (st.layers.sim?.on ? <SimBar /> : st.layers.past?.on && <PastBar />)}
    {st.drawing && <Flex className="hint panel" direction="row" align="center" gap="3" px="3" py="2" style={{ flexDirection: 'row' }}><Text size="2">Drag across the map to draw a line</Text><Button size="1" variant="soft" color="gray" onClick={() => st.set({ drawing: false })}>Cancel</Button></Flex>}
    {!phone && <>
      <section className="panel left" aria-label="Controls">{IS_WORLD ? <div style={{ height: 12 }} /> : <div style={{ padding: '14px 16px 8px' }}><SegmentedControl.Root size="2" value={tab} onValueChange={setTab} style={{ width: '100%' }}>
        <SegmentedControl.Item value="layers">Layers</SegmentedControl.Item><SegmentedControl.Item value="section">Sections</SegmentedControl.Item></SegmentedControl.Root></div>}
        <div className="body">{tab === 'layers' ? <LayersPanel /> : <SectionPanel />}</div>
        <div style={{ padding: '4px 16px 10px', borderTop: '1px solid var(--gray-a4)' }}><ViewPanel /></div></section>
      <Box cls={`right ${profile ? 'short' : ''}`} title="Legend"><Legend /></Box></>}
    {phone && <>
      {st.panel && <Box cls="sheet" title={nav.find(n => n[0] === st.panel)![1]} onClose={() => st.set({ panel: null })}>{{ layers: <LayersPanel />, section: <SectionPanel />, legend: <Legend />, view: <ViewPanel /> }[st.panel]}</Box>}
      <nav className="nav">{nav.map(([id, t, icon]) => <button key={id} aria-pressed={st.panel === id} onClick={() => go(id)}>{icon}{t}</button>)}</nav></>}
    {profile && <Box cls={`profile ${phone ? 'sheet' : ''}`} title={`${SECTION_NAMES[profile]} profile`} onClose={() => st.set({ profile: null })}><Profile id={profile} /></Box>}
    <InfoDialog />
  </Theme>
}
