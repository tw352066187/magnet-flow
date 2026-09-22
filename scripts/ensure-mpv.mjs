import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const addon = join(
  root,
  "node_modules/electron-mpv-video/native/mpv-addon/build/Release/mpv_addon.node",
);
const mpvLib = join(root, "vendor/libmpv/lib/mpv.lib");

if (existsSync(addon)) {
  process.exit(0);
}

// 头文件在仓库里，mpv.lib 要 setup:libmpv 才生成。安装阶段 SDK 还没有时不要失败，
// 否则 pnpm setup:libmpv 会先被 postinstall 拦住，SDK 脚本永远跑不到。
if (!existsSync(mpvLib)) {
  console.log("尚未生成 vendor/libmpv/lib/mpv.lib，跳过 mpv 插件编译。请先运行 pnpm setup:libmpv");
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
