const { spawnSync } = require("node:child_process");
const path = require("node:path");

const env = {
  ...process.env,
  ELECTRON_MIRROR: "https://npmmirror.com/mirrors/electron/",
  ELECTRON_BUILDER_BINARIES_MIRROR: "https://npmmirror.com/mirrors/electron-builder-binaries/",
};

const args = process.argv.slice(2);
const builderArgs = args.length > 0 ? args : ["--win"];

const result = spawnSync(
  "electron-builder",
  builderArgs,
  {
    cwd: path.join(__dirname, ".."),
    env,
    stdio: "inherit",
    shell: true,
  },
);

process.exit(result.status ?? 1);
