# opencode-go-usage

Hermes Agent 插件。**本目录就是插件根**；本文件位于该仓库的 git 根，Hermes 会在本仓库任意子目录作为 cwd 时自动把它（以及路径上的嵌套 `AGENTS.md`）拼进系统提示词。其他 agent 也可读取本文件。

## Layout

`__init__.py`（no-op 注册）· `dashboard/plugin_api.py`（用量后端）· `desktop/plugin.js`（桌面芯片）· `tests/`。

## Commands

```bash
VENV="${HERMES_HOME}/hermes-agent/venv/Scripts/python.exe"
PYTHONPATH= "$VENV" tests/test_plugin_api.py   # 含一次真实网络请求
hermes plugins validate .
```

## 实现要点

- 凭证只从 `auth.json` 池 / env 读；日志只记状态码。
- 上游用量轮询 ≥5 分钟；后端有 60s 缓存。
- 桌面半是纯 ESM，`jsx()` 第三参是 key，不是 children。

## 文档与技能

- 文档地图：`README.md`（一句话说明 + 安装）· `AGENT-INSTALL.md`（前置核对 → 安装 → 验收 → 故障对照；附录 A 哈希以它为准）· `CHANGELOG.md`（版本变更；dev 期间只写 `## [Unreleased]`）。
- 先加载技能：`opencode-go-usage`（厂商端点 / 凭证池 / 模型门控）+ `hermes-plugin-development`。

## 架构、接口与排障

- **注册表选家**：后端按 `ProviderSpec` 注册表选厂商；`GET /usage?force=&provider=` 的凭证取 `auth.json` 池（按 `pool_provider` 过滤 + 冷却/TTL），池内无 secret 退回 env；超时 15 秒、只跟随同主机重定向；结果缓存 60 秒（内存，不落盘）。
- **模型门控**：`GET /gate?session=&model=` 三级解析——模型前缀（仅认注册表 `model_providers`）→ `state.db` 会话行（解析不出沿 `parent_session_id` 上溯 ≤16 跳）→ 配置默认 provider。桌面半订阅当前模型/会话后调 `/gate`，**命中才**注册芯片，5 分钟轮询用量。
- **排障**：芯片不显示先调 `/gate` 看 `matched` / `resolvedFrom`（Zen 等 provider 故意隐藏）；显示 `no_key` 查凭证池与 `.env` 的 `OPENCODE_GO_API_KEY` / `COMMANDCODE_API_KEY`。GOAT 月窗可能缺席：套餐查不到或订阅接口失败时只显示 5h/周，未开始的窗口没有重置倒计时。
- 端点契约、凭证池跟随规则与新增厂商方法见技能 `opencode-go-usage`，本节不抄第二份。

- **并发边界**：后端是 async 路由内同步 `urllib`（单次超时 15 秒，commandcode 最坏约 30 秒），靠 60 秒缓存摊薄，别加并发重活；桌面芯片用 `host.state.*.subscribe` + 竞态令牌，5 分钟轮询、切模型后 1500/4000 ms 复核，未命中不注册芯片。

## Rules

- 不修改 Hermes 源码；插件能力只走公开插件面。
- 不读取、不打印、不提交任何密钥；key 由用户写入 `$HERMES_HOME/.env`，模型 provider 走框架凭据。
- 无插件状态文件：用量结果只走后端 60s 内存缓存，不落盘；凭证只从 `auth.json` 池 / env 读，不写本仓库。
- 改代码/文档后跑对应测试与 `hermes plugins validate .`；改插件文件后重算 `AGENT-INSTALL.md` 附录 A 哈希。
- **发版红线（2026-12-09）**：任何 `version` bump、`main` 更新、`git push`、公开发布前，必须先听到用户说「走git流程发版」；「开整」「重启好了」「改页面 / 加图表 / 修 bug」都不是授权。未批准只改 `dev` / 工作区并跑测试。
- `CHANGELOG.md` 的 `## [Unreleased]` 记录改动；版本号只在发布时统一 bump。
- 全仓 LF；不提交 `__pycache__/`、`data/`、`.venv/`。

