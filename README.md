# MagnetFlow

Windows 桌面磁力视频播放器：粘贴磁力链接后边下边播。

## 能力

- 主进程 WebTorrent 顺序下载，本地 HTTP 流给播放器
- 内置 HTML5 播放器（MP4 / WebM）
- MKV / HEVC 等格式可一键交给 PotPlayer / VLC / mpv
- 多文件选集、外挂字幕、播放历史续播
- 上传限速、缓存目录、退出清理

## 开发

需要 Node.js 20+ 与 pnpm。

```bash
pnpm install
pnpm dev
```

首页点「填入测试磁力」或粘贴自己的 `magnet:` 链接即可。Sintel 是官方 CC 样片，适合验证 MP4 边下边播。

## 打包

```bash
pnpm build:win
```

安装包输出到 `dist/`。

## 说明

本工具不提供任何资源搜索或片单，磁力链接由用户自行输入。请仅用于你有权访问的内容。
