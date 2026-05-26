const { execFile } = require("node:child_process");
const path = require("node:path");

const NETSTAT_PATH = path.join(process.env.WINDIR || "C:\\Windows", "System32", "netstat.exe");
const TASKLIST_PATH = path.join(process.env.WINDIR || "C:\\Windows", "System32", "tasklist.exe");

let cachedPrivilege = null;
let cachedTasklistMap = null;
let cachedTasklistAt = 0;
const TASKLIST_CACHE_MS = 8000;

function runCommand(command, args, options = {}) {
  return new Promise((resolve, reject) => {
    execFile(
      command,
      args,
      {
        windowsHide: true,
        timeout: options.timeout ?? 15000,
        maxBuffer: options.maxBuffer ?? 1024 * 1024 * 8,
        encoding: "utf8",
      },
      (error, stdout, stderr) => {
        if (error) {
          error.stdout = stdout;
          error.stderr = stderr;
          reject(error);
          return;
        }
        resolve({ stdout, stderr });
      },
    );
  });
}

async function getPrivilegeInfo() {
  if (cachedPrivilege) {
    return cachedPrivilege;
  }

  try {
    await runCommand("net", ["session"], { timeout: 3000 });
    cachedPrivilege = {
      isElevated: true,
      label: "管理员权限",
      message: "当前已是管理员权限，清理能力完整。",
    };
  } catch {
    cachedPrivilege = {
      isElevated: false,
      label: "普通权限",
      message: "当前不是管理员权限，建议以管理员身份运行以获得完整清理能力。",
    };
  }

  return cachedPrivilege;
}

async function inspectPort(inputPort) {
  const port = Number(inputPort);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("请输入 1-65535 之间的有效端口。");
  }

  let records = [];
  let netstatFailed = false;
  try {
    records = await inspectWithNetstat(port);
  } catch {
    netstatFailed = true;
  }

  // netstat 无占用时返回空数组是正常结果，不应再跑 PowerShell（全表扫描会卡数秒）
  if (netstatFailed) {
    const psRecords = await inspectWithPowerShell(port).catch(() => []);
    records = mergePortRecords(records, psRecords);
  }

  const [, privilege] = await Promise.all([attachProcessNames(records), getPrivilegeInfo()]);
  const normalizedRecords = records.map((record) => {
    const occupancyType = classifyRecord(record, privilege);
    return {
      ...record,
      stateKey: normalizeStateKey(record.state),
      stateLabel: translateState(record.state),
      occupancyType,
      occupancyLabel: occupancyLabel(occupancyType),
      advice: buildAdvice(occupancyType),
      canKill: canKill(record, occupancyType, privilege),
    };
  });

  const processCount = new Set(
    normalizedRecords.map((item) => item.pid).filter((pid) => pid != null && pid > 0),
  ).size;

  return {
    port,
    processCount,
    records: normalizedRecords,
    message:
      normalizedRecords.length === 0
        ? `端口 ${port} 当前未发现占用。`
        : `端口 ${port} 找到 ${normalizedRecords.length} 条连接，${processCount} 个进程。`,
  };
}

async function inspectWithPowerShell(port) {
  try {
    return await inspectWithPowerShellInner(port);
  } catch {
    return [];
  }
}

async function inspectWithPowerShellInner(port) {
  const script = [
    "$ErrorActionPreference='Stop'",
    "$OutputEncoding=[Console]::OutputEncoding=[System.Text.UTF8Encoding]::UTF8",
    `$p=${port}`,
    "$sel=@{Name='Protocol';Expression={'TCP'}},LocalAddress,LocalPort,RemoteAddress,RemotePort,@{Name='State';Expression={$_.State.ToString()}},@{Name='OwningProcess';Expression={$_.OwningProcess}}",
    "$tcp=@(Get-NetTCPConnection -LocalPort $p -ErrorAction SilentlyContinue | Select-Object $sel)",
    "$tcp+=@(Get-NetTCPConnection -RemotePort $p -ErrorAction SilentlyContinue | Select-Object $sel)",
    "$udp=@(Get-NetUDPEndpoint -LocalPort $p -ErrorAction SilentlyContinue | Select-Object @{Name='Protocol';Expression={'UDP'}},LocalAddress,LocalPort,@{Name='RemoteAddress';Expression={'*'}},@{Name='RemotePort';Expression={$null}},@{Name='State';Expression={'BOUND'}},@{Name='OwningProcess';Expression={$_.OwningProcess}})",
    "$seen=@{};$result=@();foreach($row in @($tcp+$udp)){ $k=$row.Protocol+'|'+$row.LocalAddress+'|'+$row.LocalPort+'|'+$row.RemoteAddress+'|'+$row.RemotePort+'|'+$row.State+'|'+$row.OwningProcess; if(-not $seen[$k]){ $seen[$k]=$true; $result+=$row } }",
    "if ($result.Count -eq 0) { '[]' } else { $result | ConvertTo-Json -Compress -Depth 4 }",
  ].join(";");

  const { stdout } = await runCommand(
    "powershell.exe",
    ["-NoProfile", "-Command", script],
    { timeout: 10000 },
  );
  const text = stdout.trim();
  if (!text) {
    return [];
  }

  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    return [];
  }
  const rows = Array.isArray(payload) ? payload : [payload];
  return rows.map(fromPowerShellRow).filter(Boolean);
}

