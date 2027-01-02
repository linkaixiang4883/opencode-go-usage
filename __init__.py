"""opencode-go-usage —— agent 半（SDK 插件，无工具/钩子）。

本插件的实际功能在另外两个半边：
  · dashboard/plugin_api.py —— 后端路由 /api/plugins/opencode-go-usage/{usage,gate}
  · desktop/plugin.js       —— 桌面状态栏芯片

agent 半只声明空的 `plugin = Plugin()`：让插件在 CLI/网关侧是形态完整的
SDK standalone 插件（`hermes plugins list / enable / disable` 可正确管理、
仪表盘的 Plugins 页主列表可见）。
"""

from __future__ import annotations

from hermes_sdk import Plugin

plugin = Plugin()
