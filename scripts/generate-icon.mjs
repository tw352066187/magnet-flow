import pngToIco from "png-to-ico";
import { writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = join(root, "resources/icon.png");
const target = join(root, "build/icon.ico");

const buf = await pngToIco(source);
writeFileSync(target, buf);
console.log(`已生成 ${target} (${buf.length} bytes)`);
