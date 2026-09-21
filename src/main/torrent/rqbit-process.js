import { spawn, execSync } from "node:child_process";
import { createServer } from "node:net";
import { createSocket } from "node:dgram";
import { RqbitClient } from "./rqbit-client.js";
import { inspectSocksProxy } from "./proxy-detect.js";
import { resolveResourcePath, resolveTrackersFile } from "./trackers.js";

// 绕过代理 DNS 劫持（如 Clash 198.18.0.x）的 DHT 引导节点真实 IP。
// 前 3 个为原有节点；后 3 个 2026-09-16 经 DoH（cloudflare-dns.com）现查：
// 67.215.246.10 = router.bittorrent.com, 87.98.162.88 = dht.transmissionbt.com,
// 82.221.103.244 = router.utorrent.com（均为 UDP 6881）。IP 会变，失效时刷新。
const DHT_BOOTSTRAP_ADDRS = [
  "87.98.154.64:6881",
  "188.165.131.54:25401",
  "193.161.193.99:6881",
  "67.215.246.10:6881",
  "87.98.162.88:6881",
  "82.221.103.244:6881",
].join(",");

let child = null;
let client = null;
let apiPort = 0;
let listenPort = 4240;
let socksProxy = "";
let socksProxyManual = "";
let resolvedSocksProxy = "";
let lastProxyInspect = {
  proxy: "",
  source: "",
  tunEnabled: null,
};
let downloadPath = "";
let persistencePath = "";
let restarting = false;
let restartAttempts = 0;
let restartTimer = null;
let shuttingDown = false;
let trackedRqbitPid = 0;
let exitHookRegistered = false;

function forceKillProcess(pid) {
  if (!pid) {
    return;
  }
  try {
    if (process.platform === "win32") {
      execSync(`taskkill /F /PID ${pid} /T`, { stdio: "ignore" });
    } else {
      process.kill(pid, "SIGKILL");
    }
  } catch {
    // 进程可能已退出
  }
}

function registerProcessExitHook() {
  if (exitHookRegistered) {
    return;
  }
  exitHookRegistered = true;
  process.on("exit", () => {
    const pid = trackedRqbitPid;
    forceKillProcess(pid);
    if (pid && process.platform === "win32") {
      try {
        execSync("taskkill /F /IM rqbit.exe /T", { stdio: "ignore" });
      } catch {
        // 没有残留进程
      }
    }
  });
}

function resolveRqbitBinary() {
  const path = resolveResourcePath("bin", "rqbit.exe");
  if (!path) {
    throw new Error("未找到 rqbit.exe，请先运行 pnpm postinstall");
  }
  return path;
}

