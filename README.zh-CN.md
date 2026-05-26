# ConchPort

Windows 桌面工具，查端口占用、看进程信息，可终止普通用户进程（系统服务 / PID 4 等会拦截）。

## 环境

- Windows 10+
- Node.js 18+
- pnpm 或 npm

## 开发

```powershell
pnpm install
pnpm dev
```

## 打包

```powershell
pnpm install
pnpm build
```

安装包与便携版在 `release/`。

GitHub 下载慢时：

```powershell
pnpm run build:cn
```

根目录 `.npmrc` 已配 npmmirror；`package.json` 的 `electronDist` 会优先用本机已装的 Electron。

若 `winCodeSign` 解压报符号链接错误：用管理员终端，或在 **设置 → 系统 → 开发者选项** 打开开发人员模式后重试。

## 图标

源文件 `assets/icon.svg`，改完后：

```powershell
pnpm run build:icon
```

生成 `assets/icon.ico`（窗口、任务栏、安装包共用）。
