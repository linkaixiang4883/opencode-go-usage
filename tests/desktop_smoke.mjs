/* opencode-go-usage 桌面半冒烟：桩 SDK → 真 ESM 装载 → 注册 → 渲染状态栏芯片。
 * 跑法：node tests/desktop_smoke.mjs desktop/plugin.js
 * 期望末行：DESKTOP: PASS
 *
 * 本插件没有 rail 页面：桌面半只注册 statusbar 芯片，未命中编码套餐时芯片不注册。
 */
import { mkdtempSync, mkdirSync, writeFileSync, copyFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const srcFile = path.resolve(process.argv[2] || 'desktop/plugin.js')
const results = []
const check = (name, cond, detail = '') => {
  results.push({ name, ok: !!cond })
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`)
}

const root = mkdtempSync(path.join(tmpdir(), 'oc-desktop-'))
function writeModule(file, code) {
  const full = path.join(root, 'node_modules', file)
  mkdirSync(path.dirname(full), { recursive: true })
  writeFileSync(full, code, 'utf8')
}

writeModule('@hermes/plugin-sdk/package.json', JSON.stringify({ name: '@hermes/plugin-sdk', type: 'module', main: 'index.js', exports: { '.': './index.js' } }))
writeModule('@hermes/plugin-sdk/index.js', `
export const queryClient = { invalidateQueries: async () => {} };
export const STATUSBAR_AREAS = { left: 'statusBar.left', right: 'statusBar.right' };
export const haptic = () => {};
export const host = {
  state: {
    model: { get: () => 'opencode-go/deepseek-v4.1-flash', subscribe: () => () => {} },
    focusedStoredSessionId: { get: () => 's1', subscribe: () => () => {} }
  }
};
export function usePluginI18n() { return (key) => key; }
export function useQuery() {
  return { data: globalThis.__usageData, isPending: false, isFetching: false, isError: false };
}
`)
writeModule('react/package.json', JSON.stringify({ name: 'react', type: 'module', main: 'index.js', exports: { '.': './index.js', './jsx-runtime': './jsx-runtime.js' } }))
writeModule('react/index.js', `export function useState(v){ return [v, () => {}]; } export default {};`)
writeModule('react/jsx-runtime.js', `export function jsx(type, props, key) { return { type, props: props || {}, key }; } export function jsxs(type, props, key) { return { type, props: props || {}, key }; } export const Fragment = 'Fragment';`)

globalThis.__usageData = {
  ok: true,
  provider: { id: 'opencode-go', short: 'Go', display: 'OpenCode Go', kind: 'windows' },
  windows: [
    { id: 'rolling', label: 'Rolling', percent: 42, status: 'ok', resetsAt: new Date(Date.now() + 3600e3).toISOString() },
    { id: 'weekly', label: 'Weekly', percent: 18, status: 'ok' }
  ],
  key: { poolStatus: 'ok', fallback: false },
  poolSize: 1,
  fetchedAt: new Date().toISOString()
}

const target = path.join(root, 'plugin.mjs')
copyFileSync(srcFile, target)
const mod = await import(pathToFileURL(target).href)
check('① 默认导出存在', !!mod.default)
check('② id = opencode-go-usage', mod.default && mod.default.id === 'opencode-go-usage', mod.default && mod.default.id)
check('③ register 是函数', mod.default && typeof mod.default.register === 'function')

const registered = []
const ctx = {
  rest: async (p) => {
    if (p.startsWith('/gate')) return { ok: true, matched: true, provider: 'opencode-go' }
    if (p.startsWith('/usage')) return globalThis.__usageData
    return {}
  },
  register: (c) => { registered.push(c); return () => {} },
  onDispose: () => {},
  i18n: { register: () => {}, t: (key) => key }
}
mod.default.register(ctx)
await new Promise(r => setTimeout(r, 10))

check('④ 不注册 rail 页面', !registered.some(c => c.area === 'routes'))
check('⑤ 不注册侧栏导航 / 命令面板', !registered.some(c => c.area === 'sidebar.nav' || c.area === 'palette'))

const chip = registered.find(c => c.area === 'statusBar.right' && c.id === 'chip')
check('⑥ 命中套餐时注册状态栏芯片', !!chip, JSON.stringify(registered.map(c => ({ id: c.id, area: c.area }))))

function texts(node, out = []) {
  if (node == null || node === false) return out
  if (Array.isArray(node)) { for (const n of node) texts(n, out); return out }
  if (typeof node === 'string' || typeof node === 'number') { out.push(String(node)); return out }
  if (node.props) texts(node.props.children, out)
  return out
}

let label = ''
let detail = ''
if (chip) {
  const renderEl = el => (el && typeof el.type === 'function' ? el.type(el.props) : el)
  label = texts(renderEl(chip.data.label)).join(' ')
  detail = texts(renderEl(chip.data.detail)).join(' ')
}
check('⑦ 芯片前缀显示 provider.short', label.includes('Go'), label)
check('⑧ 芯片数值显示最紧张窗口', detail.includes('42%') && detail.includes('█'), detail)
check('⑨ 芯片带详情菜单', !!(chip && typeof chip.data.menuContent === 'function'))

const failed = results.filter(r => !r.ok).map(r => r.name)
console.log('')
console.log(failed.length ? 'FAILED: ' + failed.join(', ') : 'DESKTOP: PASS')
process.exit(failed.length ? 1 : 0)