async function pickFreePort(preferred = 0) {
  if (preferred > 0) {
    return preferred;
  }
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.unref();
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

function canBindUdpPort(port) {
  return new Promise((resolve) => {
    const socket = createSocket("udp4");
    socket.once("error", () => {
      socket.close();
      resolve(false);
    });
    socket.bind(port, "0.0.0.0", () => {
      socket.close(() => resolve(true));
    });
  });
}

function canBindTcpPort(port) {
  return new Promise((resolve) => {
    const server = createServer();
    server.unref();
    server.once("error", () => {
      resolve(false);
    });
    server.listen(port, "0.0.0.0", () => {
      server.close(() => resolve(true));
    });
  });
}

/** --listen-port 是 TCP+UDP 共用，两者都可绑才算可用 */
async function checkListenPort(port) {
  if (!(await canBindUdpPort(port))) {
    return { ok: false, blocked: "UDP" };
  }
  if (!(await canBindTcpPort(port))) {
    return { ok: false, blocked: "TCP" };
  }
  return { ok: true, blocked: "" };
}

async function pickFreeListenPort(preferred = 4240) {
  const first = await checkListenPort(preferred);
  if (first.ok) {
    return { port: preferred, blocked: "" };
  }
  for (let offset = 1; offset <= 50; offset += 1) {
    const candidate = preferred + offset;
    if (candidate > 65530) {
      break;
    }
    const checked = await checkListenPort(candidate);
    if (checked.ok) {
      console.warn(
        `[rqbit] 端口 ${preferred} 的 ${first.blocked} 被占用，改用 ${candidate}`,
      );
      return { port: candidate, blocked: first.blocked };
    }
  }
  throw new Error(`无法找到可用 BitTorrent 端口（${preferred} 起）`);
}

function killStaleRqbitProcesses() {
  if (process.platform !== "win32") {
    return;
  }
  try {
    execSync("taskkill /F /IM rqbit.exe /T", { stdio: "ignore" });
    console.warn("[rqbit] 已结束残留的 rqbit 进程");
  } catch {
    // 没有残留进程
  }
}

async function ensureListenPort() {
  const preferred = listenPort || 4240;
  const { port: available, blocked } = await pickFreeListenPort(preferred);
  if (available !== preferred) {
    console.warn(
      `[rqbit] 端口 ${preferred} 被占用${blocked ? `（${blocked}）` : ""}，改用 ${available}`,
    );
  }
  listenPort = available;
}

function buildArgs({
  apiPort: port,
  listenPort: btPort,
  persistence,
  outputFolder,
  socksProxy: proxy,
}) {
  const args = [
    // 曾强制纯 IPv4；rqbit v9 双栈是 headline 更新（BEP-7/BEP-32），恢复双栈以利用 IPv6 peer 池。
    // 若某环境 IPv6 坏路由导致异常，加回 "--ipv4-only" 即可回滚。
    "--dht-bootstrap-addrs",
    DHT_BOOTSTRAP_ADDRS,
    "-i",
    // Tracker 重报间隔：30s 过于激进易被限流/封禁，180s 兼顾发现速度与长期稳定
    "180s",
    // 握手连接超时：国内跨运营商及跨洋 Seedbox RTT 往往在 100~300ms，放宽至 3s 容许抖动重试，防止误杀优质高速节点
    "--peer-connect-timeout",
    "3s",
    // 显式锁定单种并发连接数上限（对齐官方默认 128），保障足够的高速 Peer 候选池
    "--peer-limit",
    "128",
    // 边下边播既有大量分片写盘校验，又有播放器 Range 读流，提升阻塞 I/O 线程池（默认 8）至 16 防止磁盘读写互锁卡顿
    "--max-blocking-threads",
    "16",
    // uTP（BEP-29）NAT 穿透更好，作者称能发现更多节点；实验性 flag，稳定优先，异常则删除回滚
    "--experimental-enable-utp-listen",
    "--http-api-listen-addr",
    `127.0.0.1:${port}`,
    "--listen-port",
    String(btPort),
  ];

  const trackersFile = resolveTrackersFile();
  if (trackersFile) {
    args.push("--trackers-filename", trackersFile);
  }

  if (proxy) {
    args.push("--socks-url", proxy, "--disable-tcp-listen");
  }

  args.push(
    "server",
    "start",
    "--persistence-location",
    persistence,
    // 用上次 bitfield 快速恢复，已完成任务重启时不必再全量哈希校验
    "--fastresume",
    outputFolder,
  );

  return args;
}

async function waitForHealth(port, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  const url = `http://127.0.0.1:${port}`;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${url}/`);
      if (response.ok) {
        return new RqbitClient(url);
      }
    } catch {
      // rqbit 尚未就绪
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("rqbit 启动超时");
}

function attachChildHandlers(proc) {
  proc.stdout?.on("data", (chunk) => {
    const text = String(chunk).trim();
    if (text) {
      console.log("[rqbit]", text);
    }
  });
  proc.stderr?.on("data", (chunk) => {
    const text = String(chunk).trim();
    if (text) {
      console.error("[rqbit]", text);
    }
  });
  proc.on("exit", (code, signal) => {
    if (child === proc) {
      child = null;
      trackedRqbitPid = 0;
    }
    client = null;
    if (shuttingDown || restarting) {
      return;
    }
    console.error(`[rqbit] 进程退出 code=${code} signal=${signal}`);
    scheduleRestart();
  });
  proc.on("error", (error) => {
    console.error("[rqbit] 进程错误", error);
    scheduleRestart();
  });
}

function scheduleRestart() {
  if (shuttingDown || restartTimer) {
    return;
  }
  restartAttempts += 1;
  const delay = Math.min(30_000, 1000 * 2 ** Math.min(restartAttempts, 5));
  restartTimer = setTimeout(async () => {
    restartTimer = null;
    try {
      restarting = true;
      await startProcess();
      restartAttempts = 0;
    } catch (error) {
      console.error("[rqbit] 重启失败", error);
      scheduleRestart();
    } finally {
      restarting = false;
    }
  }, delay);
}

async function startProcess() {
  if (child && !child.killed) {
    await stopRqbit();
    shuttingDown = false;
  }

  killStaleRqbitProcesses();
  await new Promise((resolve) => setTimeout(resolve, 300));
  await ensureListenPort();

  const binary = resolveRqbitBinary();
  apiPort = await pickFreePort();
  lastProxyInspect = await inspectSocksProxy(socksProxyManual);
  resolvedSocksProxy = lastProxyInspect.proxy || "";
  if (
    resolvedSocksProxy &&
    lastProxyInspect.source &&
    lastProxyInspect.source !== "manual"
  ) {
    console.log("[proxy] 自动检测到 SOCKS 代理:", resolvedSocksProxy);
  }
  // 仅手动填写的 SOCKS 才注入 rqbit。自动检测的 Clash 代理会阻断 DHT/UDP，导致磁力永远停在「获取元数据」。
  const btSocks = socksProxyManual ? resolvedSocksProxy : "";
  if (!socksProxyManual && resolvedSocksProxy) {
    console.warn(
      `[proxy] 已检测到 ${resolvedSocksProxy}，但不注入 rqbit（SOCKS 会阻断 DHT/UDP）。HTTP 拉种子会走该代理；如需 BT 流量走代理请在设置中手动填写。`,
    );
  }
  socksProxy = btSocks;
  const args = buildArgs({
    apiPort,
    listenPort,
    persistence: persistencePath,
    outputFolder: downloadPath,
    socksProxy: btSocks,
  });

  const env = {
    ...process.env,
    RUST_LOG: process.env.RUST_LOG || "librqbit=warn,rqbit=warn",
  };

  const proc = spawn(binary, args, {
    env,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });
  child = proc;
  trackedRqbitPid = proc.pid || 0;
  registerProcessExitHook();
  attachChildHandlers(proc);
  client = await waitForHealth(apiPort);
  return client;
}

export async function startRqbit({
  downloadPath: path,
  persistencePath: sessionPath,
  listenPort: btPort = 4240,
  socksProxy: proxy = "",
} = {}) {
  shuttingDown = false;
  downloadPath = path;
  persistencePath = sessionPath;
  listenPort = btPort;
  socksProxyManual = String(proxy || "").trim();
  return startProcess();
}

export async function restartRqbit(options = {}) {
  if (options.downloadPath) {
    downloadPath = options.downloadPath;
  }
  if (options.persistencePath) {
    persistencePath = options.persistencePath;
  }
  if (options.listenPort != null) {
    listenPort = options.listenPort;
  }
  if (options.socksProxy != null) {
    socksProxyManual = String(options.socksProxy || "").trim();
  }

  restarting = true;
  try {
    await stopRqbit();
    shuttingDown = false;
    return startProcess();
  } finally {
    restarting = false;
  }
}

export function getResolvedSocksProxy() {
  return resolvedSocksProxy;
}

export function getProxyStatus() {
  return {
    proxy: lastProxyInspect.proxy || "",
    source: lastProxyInspect.source || "",
    tunEnabled: lastProxyInspect.tunEnabled ?? null,
    downloadMode: socksProxyManual ? "socks" : "direct",
  };
}

export function getRqbitClient() {
  return client;
}

export function getRqbitApiPort() {
  return apiPort;
}

export async function pauseAllTorrents() {
  if (!client) {
    return;
  }
  try {
    const torrents = await client.listTorrents({ withStats: false });
    await Promise.all(
      torrents.map((item) =>
        client.pauseTorrent(item.info_hash || item.id).catch(() => {}),
      ),
    );
  } catch (error) {
    console.error("[rqbit] 暂停全部任务失败", error);
  }
}

export function forceKillRqbit() {
  const pid = child?.pid || trackedRqbitPid;
  forceKillProcess(pid);
  if (pid) {
    killStaleRqbitProcesses();
  }
  child = null;
  client = null;
  trackedRqbitPid = 0;
}

export async function stopRqbit({ immediate = false } = {}) {
  shuttingDown = true;
  clearTimeout(restartTimer);
  restartTimer = null;

  if (!immediate) {
    await Promise.race([
      pauseAllTorrents(),
      new Promise((resolve) => setTimeout(resolve, 500)),
    ]);
  }

  const proc = child;
  const pid = proc?.pid || trackedRqbitPid;
  child = null;
  client = null;
  trackedRqbitPid = 0;

  if (immediate) {
    forceKillProcess(pid);
    if (pid) {
      killStaleRqbitProcesses();
    }
    return;
  }

  if (!proc || proc.killed) {
    forceKillProcess(pid);
    return;
  }

  await new Promise((resolve) => {
    const timer = setTimeout(() => {
      forceKillProcess(pid);
      resolve();
    }, 800);
    proc.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
    try {
      proc.kill();
    } catch {
      clearTimeout(timer);
      forceKillProcess(pid);
      resolve();
    }
  });

  forceKillProcess(pid);
}
