# Changelog — opencode-go-usage

本文件记录该插件的所有重要变更。格式参照 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，
版本号遵循 [SemVer](https://semver.org/lang/zh-CN/)；**版本真源是 `plugin.yaml` 的 `version`**，本文件与它同步。
小节标题保持英文（Added / Changed / Fixed / Removed / Security），条目用中文。

## [1.5.0] - 2027-01-02

### Changed

- 迁移到 Python 插件 SDK（`hermes_sdk.Plugin()`，agent 半仍无工具/钩子）；`requires_hermes` 抬到 `>=1.1.0`。

## [1.4.4] - 2027-01-02

### Changed

- 文档：README / AGENTS / AGENT-INSTALL 精简为可执行 / 用户视角说明（徽章、脱敏、去重复）。

### Added

- 添加 MIT 许可证：仓库根 `LICENSE`，`plugin.yaml` 增加 `license: MIT`。

## [1.4.3] - 2026-12-20

### Fixed

- 压缩分叉后的会话 id 让 `/gate` 读回过期 provider（切到 OpenDesign 模型仍显示 Go 芯片）：桌面传的 stored id 是**谱系根**（`session_key = agent:<profile>:<platform>:<chat>:<根 id>`），根行是旧压缩段、`model_config.provider` 仍是切换前的 `opencode-go`，新段（tip）才是 `opendesign`。`_session_provider` 改为先按同一 `session_key` 取 `started_at` 最新的 tip 行解析，tip 解析不出再沿 `parent_session_id` 上溯（原上溯保留）；Hermes v1.0.8 实测（root `local-4aa91…` → `opencode-go`，tip `f8918889…` → `opendesign`）。

## [1.4.2] - 2026-12-17

### Changed

- 芯片门控改用**直播 provider**：桌面插件经 `ctx.onEvent('session.info', …)` 监听网关事件流，把聚焦会话的 `payload.provider` 作为 `/gate?provider=` 传上去（与桌面模型 pill 同源，回合提交后到）；`/gate` 解析顺序变为 ① 直播 provider（`resolvedFrom=session_info`）② model 前缀 ③ `state.db` 会话行 ④ 配置默认。`state.db` 查询（`session=focusedStoredSessionId`）只留作未收到事件时的兜底——压缩谱系上行/落库时机导致的判错不再影响芯片。
- 审核后加固：忽略 `status` 非 `applied` 的 `session.info` 帧与乱序旧 `revision`（对齐桌面 `resolveSessionInfoModelPatch` 的围栏）；有直播值时 `model` 用事件自带的（不再用可能属于别的会话的 `host.state.model`）；`liveProviders` 条目上限 200（FIFO 淘汰）；`liveGateProvider` 只在 `/gate` 成功后记（后端短时不可达后同值事件仍能重试）。注意回合中切模型是 deferred（`pending_model_switch`，网关下一回合提交时才推 `session.info`），芯片在那时跟家，不是点选瞬间。
- 草稿态（还没建会话）也能跟家：SDK 的 `host.state` 没暴露 `$currentProvider`，桌面插件在无会话时读它存在 `localStorage` 的副本（`hermes.desktop.composer.provider` / `.model`，与模型 pill 同源）作为 `/gate?provider=`——修「空会话选了 OpenDesign 模型，芯片却落回配置默认 opencode-go」的问题；读不到时不传 `provider`，走原来的 `/gate` 兜底。

## [1.4.1] - 2026-12-17

### Fixed

- 切到 OpenDesign 模型后芯片仍停在 OpenCode Go：`/gate` 的 `session` 必须是 **stored 会话 id**（`host.state.focusedStoredSessionId`，会话列表那一行的 id = `state.db` 的会话行，`/model` 切换会更新该行的 `model_config.provider`）。`host.state.focusedSessionId` 是运行时会话 sid（`uuid4().hex[:8]` 的进程内临时值，不落 `state.db`）→ gate 查不到行就掉回配置默认 provider（本机 `opencode-go`），于是切到 OpenDesign 仍显示 Go 芯片。Hermes v1.0.6 实测；此前把 `session` 改成运行时 id 的「修复」只是靠配置默认兜底看起来对，已纠正为 stored 优先、缺失（草稿）才退回运行时 id。

## [1.4.0] - 2026-12-16

### Added

- 桌面状态栏芯片新增第三家 OpenDesign：后端在 `PROVIDERS` 注册 `opendesign`，读控制面 `amr-api.open-design.ai` 的 `workspaces/current` + `billing/preflight`（归一成 5h/7d 窗口），模型门控 `opendesign`；未登录/登录失效时芯片显示「需登录」。
- 新增 `POST /opendesign/login/start`、`GET /opendesign/login/status` 设备码登录端点与面板「登录 OpenDesign」按钮（6 位码 + 打开浏览器 + 复制验证码，批准后自动刷新用量）。
- 新增错误 kind：`login_required` / `forbidden` / `workspace_missing` / `no_plan` / `no_workspace` / `upstream` / `rate_limited` / `internal`。

### Changed

- `ProviderSpec` 新增 `no_key_kind`、`prefer_dotenv` 字段（默认值保持旧语义）。
- OpenDesign 的 controlKey 经公开 API `save_env_value` 写入 `$HERMES_HOME/.env` 的 `OPENDESIGN_CONTROL_KEY`（兼容读 `VELA_CONTROL_KEY`）并清用量缓存。
- 桌面面板 `!ready` 分支改从 `key.error || error` 取错误对象（修复 403/no_plan 等非登录错误显示 Unknown error）。
- 设备码登录请求的 `cliVersion` 改为 `hermes-agent-plugin/<版本>`（原 `opencode-go-usage/<版本>`），并给登录 start / 状态迁移（signed_in / expired / denied / 落盘失败）补日志（不记 userCode/密钥）。
- 面板「登录 OpenDesign」点击后显示「登录中…」并禁用按钮（等待 start 响应期间的反馈），20 秒看门狗超时后恢复按钮并提示失败（避免请求挂死时按钮永久禁用）。
- 修复登录成功后不自动刷新：重开面板的 hydrate 分支原先只认 `pending` 状态，遇到后端已 `signed_in` 会忽略（要等 60s 缓存过期再手动点一下才拉到用量）；现在 hydrate 与轮询共用同一套状态处理，`signed_in` 立即 `forceNext` + 失效用量查询。

## [1.3.3] - 2026-12-13

### Fixed

- 文档：AGENTS 新增「架构、接口与排障」节收纳注册表与模型门控语义，并补并发边界行。

- 文档：纠正状态落点说明（无插件状态文件，用量走后端内存缓存），AGENTS 补文档地图与技能指针。

## [1.3.2] - 2026-12-09

### Fixed

- `dashboard/manifest.json` 的版本对齐已发布的 `plugin.yaml` 1.3.1（原仍写 1.3.0）。

## [1.3.1] - 2026-12-09

### Removed
- 撤销 1.3.0 的 rail「用量」页与 `ROUTES_AREA` / `SIDEBAR_NAV_AREA` / `PALETTE_AREA` 入口；桌面半只保留状态栏芯片。编码套餐用量原本就是底部状态标，不应单独占一个 rail 页面。

### Changed
- `tests/desktop_smoke.mjs` 改为断言「只注册 statusbar 芯片、不注册 rail 页面」，并校验芯片前缀/数值/详情菜单。

## [1.3.0] - 2026-12-09

### Fixed
- 单测放宽 GOAT 重置时间断言：未开始（`percent=0`）的窗口上游不给 `resetsAt`，只对 `percent>0` 的窗口要求 ISO 8601。
- 说明书：版本门改为 `>=0.21.6`（原写 `>=0.21`，低版本会被「干净跳过」）；删掉不存在的 `hermes model list` 命令；GOAT 套餐价改为 `$70/月`。
- 说明书：写准「GOAT 月窗可能缺席」「未开始的窗口没有重置倒计时」的口径。

### Changed
- 附录 A 按当前文件重算 `tests/test_plugin_api.py` 的字节数与 sha256。

### Added
- **桌面 rail「用量」页（1.3.1 已撤销）**：1.3.0 曾错误假设 1.0 默认不显示插件 statusbar；实际 1.0 仍显示底部芯片。rail 页与 `ROUTES_AREA` / `SIDEBAR_NAV_AREA` / `PALETTE_AREA` 入口属误加，1.3.1 已删除，只保留 classic statusbar 芯片。
- 新增桌面半 `tests/desktop_smoke.mjs`（注册 + 页面渲染）。
- 新增本 `CHANGELOG.md`。

## [1.2.2] - 2026-11-11

### Changed
- 冷却 TTL 对齐 Hermes 0.23.1：`failure_reason=billing_unverified` 且非 402 时一律短冷却（60s）。
- `plugin.yaml` 补记依赖面实测结论，并记录 v0.23.1 复核结果。
- 全仓 LF 规则落地；`dashboard/manifest.json` 版本号升到 1.2.2，附录 A 按 LF 重算。

### Added
- 单测新增两条 TTL 断言（`billing_unverified` 402 / 非 402）。

## [1.2.1] - 2026-10-17

### Added
- 本仓首个入库版本：桌面状态栏芯片 + 只读后端（提供商注册表版），支持 `opencode-go` 与 `commandcode-goat`。
- 模型门控 `/gate` 三级解析：模型串前缀（仅认注册表内 provider）→ `state.db` 会话行（沿 `parent_session_id` 上溯压缩链）→ `config.yaml` 默认 provider。
- 多 key 跟随 Hermes 凭证池轮换：401/403 顺延下一把；冷却 TTL 与 `agent/credential_pool.py` 对齐。
- `AGENT-INSTALL.md` 安装说明书与附录 A 文件校验和。
