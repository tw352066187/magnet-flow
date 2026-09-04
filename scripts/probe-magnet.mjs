import { readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const rqbit = join(root, "resources", "bin", "rqbit.exe");
const magnet = process.argv[2]?.startsWith("magnet:")
  ? process.argv[2]
  : readFileSync(new URL("./test.magnet", import.meta.url), "utf8").trim();

const apiPort = 18031;
const outputDir = join(root, ".rqbit-probe");
const sessionDir = join(root, ".rqbit-probe-session");

const proc = spawn(
  rqbit,
  [
    "--http-api-listen-addr",
    `127.0.0.1:${apiPort}`,
    "server",
    "start",
    "--persistence-location",
    sessionDir,
    outputDir,
  ],
  { stdio: "ignore", windowsHide: true },
);

async function waitHealth() {
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${apiPort}/`);
      if (response.ok) {
        return;
      }
    } catch {
      // retry
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("rqbit 启动超时");
}

async function main() {
  await waitHealth();
  console.log("开始获取元数据…");
  const response = await fetch(
    `http://127.0.0.1:${apiPort}/torrents?list_only=true`,
    {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: magnet,
    },
  );
  const result = await response.json();
  if (!response.ok) {
    throw new Error(result.human_readable || `HTTP ${response.status}`);
  }
  const details = result.details || result;
  console.log("infoHash", details.info_hash);
  console.log("name", details.name);
  console.log("files");
  for (const file of details.files || []) {
    console.log(`- ${file.name} (${file.length})`);
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => {
    proc.kill();
  });
