# opencode-go-usage

Hermes Agent 插件。**本目录就是插件根**；本文件位于该仓库的 git 根，Hermes 会在本仓库任意子目录作为 cwd 时自动把它（以及路径上的嵌套 `AGENTS.md`）拼进系统提示词。其他 agent 也可读取本文件。

## Layout

`__init__.py`（no-op 注册）· `dashboard/plugin_api.py`（用量后端 + OpenDesign 设备码登录端点）· `desktop/plugin.js`（桌面芯片 + 登录面板）· `tests/`。

## Commands

```bash
VENV="${HERMES_HOME}/hermes-agent/venv/Scripts/python.exe"
PYTHONPATH= "$VENV" tests/test_plugin_api.py   # 含一次真实网络请求
hermes plugins validate .
```

## 实现要点

- 凭证只从 `auth.json` 池 / env 读；日志只记状态码 / error.kind（不记 key、deviceSecret、userCode）。
- 上游用量轮询 ≥5 分钟；后端有 60s 缓存。
- 桌面半是纯 ESM，`jsx()` 第三参是 key，不是 children；带参 i18n 文案必须是函数。
- `ProviderSpec.no_key_kind`（缺凭据时的 error.kind，opendesign=`login_required`）与 `prefer_dotenv`（opendesign 先读 `.env` 再 `os.environ`，防进程旧值遮住新写入的 key）。

## 文档与技能

- 文档地图：`README.md`（一句话说明 + 安装）· `AGENT-INSTALL.md`（前置核对 → 安装 → 验收 → 故障对照；附录 A 哈希以它为准）· `CHANGELOG.md`（版本变更；dev 期间只写 `## [Unreleased]`）。
- 先加载技能：`opencode-go-usage`（厂商端点 / 凭证池 / 模型门控）+ `hermes-plugin-development`。

## 架构、接口与排障

- **注册表选家**：后端按 `ProviderSpec` 注册表选厂商；`GET /usage?force=&provider=` 的凭证取 `auth.json` 池（按 `pool_provider` 过滤 + 冷却/TTL），池内无 secret 退回 env；超时 15 秒、只跟随同主机重定向；结果缓存 60 秒（内存，不落盘）。
- **模型门控**：`GET /gate?session=&model=&provider=` 四级解析——① 直播 provider（`?provider=`，桌面插件从网关 `session.info` 事件的 `payload.provider` 转发，与桌面模型 pill 同源；`resolvedFrom=session_info`）→ ② 模型前缀（仅认注册表 `model_providers`）→ ③ `state.db` 会话行（**先按同一 `session_key` 下钻到 `started_at` 最新的谱系 tip**——桌面传的 stored id 是谱系根，根行 `model_config.provider` 可能是切换前旧值（v1.0.8 实测：切到 OpenDesign 后根的旧 `opencode-go` 遮住 tip 的 `opendesign`）；tip 解析不出再沿 `parent_session_id` 上溯 ≤16 跳）→ ④ 配置默认 provider。桌面半 `ctx.onEvent('session.info', …)` 把聚焦会话的 provider 传上来（不依赖落库时机；回合中切模型是 deferred，下一回合 `session.info` 才到；忽略 `status` 非 `applied` 与乱序旧 `revision` 帧）；无会话（草稿）时改读 composer provider 的 localStorage 副本 `hermes.desktop.composer.provider`；`session` 传 `host.state.focusedStoredSessionId`（stored 会话 id），仅在没收到事件时兜底——运行时 sid（`host.state.focusedSessionId`，`uuid4().hex[:8]`）不落库；压缩谱系上的 stored id 也可能指向早期行（`model_config.provider` 空、`billing_provider` 是会话初始值），所以不能只靠查库。桌面半订阅当前模型/会话后调 `/gate`，**命中才**注册芯片，5 分钟轮询用量。
- **排障**：芯片不显示先调 `/gate` 看 `matched` / `resolvedFrom`（Zen 等 provider 故意隐藏）；显示 `no_key` 查凭证池与 `.env` 的 `OPENCODE_GO_API_KEY` / `COMMANDCODE_API_KEY`。GOAT 月窗可能缺席：套餐查不到或订阅接口失败时只显示 5h/周，未开始的窗口没有重置倒计时。
- **OpenDesign（第三家，账号级 controlKey）**：`GET /usage?provider=opendesign` 用 controlKey 调控制面 `https://amr-api.open-design.ai/api/v1`：`workspaces/current` → `workspaces/{id}/billing/preflight`（`codingPlan.windows[]` 归一成 `rolling` 5h / `weekly` 7d；`eligible=false` → `no_plan`；401→`login_required`、403→`forbidden`、404→`workspace_missing`、5xx→`upstream`）。
- **设备码登录**：`POST /opendesign/login/start` 创建 `cli/device-authorizations`（有在途且未过期 → 一律复用；无在途 5s 冷却 `rate_limited`；只有成功才更新冷却时间）；`GET /opendesign/login/status`（`force=1` 可绕节流）按上游 `pollIntervalSeconds` 轮询 token 端点，批准后把 `controlKey` 写入 `$HERMES_HOME/.env` 的 `OPENDESIGN_CONTROL_KEY`（`save_env_value` + `env_write_refusal` 预检 + 写后读回校验；被拒回 `internal` 且不清在途）并清 60s 缓存。对外只回白名单字段（`status/userCode/activationUrl/expiresAt/intervalSeconds`），绝不含 `deviceSecret`/`controlKey`。
- **排障补充**：芯片显示 `需登录` 查 `.env` 有无 `OPENDESIGN_CONTROL_KEY` 或控制面 401；`403 / no_plan / no_workspace / upstream` 看面板文案；登录码过期/被拒清在途并回到登录按钮；`.env` 写不进显示 `odLoginError`。激活页 `open-design.ai/cloud/cli/activate?...` 首次打开可能因网络/上游慢而长时间空白（不是浏览器特定，Chrome 实测可正常登录）；登录期间面板要开着（切走窗口会卸载、轮询停），重开面板走 hydrate，`signed_in` 同样立即刷新用量。
- 端点契约、凭证池跟随规则与新增厂商方法见技能 `opencode-go-usage`，本节不抄第二份。

