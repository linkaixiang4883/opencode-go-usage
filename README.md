# opencode-go-usage

[![Hermes](https://img.shields.io/badge/Hermes-%E2%89%A5%201.1.0-6e56cf?style=flat-square)](https://github.com/NousResearch/hermes-agent)
![version](https://img.shields.io/badge/version-1.5.0-2f81f7?style=flat-square)
![license](https://img.shields.io/badge/license-MIT-3fb950?style=flat-square)

桌面端状态栏的套餐用量芯片：显示 **OpenCode Go**、**Command Code GOAT**、**OpenDesign** 的套餐用量（5 小时 / 周 / 月，或 5 小时 / 7 天窗口）。按当前会话/模型或配置默认 provider 判定，命中这三家服务时出现，不占侧栏页面。

## 安装

```bash
hermes plugins install linkaixiang4883/opencode-go-usage --enable
```

要求 Hermes `>=1.1.0`，并且要在 **Hermes 桌面 App** 里使用（芯片显示在桌面端状态栏）。

## 使用

- 状态栏芯片显示当前套餐的用量进度；点开可看各窗口明细。
- 按当前会话的模型 / provider 或配置默认 provider 判定是否显示（无法判定会话时用配置默认兜底）。
- OpenCode Go / Command Code 的 key 走 Hermes 凭据池（`hermes auth add opencode-go`），或写进 `$HERMES_HOME/.env` 的 `OPENCODE_GO_API_KEY` / `COMMANDCODE_API_KEY`。
- OpenDesign 未登录时芯片显示「需登录」：点面板里的登录，按提示到浏览器批准设备码即可。

## 登录与数据

OpenDesign 设备码登录成功后，插件会把账号级 `OPENDESIGN_CONTROL_KEY` 写入 `$HERMES_HOME/.env`（这是查用量用的控制面 key，不是聊天模型的 API key）。其余用量与登录状态只在内存中缓存；不写插件安装目录。

## 文档

- [AGENT-INSTALL.md](AGENT-INSTALL.md)：安装、依赖与验收
- [CHANGELOG.md](CHANGELOG.md)：版本变更
