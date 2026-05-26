# ConchPort

Windows desktop app to inspect port usage and end user processes. System services and PID 4 are blocked.

## Requirements

- Windows 10+
- Node.js 18+
- pnpm or npm

## Development

```powershell
pnpm install
pnpm dev
```

## Build

```powershell
pnpm install
pnpm build
```

Output: `release/` (NSIS installer and portable).

If Electron downloads time out from GitHub:

```powershell
pnpm run build:cn
```

`.npmrc` points at npmmirror mirrors; `electronDist` in `package.json` prefers a local Electron install when present.

`winCodeSign` symlink errors: run the terminal as Administrator, or enable **Developer Mode** under Settings → System.

## App icon

Edit `assets/icon.svg`, then:

```powershell
pnpm run build:icon
```

Writes `assets/icon.ico` for the window, taskbar, and installer.
