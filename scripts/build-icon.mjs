import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import toIco from "to-ico";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const svgPath = path.join(root, "assets", "icon.svg");
const icoPath = path.join(root, "assets", "icon.ico");
const sizes = [256, 128, 64, 48, 32, 16];

const svg = await readFile(svgPath);
const pngBuffers = await Promise.all(
  sizes.map((size) =>
    sharp(svg, { density: 384 })
      .resize(size, size, { fit: "contain", background: { r: 238, g: 244, b: 252, alpha: 1 } })
      .png()
      .toBuffer(),
  ),
);

await writeFile(icoPath, await toIco(pngBuffers));
console.log(`Wrote ${icoPath} (${sizes.join(", ")}px)`);
