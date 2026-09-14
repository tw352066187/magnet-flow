import { execFile } from "node:child_process";
import net from "node:net";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const CLASH_API_PORTS = [9090, 9097, 7890];
const LOCAL_SOCKS_PORTS = [7890, 7891, 7897, 10808, 1080];

function parseProxyUrl(raw = "") {
  const value = String(raw || "").trim();
  if (!value) {
    return "";
  }
  if (/^socks[45]?:\/\//i.test(value)) {
    return value;
  }
  if (/^https?:\/\//i.test(value)) {
    return value.replace(/^http/i, "socks5");
  }
  if (/^[\w.]+:\d+$/.test(value)) {
    return `socks5://${value}`;
  }
  return "";
}

function isPortOpen(host, port, timeoutMs = 400) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    const finish = (ok) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once("connect", () => finish(true));
    socket.once("timeout", () => finish(false));
    socket.once("error", () => finish(false));
    socket.connect(port, host);
  });
}

function proxyFromClashConfig(config) {
  if (!config || typeof config !== "object") {
    return "";
  }
  const socksPort = Number(config["socks-port"] || config.socksPort || 0);
  const mixedPort = Number(config["mixed-port"] || config.mixedPort || 0);
  if (socksPort > 0) {
    return `socks5://127.0.0.1:${socksPort}`;
  }
  if (mixedPort > 0) {
    return `socks5://127.0.0.1:${mixedPort}`;
  }
  return "";
}

function tunFromClashConfig(config) {
  if (!config || typeof config !== "object") {
    return null;
  }
  const tun = config.tun;
  if (tun == null) {
    return false;
  }
  if (typeof tun === "boolean") {
    return tun;
  }
  if (typeof tun.enable === "boolean") {
    return tun.enable;
  }
  if (typeof tun.enabled === "boolean") {
    return tun.enabled;
  }
  return false;
}

async function fetchClashConfig() {
  for (const port of CLASH_API_PORTS) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/configs`, {
        signal: AbortSignal.timeout(800),
      });
      if (!response.ok) {
        continue;
      }
      return await response.json();
    } catch {
      // 非 Clash 或端口未开放
    }
  }
  return null;
}

async function detectFromEnv() {
  for (const key of [
    "ALL_PROXY",
    "all_proxy",
    "SOCKS_PROXY",
    "socks_proxy",
    "HTTPS_PROXY",
    "https_proxy",
  ]) {
    const parsed = parseProxyUrl(process.env[key]);
    if (parsed) {
      return parsed;
    }
  }
  return "";
}

async function detectFromWindowsRegistry() {
  if (process.platform !== "win32") {
    return "";
  }
  try {
    const { stdout: enableOut } = await execFileAsync("reg", [
      "query",
      "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings",
      "/v",
      "ProxyEnable",
    ]);
    if (!/0x1\b/i.test(enableOut)) {
      return "";
    }

    const { stdout: serverOut } = await execFileAsync("reg", [
      "query",
      "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings",
      "/v",
      "ProxyServer",
    ]);
    const match = serverOut.match(/ProxyServer\s+REG_SZ\s+(.+)/i);
    if (!match) {
      return "";
    }

    let server = match[1].trim();
    if (server.includes("=")) {
      server = server.match(/https?=([^;]+)/i)?.[1] || server.split("=")[1];
    }
    return parseProxyUrl(server);
  } catch {
    return "";
  }
}

async function detectFromLocalPorts() {
  for (const port of LOCAL_SOCKS_PORTS) {
    if (await isPortOpen("127.0.0.1", port)) {
      return `socks5://127.0.0.1:${port}`;
    }
  }
  return "";
}

function buildInspect(proxy, source, tunEnabled) {
  return {
    proxy: proxy || "",
    source: source || "",
    tunEnabled,
  };
}

/**
 * 检测本机 SOCKS5 与 Clash TUN 状态。
 * @param {string} [manual] 用户手动指定的代理，优先使用
 */
export async function inspectSocksProxy(manual = "") {
  const clashConfig = await fetchClashConfig();
  const tunEnabled = tunFromClashConfig(clashConfig);

  const explicit = parseProxyUrl(manual);
  if (explicit) {
    return buildInspect(explicit, "manual", tunEnabled);
  }

  const fromEnv = await detectFromEnv();
  if (fromEnv) {
    return buildInspect(fromEnv, "env", tunEnabled);
  }

  const fromClash = proxyFromClashConfig(clashConfig);
  if (fromClash) {
    return buildInspect(fromClash, "clash-api", tunEnabled);
  }

  const fromSystem = await detectFromWindowsRegistry();
  if (fromSystem) {
    return buildInspect(fromSystem, "system", tunEnabled);
  }

  const fromPort = await detectFromLocalPorts();
  if (fromPort) {
    return buildInspect(fromPort, "local-port", tunEnabled);
  }

  return buildInspect("", "", tunEnabled);
}

/**
 * 自动检测本机 SOCKS5 代理（Clash / 系统代理 / 环境变量）
 * @param {string} [manual] 用户手动指定的代理，优先使用
 */
export async function resolveSocksProxy(manual = "") {
  const result = await inspectSocksProxy(manual);
  if (result.proxy && result.source && result.source !== "manual") {
    console.log("[proxy] 自动检测到 SOCKS 代理:", result.proxy);
  }
  return result.proxy;
}
