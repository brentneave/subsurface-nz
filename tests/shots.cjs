// Headless check: node tests/shots.cjs [out dir]. Needs `npm run build` and `npx vite preview --port 4179`.
const { chromium, devices } = require('playwright')
const out = process.argv[2] || 'shots', url = process.env.URL || 'http://localhost:4179/'
require('fs').mkdirSync(out, { recursive: true })
const wait = p => p.waitForTimeout(+process.env.SETTLE || 2500)
async function run(b, name, opts, steps) {
  const c = await b.newContext({ ...opts, colorScheme: 'dark' }), p = await c.newPage(), errs = []; p.setDefaultTimeout(8000)
  p.on('console', m => m.type() === 'error' && errs.push(m.text())); p.on('pageerror', e => errs.push(String(e)))
  const t = Date.now(); await p.goto(url); await wait(p)
  await p.screenshot({ path: `${out}/${name}-1.png` })
  try { await steps(p, async n => { await wait(p); await p.screenshot({ path: `${out}/${name}-${n}.png` }) }) } catch (e) { errs.push('STEP ' + e.message.slice(0, 400)) }
  console.log(name, Date.now() - t, 'ms', errs.length ? [...new Set(errs)].slice(0, 6) : 'no errors'); await c.close()
}
module.exports = { run, wait }
if (require.main === module) (async () => {
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
  await Promise.all([
    run(b, 'desk', { viewport: { width: 1400, height: 860 } }, async (p, s) => {
      await p.getByRole('radio', { name: 'Sections' }).click(); await p.getByRole('switch', { name: 'North–south section' }).click()
      await p.getByRole('button', { name: 'East–west' }).click(); await s('sections')
      await p.getByRole('button', { name: 'Switch between' }).click(); await s('light')
    }),
    run(b, 'phone', { ...devices['iPhone 13'], defaultBrowserType: undefined }, async (p, s) => {
      await p.getByRole('button', { name: 'Layers' }).tap(); await s('layers')
      await p.getByRole('button', { name: 'About Land' }).tap(); await s('info')
      await p.getByRole('button', { name: 'Close', exact: true }).tap(); await p.getByRole('button', { name: 'Sections', exact: true }).tap(); await s('sections')
      await p.getByRole('button', { name: 'Draw' }).tap()
      await p.mouse.move(120, 420); await p.mouse.down(); await p.mouse.move(200, 380, { steps: 5 }); await p.mouse.move(290, 330, { steps: 5 }); await p.mouse.up(); await s('drawn')
    }),
  ])
  await b.close()
})()