function fromPowerShellRow(row) {
  const protocol = String(row.Protocol || "").toUpperCase();
  if (protocol !== "TCP" && protocol !== "UDP") {
    return null;
  }

  const localPort = Number(row.LocalPort);
  if (!Number.isInteger(localPort)) {
    return null;
  }

  return {
    protocol,
    localAddress: normalizeAddress(row.LocalAddress),
    localPort,
    remoteAddress: normalizeAddress(row.RemoteAddress, "*"),
    remotePort: numberOrNull(row.RemotePort),
    state: String(row.State || (protocol === "UDP" ? "BOUND" : "UNKNOWN")),
    pid: numberOrNull(row.OwningProcess),
    processName: "",
    command: "",
  };
}

function portLinePattern(port) {
  return new RegExp(`:${port}(?:[^0-9]|\\s|$)`);
}

async function inspectWithNetstat(port) {
  const { stdout } = await runCommand(NETSTAT_PATH, ["-ano"], { timeout: 8000 });
  const linePattern = portLinePattern(port);
  return stdout
    .split(/\r?\n/)
    .filter((line) => linePattern.test(line))
    .map(parseNetstatLine)
    .filter((record) => record && matchesPort(record, port));
}

function parseNetstatLine(line) {
  const parts = line.trim().split(/\s+/);
  if (parts.length === 0) {
    return null;
  }

  const protocol = parts[0].toUpperCase();
  let local;
  let remote;
  let state;
  let pidText;

  if (protocol === "TCP" && parts.length >= 5) {
    [, local, remote, state, pidText] = parts;
  } else if (protocol === "UDP" && parts.length >= 4) {
    [, local, remote, pidText] = parts;
    state = "BOUND";
  } else {
    return null;
  }

  const localEndpoint = splitEndpoint(local);
  if (!localEndpoint || !localEndpoint.port) {
    return null;
  }

  const remoteEndpoint = splitEndpoint(remote) || { address: "*", port: null };
  return {
    protocol,
    localAddress: localEndpoint.address,
    localPort: localEndpoint.port,
    remoteAddress: remoteEndpoint.address,
    remotePort: remoteEndpoint.port,
    state,
    pid: numberOrNull(pidText),
    processName: "",
    command: "",
  };
}

function matchesPort(record, port) {
  return record.localPort === port || (record.protocol === "TCP" && record.remotePort === port);
}

function splitEndpoint(endpoint) {
  const text = String(endpoint || "").replace(/^\[/, "").replace(/\]$/, "");
  if (!text || text === "*" || text === "*:*") {
    return { address: "*", port: null };
  }

  const index = text.lastIndexOf(":");
  if (index < 0) {
    return { address: text, port: null };
  }

  const address = text.slice(0, index) || "*";
  const portText = text.slice(index + 1);
  return {
    address,
    port: portText === "*" ? null : numberOrNull(portText),
  };
}

function mergePortRecords(primary, secondary) {
  const seen = new Set();
  const merged = [];
  for (const record of [...primary, ...secondary]) {
    const key = [
      record.protocol,
      record.localAddress,
      record.localPort,
      record.remoteAddress,
      record.remotePort ?? "",
      record.state,
      record.pid ?? "",
    ].join("|");
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    merged.push(record);
  }
  return merged;
}

async function getProcessNameMap() {
  const now = Date.now();
  if (cachedTasklistMap && now - cachedTasklistAt < TASKLIST_CACHE_MS) {
    return cachedTasklistMap;
  }

  const names = new Map();
  try {
    const { stdout } = await runCommand(TASKLIST_PATH, ["/FO", "CSV", "/NH"], { timeout: 8000 });
    for (const line of stdout.split(/\r?\n/)) {
      const row = parseCsvRow(line);
      if (row.length >= 2) {
        const pid = Number(row[1]);
        if (Number.isInteger(pid) && pid > 0) {
          names.set(pid, row[0]);
        }
      }
    }
  } catch {
    // 进程名解析失败时保留 PID 占位。
  }

  cachedTasklistMap = names;
  cachedTasklistAt = now;
  return names;
}

async function attachProcessNames(records) {
  if (records.length === 0) {
    return;
  }

  const names = await getProcessNameMap();
  for (const record of records) {
    if (!record.pid) {
      continue;
    }
    record.processName = names.get(record.pid) || (record.pid === 4 ? "System" : `PID ${record.pid}`);
    record.command = record.processName;
  }
}

function parseCsvRow(line) {
  const text = String(line || "").trim();
  if (!text || text.startsWith("INFO:")) {
    return [];
  }

  const columns = [];
  let current = "";
  let inQuotes = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    const next = text[index + 1];

    if (char === '"' && inQuotes && next === '"') {
      current += '"';
      index += 1;
    } else if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === "," && !inQuotes) {
      columns.push(current.trim());
      current = "";
    } else {
      current += char;
    }
  }

  columns.push(current.trim());
  return columns;
}