- **并发边界**：后端是 async 路由内同步 `urllib`（单次超时 15 秒，commandcode 最坏约 30 秒），靠 60 秒缓存摊薄，别加并发重活；登录态机（`_LOGIN`/`_LOGIN_LAST_CREATE`）由 `_LOGIN_LOCK` 串行化，`.env` 写入在锁内同步完成并读回校验；桌面芯片用 `host.state.*.subscribe` + 竞态令牌，5 分钟轮询、切模型后 1500/4000 ms 复核，未命中不注册芯片；面板用 `ctx.setInterval` 轮询 status（signed_in → `forceNext` + `invalidateQueries`），依赖只有 `loginKey`。

## Rules

通道锁定：所有改动（含有关联 issue 的）一律走本地开发流程（§3），不开 PR、不建 worktree；唯一例外站主当次明说开 PR。

- 不修改 Hermes 源码；插件能力只走公开插件面。
- 不读取、不打印、不提交任何密钥；模型 key 由用户写入 `$HERMES_HOME/.env`，模型 provider 走框架凭据；OpenDesign controlKey 仅在用户浏览器批准设备码后由后端写同一 `.env` 的 `OPENDESIGN_CONTROL_KEY`（agent/核对脚本只数行数、不回显值）。
- 无插件状态文件：用量与登录在途状态都在后端内存；唯一落盘副作用是上述 `.env` 一行；凭证 key 面仍只从 `auth.json` 池 / env 读，不写本仓库。
- 改代码/文档后跑对应测试与 `hermes plugins validate .`；改插件文件后重算 `AGENT-INSTALL.md` 附录 A 哈希。
- **Git 流程铁律（本仓写死；与 `git-workflow` 技能示例冲突时以本条为准）**：稳定分支 `main`、开发分支 `dev`（**仅本地，永不 push**，远端永远只有 `main`）；日常改动只提交 `dev`，`dev` 领先 `main` 是未发版正常状态；**不开 PR、不用 worktree、不打任何 tag、不改名/删除分支**（技能示例里的 PR/annotated tag/push tag/`develop` 占位名对本仓一律不执行）。发版唯一触发是用户原话「走git流程发版」（「发版吧」不算，先请用户说口令）→ `merge --squash dev` 到 `main` 一个 release 提交（五处版本 + CHANGELOG 转正 + 哈希重算）→ `git diff dev --stat` 验空 → `dev reset --hard main` → 只推 `origin main` 并 `ls-remote` 对账。完整编号步骤见主仓 `hermes-plugins` 的 `AGENTS.md` §4.0 / §7.4；不要提议切换流程，不要把技能示例步骤抄成本仓规则。
- **发版红线（2026-12-09）**：任何 `version` bump、`main` 更新、`git push`、公开发布前，必须先听到用户说「走git流程发版」；「开整」「重启好了」「改页面 / 加图表 / 修 bug」都不是授权。未批准只改 `dev` / 工作区并跑测试。
- `CHANGELOG.md` 的 `## [Unreleased]` 记录改动；版本号只在发布时统一 bump。
- 全仓 LF；不提交 `__pycache__/`、`data/`、`.venv/`。

