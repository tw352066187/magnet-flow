import { spawn, execSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { createSocket } from "node:dgram";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { RqbitClient } from "./rqbit-client.js";
import { resolveSocksProxy } from "./proxy-detect.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

// 绕过代理 DNS 劫持（如 Clash 198.18.0.x）的 DHT 引导节点真实 IP
const DHT_BOOTSTRAP_ADDRS = [
  "87.98.154.64:6881",
  "188.165.131.54:25401",
  "193.161.193.99:6881",
].join(",");

let child = null;
let client = null;
let apiPort = 0;
let listenPort = 4240;
let socksProxy = "";
let socksProxyManual = "";
let resolvedSocksProxy = "";
let downloadPath = "";
let persistencePath = "";
let restarting = false;
let restartAttempts = 0;
let restartTimer = null;
let shuttingDown = false;

function resolveResourcePath(...parts) {
  const candidates = [
    join(process.resourcesPath, ...parts),
    join(process.cwd(), "resources", ...parts),
    join(__dirname, "../../resources", ...parts),
    join(__dirname, "../../../resources", ...parts),
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function resolveRqbitBinary() {
  const path = resolveResourcePath("bin", "rqbit.exe");
  if (!path) {
    throw new Error("未找到 rqbit.exe，请先运行 pnpm postinstall");
  }
  return path;
}

function resolveTrackersFile() {
  return resolveResourcePath("trackers.txt");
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

async function pickFreeUdpPort(preferred = 4240) {
  if (await canBindUdpPort(preferred)) {
    return preferred;
  }
  for (let offset = 1; offset <= 50; offset += 1) {
    const candidate = preferred + offset;
    if (candidate > 65530) {
      break;
    }
    if (await canBindUdpPort(candidate)) {
      return candidate;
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
  const available = await pickFreeUdpPort(preferred);
  if (available !== preferred) {
    console.warn(`[rqbit] 端口 ${preferred} 被占用，改用 ${available}`);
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
    "--ipv4-only",
    "--dht-bootstrap-addrs",
    DHT_BOOTSTRAP_ADDRS,
    "-i",
    "30s",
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
    child = null;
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
  resolvedSocksProxy = await resolveSocksProxy(socksProxyManual);
  socksProxy = resolvedSocksProxy;
  const args = buildArgs({
    apiPort,
    listenPort,
    persistence: persistencePath,
    outputFolder: downloadPath,
    socksProxy: resolvedSocksProxy,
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

export async function stopRqbit() {
  shuttingDown = true;
  clearTimeout(restartTimer);
  restartTimer = null;

  await pauseAllTorrents();

  if (child && !child.killed) {
    await new Promise((resolve) => {
      const timer = setTimeout(() => {
        try {
          child?.kill("SIGTERM");
        } catch {
          // ignore
        }
        resolve();
      }, 3000);
      child.once("exit", () => {
        clearTimeout(timer);
        resolve();
      });
      try {
        child.kill();
      } catch {
        clearTimeout(timer);
        resolve();
      }
    });
  }

  child = null;
  client = null;
}
