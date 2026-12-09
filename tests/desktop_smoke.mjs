/* opencode-go-usage 桌面半冒烟：桩 SDK → 真 ESM 装载 → 注册 → 渲染 rail 页面。
 * 跑法：node tests/desktop_smoke.mjs desktop/plugin.js
 * 期望末行：DESKTOP: PASS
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
export const invalidates = [];
export const queryClient = { invalidateQueries: async (arg) => { invalidates.push(arg); } };
export const ROUTES_AREA = 'routes';
export const SIDEBAR_NAV_AREA = 'sidebar.nav';
export const PALETTE_AREA = 'palette';
export const STATUSBAR_AREAS = { left: 'statusBar.left', right: 'statusBar.right' };
export const haptic = () => {};
export const Badge = (props) => ({ type: 'span', props: props || {} });
export const Button = (props) => ({ type: 'button', props: props || {} });
export const EmptyState = (props) => ({ type: 'div', props: { ...(props || {}), 'data-empty': true } });
export const ErrorState = (props) => ({ type: 'div', props: { ...(props || {}), 'data-error': true } });
export const host = {
  navigate: (p) => { globalThis.__nav = p; },
  state: {
    model: { get: () => 'opencode-go/deepseek-v4.1-flash', subscribe: () => () => {} },
    focusedStoredSessionId: { get: () => 's1', subscribe: () => () => {} }
  }
};
export function usePluginI18n() { return (key) => key; }
export function useQuery(opts) {
  if (opts && typeof opts.queryFn === 'function') {
    try { const p = opts.queryFn(); if (p && typeof p.catch === 'function') p.catch(() => {}); } catch {}
  }
  return { data: globalThis.__usageData, isPending: false, isFetching: false, isError: false };
}
`)
writeModule('react/package.json', JSON.stringify({ name: 'react', type: 'module', main: 'index.js', exports: { '.': './index.js', './jsx-runtime': './jsx-runtime.js' } }))
writeModule('react/index.js', `export function useState(v){ return [v, () => {}]; } export default {};`)
writeModule('react/jsx-runtime.js', `export function jsx(type, props, key) { return { type, props: props || {}, key }; } export function jsxs(type, props, key) { return { type, props: props || {}, key }; } export const Fragment = 'Fragment';`)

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
await new Promise(r => setTimeout(r, 0))

const route = registered.find(c => c.area === 'routes')
const nav = registered.find(c => c.area === 'sidebar.nav')
const palette = registered.find(c => c.area === 'palette')
check('④ 注册 rail 页面 /opencode-go-usage', !!(route && route.data && route.data.path === '/opencode-go-usage' && typeof route.render === 'function'), JSON.stringify(route && route.data))
check('⑤ 注册侧栏导航', !!(nav && nav.data && nav.data.path === '/opencode-go-usage' && nav.data.label === 'pageNav'), JSON.stringify(nav && nav.data))
check('⑥ 注册 ⌘K 命令', !!(palette && palette.data && typeof palette.data.run === 'function'))

globalThis.__usageData = {
  ok: true,
  provider: { id: 'opencode-go', short: 'Go', display: 'OpenCode Go', kind: 'windows' },
  windows: [{ id: 'rolling', label: 'Rolling', percent: 42, status: 'ok', resetsAt: new Date(Date.now() + 3600e3).toISOString() }],
  key: { poolStatus: 'ok', fallback: false },
  poolSize: 1,
  fetchedAt: new Date().toISOString()
}
let tree
try {
  tree = route.render()
  if (tree && typeof tree.type === 'function') tree = tree.type(tree.props)
} catch (e) {
  check('⑦ 页面渲染不抛异常', false, String((e && e.stack) || e))
}
check('⑦ 页面渲染不抛异常', !!tree)
function texts(node, out = []) {
  if (node == null || node === false) return out
  if (Array.isArray(node)) { for (const n of node) texts(n, out); return out }
  if (typeof node === 'string' || typeof node === 'number') { out.push(String(node)); return out }
  if (node.props) texts(node.props.children, out)
  return out
}
const page = texts(tree).join(' ')
check('⑧ 页面有标题与窗口数据', page.includes('pageTitle') && page.includes('Rolling') && page.includes('42%'), page.slice(0, 160))
const failed = results.filter(r => !r.ok).map(r => r.name)
console.log('')
console.log(failed.length ? 'FAILED: ' + failed.join(', ') : 'DESKTOP: PASS')
process.exit(failed.length ? 1 : 0)
