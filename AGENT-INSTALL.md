# opencode-go-usage 安装指导（写给 agent 执行）

> 你是执行安装的 agent：按 §2 → §3 → §4 顺序执行；§5 每条都要真跑并贴出真实输出。卡住就问用户，不要猜、不要绕过。
> 下文 `$HH` = Hermes 主目录（`HH="$(dirname "$(hermes config path)")"`）；`$VENV` = `$HH/hermes-agent/venv/Scripts/python.exe`（Windows）或 `$HH/hermes-agent/venv/bin/python`（macOS/Linux）。

| 项 | 值 |
|---|---|
| 包版本 | `1.4.4`（sha256 见附录 A） |
| 安装目标 | `<HERMES_HOME>/plugins/opencode-go-usage/`（桌面半由 App 复制到 `desktop-plugins/opencode-go-usage/`，不要手改） |
| 需要人做的事 | 完全重启 Hermes 桌面 App；看状态栏用量芯片 |
| key | OpenCode Go：凭据池或 `OPENCODE_GO_API_KEY`；Command Code：`COMMANDCODE_API_KEY`（别名 `COMMAND_CODE_API_KEY`）；OpenDesign：设备码登录 |
| 数据 | 无插件状态文件；OpenDesign 登录后写 `$HH/.env` 一行 `OPENDESIGN_CONTROL_KEY` |

## 1. 概述

桌面端状态栏的套餐用量芯片：显示 **OpenCode Go**、**Command Code GOAT**、**OpenDesign** 的套餐用量（5 小时 / 周 / 月，或 5 小时 / 7 天窗口）。只有当前模型属于对应服务时才出现，不占侧栏页面。

边界：只调用三家的只读用量端点，不消耗套餐配额、不发遥测、不打印 key；不修改 Hermes 源码。OpenDesign 未登录时芯片显示「需登录」，按面板提示完成设备码登录即可。

## 2. 前置条件

- Hermes `>=0.21.6`（`hermes --version`）。
- 要用 **Hermes 桌面 App**（芯片长在桌面端）。
- 至少一家服务的凭据已配好（见上表）；只配一家时另一家的自检失败属预期。
- 有 `git`（Git 安装用；没有就走 §3 手工复制）。

## 3. 安装

```bash
hermes plugins install linkaixiang4883/opencode-go-usage --enable
```

- 本地源码（仓库根执行）：`hermes plugins install "file://$PWD" --enable`（Windows 用 `file://<盘符>:/<路径>`（`file://` 后保留两斜杠））。
- 离线：复制本目录到 `$HH/plugins/opencode-go-usage/`（排除 `.git` / `data` / `__pycache__`），再执行 `hermes plugins enable opencode-go-usage`。
- 请用户**完全退出并重开**桌面 App（不是只关窗口）；agent 不要替用户杀进程。之后 App 会自动复制桌面半到 `desktop-plugins/` 并加载。

## 4. 使用与门控

芯片只在当前模型 provider 命中以下名字时显示：

- `opencode-go` / `opencode_go` / `opencode-go-sub` → `Go` 芯片
- `commandcode` / `command-code` / `command_code` / `commandcode-goat` → `GOAT` 芯片
- `opendesign` → `OD` 芯片
- 其他（含 `opencode-zen`）→ 隐藏，这是设计如此。

若用户自定义了别的 provider 名字，只能在 `dashboard/plugin_api.py` 的 `ProviderSpec(...).model_providers` 里加名字后重启 App（只加名字，别改别的）。

OpenDesign 登录流程：点芯片 →「登录 OpenDesign」→ 在浏览器批准设备码；成功后把账号级 `OPENDESIGN_CONTROL_KEY` 写入 `$HH/.env`（查用量用，不是聊天模型 key）。

## 5. 验收

### 5.1 后端自检

```bash
"$VENV" "$HH/plugins/opencode-go-usage/tests/test_plugin_api.py"
# 期望结尾：FAILURES: 无 —— 全部通过
node "$HH/plugins/opencode-go-usage/tests/desktop_smoke.mjs" "$HH/plugins/opencode-go-usage/desktop/plugin.js"
# 期望：DESKTOP: PASS
```

没有 key / 只配一家服务时对应段失败是环境问题，不是插件坏了。

### 5.2 注册与落地

```bash
hermes plugins doctor opencode-go-usage
# 期望：manifest: opencode-go-usage 1.4.4 (standalone)；OK: runtime discovery, manifest parsing, import, and registration passed
test -f "$HH/desktop-plugins/opencode-go-usage/plugin.js" && echo True
grep -h "Mounted plugin API routes: /api/plugins/opencode-go-usage/" "$HH"/logs/*.log | tail -1
```

桌面半目录里应有 `.hermes-package.json`（App 自动同步的标记）。

### 5.3 界面确认（让用户看）

