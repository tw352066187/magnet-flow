# MagnetFlow

点开就能看的 Windows 桌面磁力播放器。粘贴链接，或从片库选好源，不必等文件下完——选中的那一集，马上开播。

当前版本：**1.0.0**

## 为什么好用

- **点开即播，无需等下完**  
  内置 rqbit 下载引擎和 libmpv 原生播放器（`electron-mpv-video`）。只下载你勾选的视频文件，并预先拉取片头与关键位置，边下边播。MKV、HEVC、AV1、10bit、DTS，以及多音轨、内嵌字幕，都可以在窗口里直接播。

- **找片、选源、播放一站闭环**  
  资源搜索覆盖热门、最新、合集、流媒体榜单和题材浏览。选源抽屉按画质分组，支持中字、音轨、核验筛选，并记住上次条件；电影、剧集分集和合集包都能在同一处切换，收藏后随时回来。搜到即可加入下载或立即播放。

- **贴近观影习惯的播放体验**  
  独立 mpv 播放窗口，起播自动选择中文字幕（简体优先），可切换内嵌或本地字幕、音轨、倍速和全屏。播放进度写入历史，下次接着看；进度条会标出已缓冲、可直接拖到的范围。

- **省心的下载与网络控制**  
  可自定义上下行限速，也可在没有下载任务时关闭上行，减少空闲做种占用。启动后会在后台同步优质 Tracker 名单。应用能自动探测本机 SOCKS5 / Clash 代理（默认只用于搜索和拉种子，下载仍直连），也可随时重新检测或手动指定。

- **独特耐看的复古质感**  
  界面采用 Ink & Paper 复古影院与档案纸感设计，搭配精心调校的 GSAP 动效：既有桌面软件的利落，又不显冰冷。

未配置 TorrentClaw API Key 时，仍可浏览片源，但不能从搜索结果获取磁力。可在 [torrentclaw.com](https://torrentclaw.com) 免费申请，并在设置中填写。

## 界面预览

播放任务：粘贴磁力链接，管理正在下载和已经完成的任务。

![播放任务首页](docs/screenshots/home.png)

资源搜索：浏览热门胶卷、榜单与合集，筛选后直接打开选源。

![资源搜索](docs/screenshots/search.png)

选源抽屉：按画质查看片源，用中字、音轨等条件收窄结果，加入下载或立即播放。

![选源抽屉](docs/screenshots/source-drawer.png)

应用设置：下载目录、速率与上行策略、代理检测，以及窗口托盘和外部播放器。

![应用设置](docs/screenshots/settings.png)

## 快速开始

### 下载安装

到 [GitHub Releases](https://github.com/tw352066187/magnet-flow/releases/tag/v1.0.0) 下载 `magnet-flow-1.0.0-setup.exe`，按向导安装即可。仓库若为私有，需登录后下载。

### 本地开发

需要 Node.js 22+、pnpm，以及用于编译 mpv 原生插件的 Visual Studio Build Tools（C++）和 libmpv SDK。

```powershell
# 首次：下载并生成 vendor/libmpv，再按 Electron ABI 编译 mpv 插件
pnpm setup:libmpv
pnpm install
pnpm rebuild:mpv
pnpm dev
```

`pnpm install` / `pnpm dev` 会在缺少 `mpv_addon.node` 或 `rqbit.exe` 时自动补齐。若重装依赖后播放失败，可再执行 `pnpm rebuild:mpv`。

首页可点「填入测试磁力」或「填入 Sintel 样片」，也可直接粘贴 `magnet:` 链接。

### 打包

```powershell
pnpm build:win
```

安装包输出到 `dist/`，文件名形如 `magnet-flow-1.0.0-setup.exe`。也可用 `pnpm build:unpack` 生成未打包目录，方便本地检查。

其他常用命令：`pnpm start` 预览已构建产物，`pnpm build` 只构建主进程与渲染进程，`pnpm test:completed-at` / `pnpm test:sort-done-tasks` 运行单元测试。

## 技术架构

Electron 40、electron-vite 5、Vue 3、Vite 7、Pinia、Vue Router、Arco Design Vue、GSAP；下载由 rqbit 完成，窗口内播放走 libmpv。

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

## 说明

- 本项目目前以 Windows 为主。
- 关闭主窗口默认隐藏到系统托盘，下载任务继续运行；播放窗口关闭只结束当前视频。
- 手动为下载填写 SOCKS5 可能影响 DHT / 节点连通。连不上节点时，可留空并关闭 Clash TUN，再重新检测。
