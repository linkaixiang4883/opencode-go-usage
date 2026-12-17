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
export const queryClient = { invalidateQueries: async (arg) => { globalThis.__invalidated.push(arg) } };
export const STATUSBAR_AREAS = { left: 'statusBar.left', right: 'statusBar.right' };
export const haptic = () => {};
export const host = {
  state: {
    model: { get: () => globalThis.__model ?? 'opencode-go/deepseek-v4.1-flash', subscribe: () => () => {} },
    focusedStoredSessionId: { get: () => globalThis.__session ?? 's1', subscribe: () => () => {} },
    focusedSessionId: { get: () => globalThis.__runtimeSession ?? null, subscribe: () => () => {} }
  }
};
export function usePluginI18n() { return (key) => (globalThis.__i18n && globalThis.__i18n[key]) || key; }
export function useQuery() {
  return { data: globalThis.__usageData, isPending: false, isFetching: false, isError: false };
}
`)
writeModule('react/package.json', JSON.stringify({ name: 'react', type: 'module', main: 'index.js', exports: { '.': './index.js', './jsx-runtime': './jsx-runtime.js' } }))
writeModule('react/index.js', `
const __hooks = []; let __hi = 0;
export function __resetHooks(){ __hi = 0; }
export function useState(v){ const i = __hi++; if (__hooks[i] === undefined) __hooks[i] = v;
  return [__hooks[i], n => { __hooks[i] = typeof n === 'function' ? n(__hooks[i]) : n; }]; }
export function useEffect(fn, deps){ const i = __hi++; const prev = __hooks[i];
  const changed = !prev || !deps || !prev.deps || deps.some((d, k) => d !== prev.deps[k]);
  if (changed) { if (prev && typeof prev.cleanup === 'function') prev.cleanup(); __hooks[i] = { deps, cleanup: fn() }; } }