- 切到 OpenCode Go 模型 → 状态栏出现 `Go` 芯片；切到 Command Code 模型 → 变成 `GOAT`；再切到 Zen 或别家 → 芯片消失（门控正常）。
- 点芯片能打开面板，看到窗口与重置倒计时；底部「更新于」随刷新变化。
- OpenDesign 模型出现 `OD` 芯片；未登录显示「需登录」，按提示登录后出现 5h/7d 窗口；`grep -c '^OPENDESIGN_CONTROL_KEY=' "$HH/.env"` 应为 1。

## 6. 故障对照

| 现象 | 处理 |
|---|---|
| 芯片完全不出现 | 当前模型 provider 不在注册表（见 §4）；或后端没被导入 / 桌面半没落地 |
| 芯片显示 `Go —` / `GOAT —` | 对应服务的 key 未配置（凭据池或 `.env`） |
| 面板显示 401 | key 无效/已过期；让用户更换，必要时 `hermes auth list opencode-go` |
| 面板显示 403 / 无订阅 | 该 key 没有对应订阅或权限；让用户核对服务端套餐 |
| 面板显示网络错误/超时 | 检查出网/代理（可设 `HTTPS_PROXY` 后重启 App） |
| OpenDesign「需登录」 | 点登录走设备码；核对 `$HH/.env` 有 `OPENDESIGN_CONTROL_KEY` |
| 登录码过期 / 被拒 / 上游 5xx | 重新登录或稍后重试（`/usage` 有 60s 缓存） |
| 更新/重装报文件占用 | 先完全退出桌面 App / gateway 再升级 |
| 桌面半加载报错 | 从本目录重拷 `desktop/plugin.js`，再 Reload desktop plugins |

## 7. 更新 / 卸载

```bash
hermes plugins update opencode-go-usage
hermes plugins disable opencode-go-usage
hermes plugins remove opencode-go-usage
```

必要时让用户重开桌面 App（或 Reload desktop plugins）；无数据需要保留，只提醒 `.env` 那一行 `OPENDESIGN_CONTROL_KEY` 可留可删。

## 8. 红线

1. 不读、不打印、不提交任何 API key / controlKey。
2. 不改 Hermes 源码；不手工改 `desktop-plugins/opencode-go-usage/` 下的派生文件（兜底除外）。
3. 不改插件源码（改了哈希对不上）；不伪造验收输出。

---

## 附录 A：文件清单与校验和

安装完在 `$HH/plugins/opencode-go-usage/` 下应恰好是这 13 个文件（含仓库根 `README.md` / `LICENSE` / `.gitignore` / `.gitattributes`） + 两份文档 `AGENT-INSTALL.md`、`CHANGELOG.md`（文档不参与校验；`__pycache__/` 是运行期产物，可出现）：

| 文件 | 字节 | sha256 |
|---|---|---|
| `plugin.yaml` | 1030 | `2f403989e8b228c25ea7be8dc487a12140ad39c70d12a65a10a8131650acb905` |
| `__init__.py` | 718 | `e80ecf90e5f83917ff4151017a4dfa3634b361afa62860dbf8765f782a8a0258` |
| `dashboard/manifest.json` | 540 | `f6e52e46557baa55fd39e513ab19fd0463efde9dd3ccf73b910600076c1dd36b` |
| `dashboard/plugin_api.py` | 46093 | `92344cd81b105d88b3ab3b2416ed048c509a7f97e5ee9e81ca87d4fa7f79c775` |
| `dashboard/dist/index.js` | 304 | `45685cfc0675ce36620d347ba1a9026a8dd691fdcb52087c5f7671a76fa5a6a6` |
| `desktop/plugin.js` | 35638 | `b3263331cc09257810c80d0305053efeaa3fb4f982637b237e922db834508cca` |
| `tests/test_plugin_api.py` | 38256 | `df4c4422b5856ce4ee4cc9e7c2a49ea1cbc0a8f7ace1bf780abffb139391f908` |
| `tests/desktop_smoke.mjs` | 24785 | `3939d27a8ff2b782d7fbd7ddcfe23558edb87f7e26bd98155bab5c0c77446fb0` |
| `README.md` | 1642 | `3f45bdec2cd916fd2fb83c2451388923cfaa52869555f5169fe96ae73b96533b` |
| `LICENSE` | 1072 | `fabba658a257662ac24e4dcd12ef5aa7fe947b81595098efd6f88242dc730de9` |
| `.gitignore` | 73 | `e1c067a59d37b185cca7a72105cee017f7c201052f07a0b38737eb3892d8b412` |
| `.gitattributes` | 125 | `61aad4d332ad86cf49f25e2bcc9b5b9cac06b5e60115b3b15530a672a68248cd` |
| `AGENTS.md` | 7295 | `378f9f140e4055abb3883fe2aa8533db6a965bcacd6c1834c28927dc3dc257cb` |

自查（可选）：

```bash
cd "$HH/plugins/opencode-go-usage" && find . -type f -not -name 'AGENT-INSTALL.md' -not -name 'CHANGELOG.md' -not -path '*__pycache__*' -print0 | xargs -0 sha256sum | sort
```

---