async function killProcesses(inputPids) {
  const privilege = await getPrivilegeInfo();
  if (!privilege.isElevated) {
    return {
      ok: false,
      message: "需要管理员权限才能终止进程，请以管理员身份运行。",
      results: [],
    };
  }

  const pids = [
    ...new Set(
      (Array.isArray(inputPids) ? inputPids : [])
        .map((value) => Number(value))
        .filter((pid) => Number.isInteger(pid) && pid > 0),
    ),
  ];

  if (pids.length === 0) {
    return { ok: false, message: "未选择可终止的进程。", results: [] };
  }

  const results = [];
  for (const pid of pids) {
    results.push({ pid, ...(await killProcess(pid)) });
  }

  const failed = results.filter((item) => !item.ok);
  if (failed.length === 0) {
    return {
      ok: true,
      message: `已成功终止 ${results.length} 个进程。`,
      results,
    };
  }

  return {
    ok: false,
    message: `已处理 ${results.length} 个进程，${failed.length} 个失败。`,
    results,
  };
}

async function killProcess(inputPid) {
  const privilege = await getPrivilegeInfo();
  if (!privilege.isElevated) {
    return {
      ok: false,
      message: "需要管理员权限才能终止进程，请以管理员身份运行。",
    };
  }

  const pid = Number(inputPid);
  if (!Number.isInteger(pid) || pid <= 0) {
    throw new Error("PID 无效。");
  }
  if (pid === 4) {
    return {
      ok: false,
      message: "PID 4 是 Windows System/HTTP.sys，不能直接终止。",
    };
  }

  try {
    const { stdout, stderr } = await runCommand("taskkill.exe", ["/PID", String(pid), "/F"]);
    const message = (stdout || stderr || `已终止 PID ${pid}。`).trim();
    return { ok: true, message };
  } catch (error) {
    const message = String(error.stderr || error.stdout || error.message || "终止失败").trim();
    return { ok: false, message };
  }
}

const STATE_LABELS = {
  CLOSED: "已关闭",
  LISTEN: "监听",
  LISTENING: "监听",
  SYNSENT: "同步已发送",
  SYNRECEIVED: "同步已接收",
  ESTABLISHED: "已建立",
  FINWAIT1: "终止等待 1",
  FINWAIT2: "终止等待 2",
  CLOSEWAIT: "关闭等待",
  CLOSING: "正在关闭",
  LASTACK: "最后确认",
  TIMEWAIT: "时间等待",
  DELETETCB: "删除 TCB",
  BOUND: "已绑定",
  UNKNOWN: "未知",
};

function normalizeStateKey(state) {
  const key = String(state || "")
    .toUpperCase()
    .replace(/[_\s-]/g, "");
  return key || "UNKNOWN";
}

function translateState(state) {
  const key = normalizeStateKey(state);
  if (key === "UNKNOWN" && !state) {
    return "未知";
  }
  return STATE_LABELS[key] || String(state);
}

function classifyRecord(record, privilege) {
  const state = normalizeStateKey(record.state);
  if (state === "TIMEWAIT") {
    return "time_wait";
  }
  if (state === "CLOSEWAIT") {
    return "close_wait";
  }
  if (record.pid === 4) {
    return "http_sys";
  }
  if (record.pid) {
    return "user_process";
  }
  if (!privilege.isElevated) {
    return "permission_limited";
  }
  return "unknown";
}

function occupancyLabel(type) {
  return {
    user_process: "应用进程",
    http_sys: "系统服务",
    time_wait: "等待回收",
    close_wait: "连接异常",
    permission_limited: "权限受限",
    unknown: "未知",
  }[type];
}

function buildAdvice(type) {
  return {
    user_process: "管理员权限下可终止对应进程释放端口；请先确认不是正在使用的重要服务。",
    http_sys: "该端口由 PID 4/System/HTTP.sys 持有，不能直接终止，需要用 netsh 定位具体服务。",
    time_wait: "这是 TCP 正常回收状态，通常等待系统自动释放，不能直接终止。",
    close_wait: "CLOSE_WAIT 通常表示应用未正常关闭连接，建议检查或终止对应应用进程。",
    permission_limited: "当前权限不足，可能无法看到完整 PID。请尝试以管理员身份运行。",
    unknown: "暂时无法准确分类，请结合原始端口状态继续诊断。",
  }[type];
}

function canKill(record, occupancyType, privilege) {
  if (!privilege.isElevated || !record.pid) {
    return false;
  }
  if (["http_sys", "time_wait", "permission_limited"].includes(occupancyType)) {
    return false;
  }
  return occupancyType === "user_process";
}

function normalizeAddress(value, fallback = "*") {
  const text = String(value || "").trim();
  return text || fallback;
}

function numberOrNull(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const number = Number(value);
  return Number.isInteger(number) ? number : null;
}

module.exports = {
  inspectPort,
  killProcess,
  killProcesses,
  getPrivilegeInfo,
};