export function useRef(v){ const i = __hi++; if (__hooks[i] === undefined) __hooks[i] = { current: v }; return __hooks[i]; }
globalThis.__resetHooks = __resetHooks;
export default {};
`)
writeModule('react/jsx-runtime.js', `export function jsx(type, props, key) { return { type, props: props || {}, key }; } export function jsxs(type, props, key) { return { type, props: props || {}, key }; } export const Fragment = 'Fragment';`)
// 先求值 react 桩模块：把 hook 运行时重置函数挂到 globalThis（plugin.js 在 T07 前不 import 'react'）
await import(pathToFileURL(path.join(root, 'node_modules', 'react', 'index.js')).href)

globalThis.__model = 'opencode-go/deepseek-v4.1-flash'
globalThis.__session = 's1'
globalThis.__runtimeSession = 'rt-9'
globalThis.__calls = []
globalThis.__invalidated = []
globalThis.__osCalls = []
globalThis.__intervals = []
globalThis.__timeouts = []
globalThis.__loginStatusQueue = []
globalThis.__gateData = { ok: true, matched: true, provider: 'opencode-go' }
globalThis.__i18n = {
  chipNeedLogin: '需登录',
  odLogin: '登录 OpenDesign',
  odLoginStarting: '登录中…',
  odLoginOpen: '打开浏览器',
  odLoginCopy: '复制验证码',
  odLoginExpired: '登录码已过期，请重新登录',
  odLoginDenied: '审批已取消或被拒绝，请重新登录',
  odLoginHint: '在浏览器里批准该验证码；本面板会自动刷新。',
  odLoginExpiresIn: v => v + ' 后失效',
  odLoginError: 'OpenDesign 登录未完成，请重试',
  errForbidden: '该账号没有查看额度的权限（403）',
  errLoginRequired: '未登录 OpenDesign（或登录已失效）',
  errUnknown: '未知错误'
}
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
  rest: async (p, opts) => {
    globalThis.__calls.push({ p, opts })
    if (p.startsWith('/gate')) return globalThis.__gateData
    if (p.startsWith('/usage')) return globalThis.__usageData
    if (p.startsWith('/opendesign/login/start')) return globalThis.__loginStartPromise || globalThis.__loginStart || { ok: false, error: { kind: 'error' } }
    if (p.startsWith('/opendesign/login/status')) return globalThis.__loginStatusQueue.shift() || null
    return {}
  },
  os: {
    openExternal: async u => { globalThis.__osCalls.push(['open', u]); return true },
    writeClipboard: async t => { globalThis.__osCalls.push(['copy', t]); return true }
  },
  setInterval: (fn, ms) => {
    globalThis.__intervals.push({ fn, ms })
    return () => { globalThis.__intervalStops = (globalThis.__intervalStops || 0) + 1 }
  },
  setTimeout: (fn, ms) => {
    globalThis.__timeouts.push({ fn, ms })
    return () => { globalThis.__timeoutStops = (globalThis.__timeoutStops || 0) + 1 }
  },
  register: c => { registered.push(c); return () => {} },
  onDispose: () => {},
  onEvent: (type, listener) => {
    if (type === 'session.info') globalThis.__onSessionInfo = listener
    return () => { if (globalThis.__onSessionInfo === listener) globalThis.__onSessionInfo = null }
  },
  i18n: { register: () => {}, t: key => (globalThis.__i18n && globalThis.__i18n[key]) || key }
}
mod.default.register(ctx)
await new Promise(r => setTimeout(r, 10))

check('④ 不注册 rail 页面', !registered.some(c => c.area === 'routes'))
check('⑤ 不注册侧栏导航 / 命令面板', !registered.some(c => c.area === 'sidebar.nav' || c.area === 'palette'))

const chip = registered.find(c => c.area === 'statusBar.right' && c.id === 'chip')
check('⑥ 命中套餐时注册状态栏芯片', !!chip, JSON.stringify(registered.map(c => ({ id: c.id, area: c.area }))))

const gateCall = globalThis.__calls.find(c => c.p.startsWith('/gate'))
check('⑥b gate 用 stored 会话 id（focusedStoredSessionId），不用运行时 sid',
      !!gateCall && gateCall.p.includes('session=s1') && !gateCall.p.includes('session=rt-9'),
      gateCall && gateCall.p)

// 兜底：stored 缺失（草稿）时退回流式 id
globalThis.__session = ''
globalThis.__calls.length = 0
const registered0 = []
mod.default.register({ ...ctx, register: c => { registered0.push(c); return () => {} } })
await new Promise(r => setTimeout(r, 10))
const gateCall0 = globalThis.__calls.find(c => c.p.startsWith('/gate'))
check('⑥c stored 缺失时退回 focusedSessionId',
      !!gateCall0 && gateCall0.p.includes('session=rt-9'),
      gateCall0 && gateCall0.p)
globalThis.__session = 's1'

function texts(node, out = []) {
  if (node == null || node === false) return out
  if (Array.isArray(node)) { for (const n of node) texts(n, out); return out }
  if (typeof node === 'string' || typeof node === 'number') { out.push(String(node)); return out }
  if (node.props) texts(node.props.children, out)
  return out
}

function renderPanel(panelChip) {
  globalThis.__resetHooks()
  const el = panelChip.data.menuContent()
  return el && typeof el.type === 'function' ? el.type(el.props) : el
}

function findButton(node, needle) {
  if (!node || node === false) return null
  if (Array.isArray(node)) {
    for (const n of node) { const b = findButton(n, needle); if (b) return b }
    return null
  }
  if (typeof node === 'object' && node.props) {
    if (node.type === 'button' && texts(node.props.children).join(' ').includes(needle)) return node
    return findButton(node.props.children, needle)
  }
  return null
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

// ==== 第二场景：opendesign 未登录（login_required） ====
globalThis.__gateData = { ok: true, matched: true, provider: 'opendesign' }
globalThis.__usageData = {
  ok: false,
  provider: { id: 'opendesign', short: 'OD', display: 'OpenDesign', kind: 'windows' },
  error: { kind: 'login_required', message: 'credential pool empty and no env key' },
  poolSize: 0
}
const registered2 = []
const ctx2 = {
  ...ctx,
  register: c => { registered2.push(c); return () => {} }
}
mod.default.register(ctx2)
await new Promise(r => setTimeout(r, 10))
const chip2 = registered2.find(c => c.area === 'statusBar.right' && c.id === 'chip')
let label2 = ''
let detail2 = ''
if (chip2) {
  const renderEl2 = el => (el && typeof el.type === 'function' ? el.type(el.props) : el)
  label2 = texts(renderEl2(chip2.data.label)).join(' ')
  detail2 = texts(renderEl2(chip2.data.detail)).join(' ')
}
check('⑩ 登录态芯片显示 需登录', detail2.includes('需登录') && label2.includes('OD'), label2 + ' | ' + detail2)

// ==== 第三场景：面板登录按钮 / 设备码 / 打开浏览器与复制 / key.error 文案 ====
globalThis.__usageData = {
  ok: false,
  provider: { id: 'opendesign', short: 'OD', display: 'OpenDesign', kind: 'windows' },
  error: { kind: 'login_required', message: 'credential pool empty and no env key' },
  poolSize: 0
}
const tree11 = renderPanel(chip2)
const text11 = texts(tree11).join(' ')
const loginBtn = findButton(tree11, '登录 OpenDesign')
check('⑪ 登录按钮存在', text11.includes('未登录 OpenDesign') && !!loginBtn, text11)

globalThis.__calls.length = 0
if (loginBtn) await loginBtn.props.onClick()
check('⑫ 点击后 POST /opendesign/login/start',
      globalThis.__calls.some(c => c.p === '/opendesign/login/start' && c.opts && c.opts.method === 'POST'),
      JSON.stringify(globalThis.__calls))

globalThis.__loginStart = {
  ok: true, status: 'pending', userCode: 'ABCD12',
  activationUrl: 'https://open-design.ai/activate?code=ABCD12',
  expiresAt: new Date(Date.now() + 600000).toISOString(), intervalSeconds: 5
}
const tree13 = renderPanel(chip2)
const loginBtn13 = findButton(tree13, '登录 OpenDesign')
if (loginBtn13) await loginBtn13.props.onClick()
const tree13b = renderPanel(chip2)
const text13 = texts(tree13b).join(' ')
check('⑬ 面板显示 6 位码与打开浏览器/复制按钮',
      text13.includes('ABCD12') && text13.includes('打开浏览器') && text13.includes('复制验证码'), text13)

globalThis.__osCalls.length = 0
const openBtn = findButton(tree13b, '打开浏览器')
const copyBtn = findButton(tree13b, '复制验证码')
if (openBtn) await openBtn.props.onClick()
if (copyBtn) await copyBtn.props.onClick()
check('⑭ 打开浏览器调用 ctx.os.openExternal、复制调用 writeClipboard',
      globalThis.__osCalls.some(c => c[0] === 'open' && c[1] === 'https://open-design.ai/activate?code=ABCD12') &&
      globalThis.__osCalls.some(c => c[0] === 'copy' && c[1] === 'ABCD12'),
      JSON.stringify(globalThis.__osCalls))

globalThis.__usageData = {
  ok: true,
  provider: { id: 'opendesign', short: 'OD', display: 'OpenDesign', kind: 'windows' },
  key: { poolStatus: 'ok', fallback: false, error: { kind: 'forbidden', message: 'HTTP 403' } },
  windows: null,
  poolSize: 1
}
const tree15 = renderPanel(chip2)
const text15 = texts(tree15).join(' ')
check('⑮ 错误文案取 key.error（forbidden → 无权限）且无登录按钮',
      text15.includes('该账号没有查看额度的权限（403）') && !findButton(tree15, '登录 OpenDesign'),
      text15)

// ==== 第四场景：状态轮询 ====
globalThis.__usageData = {
  ok: true,
  provider: { id: 'opendesign', short: 'OD', display: 'OpenDesign', kind: 'windows' },
  windows: [
    { id: 'rolling', label: '5h', percent: 42, status: 'ok' },
    { id: 'weekly', label: '7d', percent: 10, status: 'ok' }
  ],
  key: { poolStatus: 'ok', fallback: false },
  poolSize: 1,
  fetchedAt: new Date().toISOString()
}
globalThis.__loginStatusQueue = [{ ok: true, status: 'signed_in' }]
globalThis.__invalidated = []
const lastInterval = globalThis.__intervals[globalThis.__intervals.length - 1]
if (lastInterval) await lastInterval.fn()
const tree16 = renderPanel(chip2)
const text16 = texts(tree16).join(' ')
check('⑯ 轮询 signed_in 后触发用量刷新',
      globalThis.__invalidated.length >= 1 && text16.includes('42%'),
      'inv=' + globalThis.__invalidated.length + ' text=' + text16.slice(0, 80))

globalThis.__usageData = {
  ok: false,
  provider: { id: 'opendesign', short: 'OD', display: 'OpenDesign', kind: 'windows' },
  error: { kind: 'login_required', message: 'credential pool empty and no env key' },
  poolSize: 0
}
globalThis.__intervals = []
// hydrate 会先消耗一条 /login/status（idle 被忽略），轮询再消耗 expired
globalThis.__loginStatusQueue = [{ ok: true, status: 'idle' }, { ok: true, status: 'expired' }]
globalThis.__i18n.odLoginExpired = '登录码已过期，请重新登录'
const tree17 = renderPanel(chip2)
const btn17 = findButton(tree17, '登录 OpenDesign')
if (btn17) await btn17.props.onClick()
renderPanel(chip2)
const cb17 = globalThis.__intervals[globalThis.__intervals.length - 1]
if (cb17) await cb17.fn()
const tree17b = renderPanel(chip2)
const text17 = texts(tree17b).join(' ')
check('⑰ expired 后显示重新登录文案',
      text17.includes('登录码已过期，请重新登录') && !!findButton(tree17b, '登录 OpenDesign'),
      text17)

globalThis.__usageData = {
  ok: false,
  provider: { id: 'opendesign', short: 'OD', display: 'OpenDesign', kind: 'windows' },
  error: { kind: 'login_required', message: 'credential pool empty and no env key' },
  poolSize: 0
}
globalThis.__intervals = []
globalThis.__loginStatusQueue = []
let resolveStart18
globalThis.__loginStartPromise = new Promise(r => { resolveStart18 = r })
const tree18 = renderPanel(chip2)
const btn18 = findButton(tree18, '登录 OpenDesign')
const click18 = btn18 ? btn18.props.onClick() : Promise.resolve()
const tree18b = renderPanel(chip2)
const btn18b = findButton(tree18b, '登录中…')
if (resolveStart18) resolveStart18({ ok: true, status: 'pending', userCode: 'LMNO78', activationUrl: 'https://open-design.ai/activate?code=LMNO78', expiresAt: new Date(Date.now() + 600000).toISOString(), intervalSeconds: 5 })
await click18
const tree18c = renderPanel(chip2)
const text18 = texts(tree18c).join(' ')
check('⑱ 点击后立即显示「登录中…」并禁用按钮，完成后出码',
      !!btn18b && btn18b.props.disabled === true && text18.includes('LMNO78'),
      'disabled=' + (btn18b ? btn18b.props.disabled : 'none') + ' text=' + text18.slice(0, 80))
globalThis.__loginStartPromise = null

// ⑲ start 请求挂死（永不返回）→ 看门狗 20s 后恢复按钮并报错，不能永久禁用
const idleCb = globalThis.__intervals[globalThis.__intervals.length - 1]
globalThis.__loginStatusQueue = [{ ok: true, status: 'idle' }]
if (idleCb) await idleCb.fn() // 轮询到 idle → 清掉 ⑱ 的 login 状态，回到登录按钮
globalThis.__timeouts = []
globalThis.__intervals = []
globalThis.__loginStatusQueue = []
globalThis.__loginStartPromise = new Promise(() => {})
const tree19 = renderPanel(chip2)
const btn19 = findButton(tree19, '登录 OpenDesign')
const click19 = btn19 ? btn19.props.onClick() : Promise.resolve()
renderPanel(chip2)
const t19 = globalThis.__timeouts[globalThis.__timeouts.length - 1]
if (t19) t19.fn()
await click19
const tree19b = renderPanel(chip2)
const text19 = texts(tree19b).join(' ')
check('⑲ start 挂死时看门狗 20s 后恢复按钮并报错',
      !!t19 && t19.ms === 20000 && !!findButton(tree19b, '登录 OpenDesign') && text19.includes('OpenDesign 登录未完成'),
      'ms=' + (t19 ? t19.ms : 'none') + ' text=' + text19.slice(0, 90))
globalThis.__loginStartPromise = null

// ⑳ 重开面板 hydrate 遇到后端已 signed_in → 直接触发用量刷新（不是只认 pending）
globalThis.__usageData = {
  ok: true,
  provider: { id: 'opendesign', short: 'OD', display: 'OpenDesign', kind: 'windows' },
  windows: [{ id: 'rolling', label: '5h', percent: 7, status: 'ok' }],
  key: { poolStatus: 'ok', fallback: false },
  poolSize: 1,
  fetchedAt: new Date().toISOString()
}
renderPanel(chip2) // needsLogin: true → false（制造 deps 变化）
globalThis.__usageData = {
  ok: false,
  provider: { id: 'opendesign', short: 'OD', display: 'OpenDesign', kind: 'windows' },
  error: { kind: 'login_required', message: 'credential pool empty and no env key' },
  poolSize: 0
}
globalThis.__invalidated = []
globalThis.__intervals = []
globalThis.__timeouts = []
globalThis.__loginStatusQueue = [{ ok: true, status: 'signed_in' }]
renderPanel(chip2) // needsLogin: false → true → hydrate 拉 /login/status 得到 signed_in
await new Promise(r => setTimeout(r, 0))
await new Promise(r => setTimeout(r, 0))
check('⑳ hydrate 遇到 signed_in 触发用量刷新', globalThis.__invalidated.length >= 1, 'inv=' + globalThis.__invalidated.length)

// ==== ㉑–㉓ 直播 provider：session.info 事件 → /gate 带 provider= → 重判 ====
check('㉑a 注册时订阅了 session.info 事件', typeof globalThis.__onSessionInfo === 'function')
globalThis.__gateData = { ok: true, matched: true, provider: 'opencode-go', resolvedFrom: 'session_info' }
globalThis.__calls.length = 0
if (globalThis.__onSessionInfo) {
  globalThis.__onSessionInfo({ type: 'session.info', session_id: 'rt-9', payload: { provider: 'opencode-go', model: 'deepseek-v4.1-flash' } })
}
await new Promise(r => setTimeout(r, 10))
const gateEv1 = globalThis.__calls.filter(c => c.p.startsWith('/gate')).pop()
check('㉑b 聚焦会话 session.info(provider=opencode-go) → /gate 带 provider=',
      !!gateEv1 && gateEv1.p.includes('provider=opencode-go'), gateEv1 && gateEv1.p)

globalThis.__gateData = { ok: true, matched: true, provider: 'opendesign', resolvedFrom: 'session_info' }
globalThis.__calls.length = 0
if (globalThis.__onSessionInfo) {
  globalThis.__onSessionInfo({ type: 'session.info', session_id: 'rt-9', payload: { provider: 'opendesign', model: 'deepseek-v4.1-flash-1214' } })
}
await new Promise(r => setTimeout(r, 10))
const gateEv2 = globalThis.__calls.filter(c => c.p.startsWith('/gate')).pop()
check('㉒ 切到 opendesign 的 session.info → /gate 带 provider=opendesign',
      !!gateEv2 && gateEv2.p.includes('provider=opendesign'), gateEv2 && gateEv2.p)

globalThis.__calls.length = 0
if (globalThis.__onSessionInfo) {
  globalThis.__onSessionInfo({ type: 'session.info', session_id: 'other-rt', payload: { provider: 'opendesign' } })
}
await new Promise(r => setTimeout(r, 10))
check('㉓ 非聚焦会话的 session.info 不触发 gate 复核',
      !globalThis.__calls.some(c => c.p.startsWith('/gate')), JSON.stringify(globalThis.__calls))

// ==== ㉔–㉕ 事件换家（芯片真的重注册）+ 乱序旧 revision 帧被忽略 ====
const chipOf = regs => regs.filter(c => c.area === 'statusBar.right' && c.id === 'chip').pop()
const chipLabelOf = c => {
  const el = c && c.data && c.data.label
  return texts(el && typeof el.type === 'function' ? el.type(el.props) : el).join(' ')
}
globalThis.__session = 's1'
globalThis.__runtimeSession = 'rt-9'
// 当前 ctx2 芯片是 OD；发一条 opencode-go 的 session.info → 应切回 Go 芯片
const chipBeforeGo = chipOf(registered2)
globalThis.__gateData = { ok: true, matched: true, provider: 'opencode-go', resolvedFrom: 'session_info' }
globalThis.__usageData = {
  ok: true,
  provider: { id: 'opencode-go', short: 'Go', display: 'OpenCode Go', kind: 'windows' },
  windows: [{ id: 'rolling', label: 'Rolling', percent: 42, status: 'ok' }],
  key: { poolStatus: 'ok', fallback: false },
  poolSize: 1,
  fetchedAt: new Date().toISOString()
}
if (globalThis.__onSessionInfo) {
  globalThis.__onSessionInfo({ type: 'session.info', session_id: 'rt-9', payload: { provider: 'opencode-go', model: 'deepseek-v4.1-flash' } })
}
await new Promise(r => setTimeout(r, 10))
const chipGo = chipOf(registered2)
check('㉔a session.info 换到 opencode-go → 芯片重注册为 Go',
      !!chipGo && chipGo !== chipBeforeGo && chipLabelOf(chipGo).includes('Go'), chipLabelOf(chipGo))

globalThis.__gateData = { ok: true, matched: true, provider: 'opendesign', resolvedFrom: 'session_info' }
globalThis.__usageData = {
  ok: true,
  provider: { id: 'opendesign', short: 'OD', display: 'OpenDesign', kind: 'windows' },
  windows: [{ id: 'rolling', label: '5h', percent: 33, status: 'ok' }],
  key: { poolStatus: 'ok', fallback: false },
  poolSize: 1,
  fetchedAt: new Date().toISOString()
}
if (globalThis.__onSessionInfo) {
  globalThis.__onSessionInfo({ type: 'session.info', session_id: 'rt-9', payload: { provider: 'opendesign', model: 'deepseek-v4.1-flash-1214', revision: 10 } })
}
await new Promise(r => setTimeout(r, 10))
const chipOd = chipOf(registered2)
check('㉔b session.info 换到 opendesign → 芯片重注册为 OD',
      !!chipOd && chipOd !== chipGo && chipLabelOf(chipOd).includes('OD'), chipLabelOf(chipOd))

globalThis.__calls.length = 0
if (globalThis.__onSessionInfo) {
  globalThis.__onSessionInfo({ type: 'session.info', session_id: 'rt-9', payload: { provider: 'opencode-go', model: 'deepseek-v4.1-flash', revision: 9 } })
}
await new Promise(r => setTimeout(r, 10))
check('㉕ 乱序旧 revision（< 已见 10）的 session.info 被忽略',
      !globalThis.__calls.some(c => c.p.startsWith('/gate')), JSON.stringify(globalThis.__calls))

// ==== ㉖ 草稿态（无会话）：用 composer 的 provider（localStorage 持久化副本）兜底 ====
globalThis.__session = ''
globalThis.__runtimeSession = null
globalThis.__model = 'deepseek-v4.1-flash-1214'
const lsStore = {
  'hermes.desktop.composer.provider': 'opendesign',
  'hermes.desktop.composer.model': 'deepseek-v4.1-flash-1214'
}
globalThis.localStorage = {
  get length() { return Object.keys(lsStore).length },
  key: i => Object.keys(lsStore)[i] ?? null,
  getItem: k => (Object.prototype.hasOwnProperty.call(lsStore, k) ? lsStore[k] : null)
}
globalThis.__gateData = { ok: true, matched: true, provider: 'opendesign', resolvedFrom: 'session_info' }
globalThis.__calls.length = 0
mod.default.register({ ...ctx, register: () => () => {} })
await new Promise(r => setTimeout(r, 10))
const gateDraft = globalThis.__calls.filter(c => c.p.startsWith('/gate')).pop()
check('㉖ 草稿态用 composer provider（无 session=，带 provider=opendesign）',
      !!gateDraft && gateDraft.p.includes('provider=opendesign') && !gateDraft.p.includes('session='),
      gateDraft && gateDraft.p)

delete lsStore['hermes.desktop.composer.provider']
globalThis.__calls.length = 0
mod.default.register({ ...ctx, register: () => () => {} })
await new Promise(r => setTimeout(r, 10))
const gateDraft2 = globalThis.__calls.filter(c => c.p.startsWith('/gate')).pop()
check('㉖b 读不到 composer provider → 不传 provider=（交回 /gate 兜底）',
      !!gateDraft2 && !gateDraft2.p.includes('provider='), gateDraft2 && gateDraft2.p)
globalThis.__session = 's1'
globalThis.__runtimeSession = 'rt-9'
globalThis.__model = 'opencode-go/deepseek-v4.1-flash'

const failed = results.filter(r => !r.ok).map(r => r.name)
console.log('')
console.log(failed.length ? 'FAILED: ' + failed.join(', ') : 'DESKTOP: PASS')
process.exit(failed.length ? 1 : 0)
