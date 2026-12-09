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

## Rules

- 不修改 Hermes 源码；插件能力只走公开插件面。
- 不读取、不打印、不提交任何密钥；key 由用户写入 `$HERMES_HOME/.env`，模型 provider 走框架凭据。
- 状态只写 `$HERMES_HOME/plugin-data/opencode-go-usage/`（或文档写明的缓存目录），不写本仓库。
- 改代码/文档后跑对应测试与 `hermes plugins validate .`；改插件文件后重算 `AGENT-INSTALL.md` 附录 A 哈希。
- **发版红线（2026-12-09）**：任何 `version` bump、`main` 更新、`git push`、公开发布前，必须先听到用户说「走git流程发版」；「开整」「重启好了」「改页面 / 加图表 / 修 bug」都不是授权。未批准只改 `dev` / 工作区并跑测试。
- `CHANGELOG.md` 的 `## [Unreleased]` 记录改动；版本号只在发布时统一 bump。
- 全仓 LF；不提交 `__pycache__/`、`data/`、`.venv/`。

