# opencode-go-usage

Hermes Agent 插件：OpenCode Go / Command Code GOAT 套餐用量桌面状态栏

## 安装

```bash
hermes plugins install linkaixiang4883/opencode-go-usage --enable
```

- 要求 Hermes `>=0.21.6`。
- 本仓库根目录就是插件；安装时不要再带子目录。
- 安装后按插件类型重启承载进程（dashboard / gateway / 桌面 App），详见安装文档。
- 从本地源码安装：`hermes plugins install "file://C:/path/to/opencode-go-usage" --enable`（Windows 上 `file://` 必须两斜杠）。

## 文档

- [AGENT-INSTALL.md](AGENT-INSTALL.md)：完整安装、依赖与验收步骤
- [CHANGELOG.md](CHANGELOG.md)：版本变更

## 版本

当前 `1.3.1`。状态数据写在 `$HERMES_HOME/plugin-data/opencode-go-usage/`，不写插件目录。
