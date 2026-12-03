# MagnetFlow

Windows 桌面磁力视频播放器。粘贴磁力链接，或从资源库选片后边下边播。界面采用 1930s 墨水手绘漫画 / 胶片档案风格。

当前版本：**1.0.0**

## 界面预览

播放任务：粘贴磁力链接，管理下载中与已完成任务。

![播放任务首页](docs/screenshots/home.png)

资源搜索：浏览热门、最新、合集与榜单，支持筛选与收藏。

![资源搜索](docs/screenshots/search.png)

选源抽屉：查看片源详情，按做种、体积、中字、音轨等条件筛选后加入下载或立即播放。

![选源抽屉](docs/screenshots/source-drawer.png)

应用设置：下载目录、上下行限速、代理、外部播放器与窗口托盘行为。

![应用设置](docs/screenshots/settings.png)

## 主要功能

- **rqbit** 下载引擎，只下载选中的视频文件，并通过 HTTP 流交给播放器，支持边下边播
- 内置 **libmpv**（`electron-mpv-video`）在独立播放窗口内解码，可播 MKV / HEVC / AV1 / 10bit / DTS 等
- 多视频种子先选片再下；同一磁力再次添加会**合并追加**分集，不覆盖已选
- 任务级与文件级暂停 / 恢复；同时下载任务数可配（默认 3，最多 10）
- 起播自动选择中文字幕（简体优先，其次繁体），可切换音轨、倍速、全屏，并加载本地字幕；播放进度会记入历史，可续播
- **资源搜索**（TorrentClaw）：热门 / 最新 / 合集、流媒体榜单、题材筛选与排序；选源抽屉支持综合 / 做种 / 体积排序，以及中字、音轨、核验筛选，并记住上次条件；可为影片加收藏
- **播放历史**：记录每个视频的最后进度，可一键继续播放
- **应用设置**：下载目录、上传 / 下载限速、无下载时关闭上行、同时下载数、BT 监听端口、SOCKS5 代理（可自动检测 Clash 等，默认仅搜索与 HTTP 拉种子走代理，下载直连）、TorrentClaw API Key、退出时清理缓存、重置下载引擎会话、关闭主窗口时隐藏到托盘、指定 PotPlayer / VLC / mpv 等外部播放器兜底
- 启动后在后台更新 XIU2 Tracker 名单（下次启动生效）
- 系统托盘、单实例运行；页面与列表使用 GSAP 动效

未配置 TorrentClaw API Key 时仍可浏览片源，但不能从搜索结果获取磁力。可在 [torrentclaw.com](https://torrentclaw.com) 免费申请，并在设置中填写。

## 技术栈

Electron 40、electron-vite 5、Vue 3、Vite 7、Pinia、Vue Router、Arco Design Vue、GSAP、rqbit、electron-mpv-video。

## 目录结构

```
src/main/             主进程：窗口、托盘、IPC、rqbit 引擎、播放窗
src/preload/          预加载桥
src/renderer/src/     渲染进程
  views/              播放任务、资源搜索、播放历史、应用设置、独立播放页
  stores/             任务、搜索、设置、收藏等状态
  composables/        跨页面播放逻辑
  components/         跨页面组件（选片弹窗、启动闪屏等）
  utils/              格式化、动效、字幕等工具
scripts/              libmpv / rqbit 准备、原生插件重编、图标生成
resources/            rqbit 可执行文件、默认 Tracker 名单
docs/                 UI 规范与界面截图
```

## 开发

需要 Node.js 22+、pnpm，以及用于编译 mpv 原生插件的 Visual Studio Build Tools（C++）和 libmpv SDK。

```powershell
# 首次：下载并生成 vendor/libmpv，再按 Electron ABI 编译 mpv 插件
pnpm setup:libmpv
pnpm install
pnpm rebuild:mpv
pnpm dev
```

`pnpm install` / `pnpm dev` 会在缺少 `mpv_addon.node` 或 `rqbit.exe` 时自动补齐。若重装依赖后播放失败，可再执行 `pnpm rebuild:mpv`。

其他常用命令：

- `pnpm start`：预览已构建产物
- `pnpm build`：只构建主进程、预加载与渲染进程
- `pnpm test:completed-at` / `pnpm test:sort-done-tasks`：单元测试

首页可点「填入测试磁力」或「填入 Sintel 样片」，也可直接粘贴 `magnet:` 链接。

## 打包

```powershell
pnpm build:win
```

Windows 安装包输出到 `dist/`，文件名形如 `magnet-flow-1.0.0-setup.exe`。也可用 `pnpm build:unpack` 生成未打包的目录，方便本地检查。

## 说明

- 本项目目前以 Windows 为主。
- 关闭主窗口默认隐藏到系统托盘，下载任务继续运行；播放窗口关闭只结束当前视频。
- 手动为下载填写 SOCKS5 可能影响 DHT / 节点连通；连不上节点时可留空、关闭 Clash TUN，再重新检测。
