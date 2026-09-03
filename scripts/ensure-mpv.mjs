import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const addon = join(
  root,
  "node_modules/electron-mpv-video/native/mpv-addon/build/Release/mpv_addon.node",
);

if (existsSync(addon)) {
  process.exit(0);
}

console.log("缺少 mpv_addon.node，正在按 Electron ABI 编译…");
const script = join(root, "scripts/rebuild-mpv.ps1");
const result = spawnSync(
  "powershell",
  ["-ExecutionPolicy", "Bypass", "-File", script],
  { stdio: "inherit", cwd: root },
);
process.exit(result.status === 0 ? 0 : 1);
