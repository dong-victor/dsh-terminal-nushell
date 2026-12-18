# @dong-victor/dsh-terminal-nushell

独立 DSH 插件，不依赖 `dsh-better-sidebar`：

1. **自动在终端 Shell 下拉选择中显示 `nu`（Nushell）**：宿主侧注入 `ctx.terminalController`，自动追加 `nu` 及常见本地安装路径到 `shellCandidates`（支持自定义 `nuPath`，卸载时自动清理，不覆盖其他配置）。
2. **完整移植 `@dong-victor/dsh-better-sidebar-terminal-plus` 的快捷键复制粘贴**：
   - `Ctrl/Cmd+C` 有选区时复制（不向 shell 发送 SIGINT）；无选区时放行给 shell（发送 `0x03` SIGINT）。
   - `Ctrl/Cmd+Shift+C` 复制选区并拦截浏览器默认行为（避免触发 DevTools 元素选择器）。
   - `Ctrl/Cmd+V` 交由浏览器原生 paste 事件送入 xterm，保留 bracketed paste，且在纯 HTTP 环境下同样可用。
3. **保留原生终端样式与 Nerd Font 字体回退**：完全复用原生引导卡片与终端样式，跟随 DSH 主题与字体设置，并内置常见 Nerd Font 回退栈以正确渲染 Powerline / Starship 提示符图标。

## 安装

### 通过 DSH 桌面端 / Web 插件市场

在插件管理中搜索并安装 `@dong-victor/dsh-terminal-nushell`。

### 通过 CLI

```bash
dsh plugin --profile web add @dong-victor/dsh-terminal-nushell
```

> 注意：如果已安装 `@dong-victor/dsh-better-sidebar-terminal-plus`，两者都会以 `priority: 'extension'` 接管 `kind: 'terminal'`，建议先卸载旧插件再安装本插件。

## 可选配置

默认会自动探测 `PATH` 与常见安装目录中的 `nu` / `nu.exe`。如果安装在自定义目录，可在 profile 的 `cordis.patch.yml` 中显式指定：

```yaml
- id: terminal-nushell
  config:
    nuPath: '/path/to/nu'
```

## 开发

```bash
npm install
npm run build
npm test
```
