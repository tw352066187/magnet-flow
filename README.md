# MagnetFlow

Windows 桌面磁力视频播放器：粘贴磁力链接后边下边播。

## 能力

- **rqbit** 下载引擎，按选中文件顺序拉取，HTTP 流给播放器边下边播
- 内置 **libmpv** 解码（MKV / HEVC / AV1 / 10bit / DTS 等），画面仍在窗口内
- 多视频种子先选片再下；同一磁力再次添加会**合并追加**分集，不覆盖已选
- 任务级 / 文件级并发上限、暂停恢复、播放历史续播
- 起播时自动选择中文字幕（简体优先，其次繁体）；全屏下字幕 / 倍速菜单可用
- SOCKS5 代理（可自动检测 Clash）、外挂播放器兜底

## 开发

需要 Node.js 22+、pnpm、Visual Studio Build Tools（C++），以及 libmpv SDK。

```powershell
# 首次：下载并生成 vendor/libmpv，再按 Electron ABI 编译 mpv 插件
pnpm setup:libmpv
pnpm install
pnpm rebuild:mpv
pnpm dev
```

`pnpm install` / `pnpm dev` 会在缺少 `mpv_addon.node` 或 `rqbit.exe` 时自动补齐。若重装依赖后播放失败，也可手动执行 `pnpm rebuild:mpv`。

首页点「填入测试磁力」或粘贴 `magnet:` 链接。

## 打包

```bash
pnpm build:win
```

安装包输出到 `dist/`。

## 说明

本工具不提供任何资源搜索或片单，磁力链接由用户自行输入。请仅用于你有权访问的内容。
