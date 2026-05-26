const state = {
  records: [],
  currentPort: 5173,
  privilege: null,
  sortKey: null,
  sortDir: "asc",
  selectedPids: new Set(),
};

const ICON_STOP = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 21 7v10l-9 5-9-5V7l9-5Zm0 2.3L5 8.2v7.6l7 3.9 7-3.9V8.2l-7-3.9Zm-3 6.2 1.5-1.5 1.5 1.5L13.5 9 15 10.5 13.5 12l1.5 1.5-1.5 1.5-1.5-1.5-1.5 1.5L9 13.5l1.5-1.5L9 10.5Z" /></svg>`;

const ICON_QUERY = `<svg viewBox="0 0 1024 1024" aria-hidden="true"><path fill="currentColor" d="M1023.999898 513.331149v1.024A511.999949 511.999949 0 1 1 511.999949 0a519.372748 519.372748 0 0 1 89.804791 7.987199h1.536a38.297596 38.297596 0 0 1-13.823999 75.366393h-1.4336a435.199956 435.199956 0 1 0 359.116764 430.079957 38.399996 38.399996 0 0 1 76.799993 0z"/><path fill="currentColor" d="M957.542304 351.334365m-38.399996 0a38.399996 38.399996 0 1 0 76.799992 0 38.399996 38.399996 0 1 0-76.799992 0Z"/><path fill="currentColor" d="M875.724712 208.691179m-38.399996 0a38.399996 38.399996 0 1 0 76.799993 0 38.399996 38.399996 0 1 0-76.799993 0Z"/><path fill="currentColor" d="M750.079925 102.60479m-38.399996 0a38.399996 38.399996 0 1 0 76.799992 0 38.399996 38.399996 0 1 0-76.799992 0Z"/><path fill="currentColor" d="M836.638636 807.167919L1004.3903 951.807905a39.833596 39.833596 0 0 1 4.147199 56.176634l-1.46432 1.71008a39.833596 39.833596 0 0 1-56.186874 4.1472L783.155122 869.201833l53.483514-62.033914z"/></svg>`;

let queryButtonDefaultHtml = "";

const FOOTER_TIPS = [
  "终止进程需要管理员权限，请从托盘以管理员身份打开。",
  "系统进程、HTTP 服务及部分连接无法终止，请确认后再操作。",
];
const FOOTER_TIP_INTERVAL_MS = 6000;
const FOOTER_TIP_SCROLL_MS = 480;

const elements = {
  permissionPill: document.querySelector("#permissionPill"),
  permissionText: document.querySelector("#permissionText"),
  queryForm: document.querySelector("#queryForm"),
  portInput: document.querySelector("#portInput"),
  clearInput: document.querySelector("#clearInput"),
  queryButton: document.querySelector("#queryButton"),
  recordCount: document.querySelector("#recordCount"),
  resultBody: document.querySelector("#resultBody"),
  sortButtons: document.querySelectorAll(".table-sort"),
  batchBar: document.querySelector("#batchBar"),
  selectAllKillable: document.querySelector("#selectAllKillable"),
  selectAllKillableHead: document.querySelector("#selectAllKillableHead"),
  killSelectedBtn: document.querySelector("#killSelectedBtn"),
  killAllKillableBtn: document.querySelector("#killAllKillableBtn"),
  modalRoot: document.querySelector("#modalRoot"),
  modalBackdrop: document.querySelector("#modalBackdrop"),
  modalIcon: document.querySelector("#modalIcon"),
  modalTitle: document.querySelector("#modalTitle"),
  modalMessage: document.querySelector("#modalMessage"),
  modalList: document.querySelector("#modalList"),
  modalClose: document.querySelector("#modalClose"),
  modalCancel: document.querySelector("#modalCancel"),
  modalConfirm: document.querySelector("#modalConfirm"),
  footerTipTrack: document.querySelector("#footerTipTrack"),
};

const MODAL_ICONS = {
  info: `<svg viewBox="0 0 1024 1024"><path d="M535.272727 602.763636V265.309091c0-13.963636-9.309091-23.272727-23.272727-23.272727s-23.272727 9.309091-23.272727 23.272727v337.454545c0 13.963636 9.309091 23.272727 23.272727 23.272728s23.272727-9.309091 23.272727-23.272728z"/><path d="M512 726.109091m-32.581818 0a32.581818 32.581818 0 1 0 65.163636 0 32.581818 32.581818 0 1 0-65.163636 0Z"/><path d="M923.927273 209.454545c-6.981818-9.309091-23.272727-11.636364-32.581818-4.654545-9.309091 6.981818-11.636364 23.272727-4.654546 32.581818C947.2 316.509091 977.454545 411.927273 977.454545 512c0 256-209.454545 465.454545-465.454545 465.454545S46.545455 768 46.545455 512 256 46.545455 512 46.545455c100.072727 0 195.490909 30.254545 274.618182 90.763636 9.309091 6.981818 25.6 4.654545 32.581818-4.654546s4.654545-25.6-4.654545-32.581818C726.109091 34.909091 621.381818 0 512 0 230.4 0 0 230.4 0 512s230.4 512 512 512 512-230.4 512-512c0-109.381818-34.909091-214.109091-100.072727-302.545455z"/></svg>`,
  danger: `<svg viewBox="0 0 1024 1024"><path d="M868.7 211c-0.1 0-0.2-0.1-0.2-0.1-80-20.2-151.3-60.5-219.9-92.3-45.7-20.2-80-54.8-145.7-54.8h-3c-19.9 2.9-31.3 5.8-45.5 11.5-97.1 43.2-185.7 106.7-299.9 135.5h-0.2c-17.1 2.9-28.5 20.2-28.5 37.5C134.4 663.6 311.5 828 494.4 952c11.4 8.7 25.7 8.7 40 0C743 825.1 888.7 580 897.3 248.3c-0.2-17.1-11.5-31.5-28.6-37.3zM576.1 703.9c0 35.3-28.6 63.9-63.9 63.9h-0.2c-35.3 0-63.9-28.6-63.9-63.9S476.7 640 512 640h0.2c35.3 0 63.9 28.6 63.9 63.9z m0.4-191.6c0 35.5-28.7 64.2-64.2 64.2s-64.2-28.7-64.2-64.2V320.2c0-35.5 28.7-64.2 64.2-64.2s64.2 28.7 64.2 64.2v192.1z"/></svg>`,
  success: `<svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 1 1 0 20 10 10 0 0 1 0-20Zm4.3 7.7-5.5 5.5-2.8-2.8-1.4 1.4 4.2 4.2 6.9-6.9-1.4-1.4Z" /></svg>`,
};

let modalResolver = null;

function bindModal() {
  const finish = (value) => {
    if (!modalResolver) return;
    const resolve = modalResolver;
    modalResolver = null;
    elements.modalRoot.hidden = true;
    resolve(value);
  };

  elements.modalConfirm.addEventListener("click", () => finish(true));
  elements.modalCancel.addEventListener("click", () => finish(false));
  elements.modalClose.addEventListener("click", () => finish(false));
  elements.modalBackdrop.addEventListener("click", () => finish(false));

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !elements.modalRoot.hidden) {
      finish(false);
    }
  });
}

function showModal(options) {
  const {
    title = "提示",
    message = "",
    items = [],
    confirmText = "确定",
    cancelText = "取消",
    showCancel = true,
    variant = "info",
    confirmVariant = "primary",
  } = options;

  elements.modalTitle.textContent = title;
  elements.modalMessage.textContent = message;
  elements.modalMessage.hidden = !message;
  elements.modalConfirm.textContent = confirmText;
  elements.modalCancel.textContent = cancelText;
  elements.modalCancel.hidden = !showCancel;
  elements.modalIcon.className = `modal-icon${variant === "danger" ? " is-danger" : ""}${variant === "success" ? " is-success" : ""}${variant === "info" ? " is-info" : ""}`;
  elements.modalIcon.innerHTML = MODAL_ICONS[variant] || MODAL_ICONS.info;
  elements.modalConfirm.className = `modal-btn ${confirmVariant === "danger" ? "danger" : "primary"}`;
  elements.modalRoot.dataset.variant = variant;

  if (items.length > 0) {
    elements.modalList.hidden = false;
    elements.modalList.innerHTML = items
      .map(
        (item) =>
          `<li><span class="pid-tag">PID ${escapeHtml(item.pid)}</span><span class="process-name">${escapeHtml(item.processName || "未知进程")}</span></li>`,
      )
      .join("");
  } else {
    elements.modalList.hidden = true;
    elements.modalList.innerHTML = "";
  }

  elements.modalRoot.hidden = false;
  elements.modalConfirm.focus();

  return new Promise((resolve) => {
    modalResolver = resolve;
  });
}

function showAlert(title, message, variant = "info") {
  return showModal({
    title,
    message,
    showCancel: false,
    confirmText: "知道了",
    variant,
  });
}

function showKillConfirm(uniquePids) {
  const items = uniquePids.map((pid) => {
    const record = state.records.find((item) => item.pid === pid);
    return { pid, processName: record?.processName || "未知进程" };
  });

  return showModal({
    title: "确认终止进程",
    message: `即将终止 ${uniquePids.length} 个进程，此操作不可撤销，请确认后继续。`,
    items,
    confirmText: "确认终止",
    cancelText: "取消",
    variant: "danger",
    confirmVariant: "danger",
  });
}

function buildFooterTipTrack() {
  if (!elements.footerTipTrack) {
    return;
  }

  elements.footerTipTrack.replaceChildren(
    ...FOOTER_TIPS.map((text) => {
      const line = document.createElement("span");
      line.className = "footer-tip-line";
      line.textContent = text;
      return line;
    }),
  );
}

function scrollFooterTip() {
  const track = elements.footerTipTrack;
  const firstLine = track?.firstElementChild;
  if (!track || !firstLine) {
    return;
  }

  const step = firstLine.offsetHeight;
  track.style.transition = `transform ${FOOTER_TIP_SCROLL_MS}ms ease`;
  track.style.transform = `translateY(-${step}px)`;

  const onDone = () => {
    track.removeEventListener("transitionend", onDone);
    track.style.transition = "none";
    track.style.transform = "";
    track.appendChild(firstLine);
    void track.offsetHeight;
    track.style.transition = "";
  };

  track.addEventListener("transitionend", onDone);
}

function bindFooterTips() {
  if (!elements.footerTipTrack) {
    return;
  }

  buildFooterTipTrack();

  if (FOOTER_TIPS.length >= 2) {
    setInterval(scrollFooterTip, FOOTER_TIP_INTERVAL_MS);
  }
}

async function boot() {
  queryButtonDefaultHtml = elements.queryButton.innerHTML;
  bindEvents();
  bindModal();
  bindWindowControls();
  bindFooterTips();
  await refreshPrivilege();
  updateSortHeaders();
  updateCount();
}

function bindWindowControls() {
  const minimize = document.querySelector("#winMinimize");
  const maximize = document.querySelector("#winMaximize");
  const close = document.querySelector("#winClose");

  minimize?.addEventListener("click", () => window.conchport.minimizeWindow());
  maximize?.addEventListener("click", async () => {
    const result = await window.conchport.toggleMaximizeWindow();
    maximize.textContent = result.maximized ? "❐" : "□";
    maximize.setAttribute("aria-label", result.maximized ? "还原" : "最大化");
  });
  close?.addEventListener("click", () => window.conchport.closeWindow());
}

function bindEvents() {
  elements.queryForm.addEventListener("submit", (event) => {
    event.preventDefault();
    inspectCurrentPort();
  });

  elements.clearInput.addEventListener("click", () => {
    elements.portInput.value = "";
    elements.portInput.focus();
  });

  document.querySelectorAll("[data-port]").forEach((button) => {
    button.addEventListener("click", () => {
      elements.portInput.value = button.dataset.port;
      inspectCurrentPort();
    });
  });

  window.conchport.onQuickInspect((port) => {
    elements.portInput.value = String(port);
    inspectCurrentPort();
  });

  elements.sortButtons.forEach((button) => {
    button.addEventListener("click", () => toggleSort(button.dataset.sortKey));
  });

  elements.selectAllKillable?.addEventListener("change", (event) => toggleSelectAll(event.target.checked));
  elements.selectAllKillableHead?.addEventListener("change", (event) => toggleSelectAll(event.target.checked));
  elements.killSelectedBtn?.addEventListener("click", () => killSelectedProcesses());
  elements.killAllKillableBtn?.addEventListener("click", () => killAllKillableProcesses());
}

async function refreshPrivilege() {
  try {
    state.privilege = await window.conchport.getPrivilege();
    elements.permissionText.textContent = state.privilege.label;
    elements.permissionPill.classList.toggle("is-admin", state.privilege.isElevated);
  } catch {
    elements.permissionText.textContent = "权限未知";
    elements.permissionPill.classList.remove("is-admin");
  }
}

async function inspectCurrentPort() {
  const port = Number(elements.portInput.value.trim());
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    await showAlert("端口无效", "请输入 1-65535 之间的有效端口。");
    return;
  }

  state.currentPort = port;
  state.selectedPids = new Set();
  setLoading(true);

  try {
    const result = await window.conchport.inspectPort(port);
    state.records = result.records;
    state.sortKey = null;
    state.sortDir = "asc";
    updateSortHeaders();
    renderRecords(result.records.length === 0 ? "该端口当前未发现占用" : "输入端口号并点击查询");
    updateCount();
  } catch (error) {
    const message = String(error.message || error);
    state.records = [];
    renderRecords(message);
    updateCount();
    await showAlert("查询失败", message, "danger");
  } finally {
    setLoading(false);
  }
}

function updateCount() {
  const processCount = new Set(state.records.map((item) => item.pid).filter(Boolean)).size;
  const connectionText = `共 ${state.records.length} 条连接`;
  const processText = processCount > 0 ? `，${processCount} 个进程` : "";
  elements.recordCount.innerHTML = `<span class="bar-icon" aria-hidden="true"></span>${connectionText}${processText}`;
}

function toggleSort(key) {
  if (state.sortKey === key) {
    state.sortDir = state.sortDir === "asc" ? "desc" : "asc";
  } else {
    state.sortKey = key;
    state.sortDir = "asc";
  }
  updateSortHeaders();
  renderRecords();
}

function updateSortHeaders() {
  elements.sortButtons.forEach((button) => {
    const active = button.dataset.sortKey === state.sortKey;
    button.classList.toggle("is-active", active);
    button.classList.toggle("is-asc", active && state.sortDir === "asc");
    button.classList.toggle("is-desc", active && state.sortDir === "desc");
  });
}

function getSortedRecords() {
  if (!state.sortKey) {
    return state.records;
  }
  const dir = state.sortDir === "asc" ? 1 : -1;
  return [...state.records].sort((a, b) => {
    const left = String(a[state.sortKey] ?? "").toLowerCase();
    const right = String(b[state.sortKey] ?? "").toLowerCase();
    return left.localeCompare(right, "zh-CN", { numeric: true }) * dir;
  });
}

function renderRecords(emptyHint = "输入端口号并点击查询") {
  elements.resultBody.innerHTML = "";

  if (state.records.length === 0) {
    elements.resultBody.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">${ICON_QUERY}</div>
        <strong>暂无查询结果</strong>
        <span>${escapeHtml(emptyHint)}</span>
      </div>
    `;
    updateBatchBar();
    return;
  }

  for (const record of getSortedRecords()) {
    const row = document.createElement("div");
    row.className = "result-table result-row";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.disabled = !record.canKill || !record.pid;
    checkbox.checked = Boolean(record.pid && state.selectedPids.has(record.pid));
    checkbox.addEventListener("change", () => {
      if (!record.pid) return;
      if (checkbox.checked) {
        state.selectedPids.add(record.pid);
      } else {
        state.selectedPids.delete(record.pid);
      }
      updateBatchBar();
      syncRowChecks();
    });

    const checkLabel = document.createElement("label");
    checkLabel.className = "row-check";
    checkLabel.appendChild(checkbox);

    const button = document.createElement("button");
    button.type = "button";
    button.className = "kill-button";
    button.disabled = !record.canKill;
    button.innerHTML = record.canKill
      ? `<span>终止进程</span>`
      : state.privilege?.isElevated
        ? "不可操作"
        : "禁用";
    if (record.canKill) {
      button.addEventListener("click", () => killProcessesByPids([record.pid]));
    }

    row.innerHTML = `
      <span>${escapeHtml(record.protocol || "-")}</span>
      <span><span class="state-pill state-${escapeHtml(record.stateKey || "unknown").toLowerCase()}">${escapeHtml(record.stateLabel || record.state || "-")}</span></span>
      <span data-pid-cell>${record.pid || "-"}</span>
      <span class="process-cell" title="${escapeHtml(record.advice || "")}">
        <strong>${escapeHtml(record.processName || "-")}</strong>
        <small>${escapeHtml(record.localAddress)}:${record.localPort}</small>
      </span>
      <span>${escapeHtml(record.occupancyLabel || "未知")}</span>
    `;
    row.insertBefore(checkLabel, row.firstChild);
    row.appendChild(button);
    elements.resultBody.appendChild(row);
  }

  updateBatchBar();
}

function getKillablePids() {
  return [...new Set(state.records.filter((record) => record.canKill && record.pid).map((record) => record.pid))];
}

function toggleSelectAll(checked) {
  state.selectedPids = checked ? new Set(getKillablePids()) : new Set();
  updateBatchBar();
  syncRowChecks();
}

function syncRowChecks() {
  elements.resultBody.querySelectorAll(".result-row").forEach((row) => {
    const pid = Number(row.querySelector("[data-pid-cell]")?.textContent);
    const checkbox = row.querySelector("input[type='checkbox']");
    if (checkbox && Number.isInteger(pid)) {
      checkbox.checked = state.selectedPids.has(pid);
    }
  });
}

function updateBatchBar() {
  const killablePids = getKillablePids();
  const selectedPids = [...state.selectedPids].filter((pid) => killablePids.includes(pid));
  const allSelected = killablePids.length > 0 && killablePids.every((pid) => state.selectedPids.has(pid));

  elements.batchBar.hidden = state.records.length === 0 || !state.privilege?.isElevated;
  elements.killSelectedBtn.disabled = selectedPids.length === 0;
  elements.killAllKillableBtn.disabled = killablePids.length === 0;
  elements.killSelectedBtn.textContent = selectedPids.length > 0 ? `终止选中 (${selectedPids.length})` : "终止选中";
  elements.killAllKillableBtn.textContent =
    killablePids.length > 0 ? `全部终止 (${killablePids.length})` : "全部终止";

  [elements.selectAllKillable, elements.selectAllKillableHead].forEach((checkbox) => {
    if (!checkbox) return;
    checkbox.checked = allSelected;
    checkbox.indeterminate = selectedPids.length > 0 && !allSelected;
  });
}

async function killSelectedProcesses() {
  await killProcessesByPids([...state.selectedPids]);
}

async function killAllKillableProcesses() {
  await killProcessesByPids(getKillablePids());
}

async function killProcessesByPids(pids) {
  if (!state.privilege?.isElevated) {
    await showAlert("权限不足", "终止进程需要管理员权限，请从托盘以管理员身份打开。", "info");
    return;
  }

  const uniquePids = [...new Set(pids.filter((pid) => Number.isInteger(pid) && pid > 0))];
  if (uniquePids.length === 0) {
    await showAlert("无法终止", "没有可终止的进程。");
    return;
  }

  if (!(await showKillConfirm(uniquePids))) {
    return;
  }

  const result = await window.conchport.killProcesses(uniquePids);
  await showAlert(result.ok ? "终止成功" : "终止失败", result.message, result.ok ? "success" : "danger");
  if (result.ok) {
    state.selectedPids = new Set();
    inspectCurrentPort();
  }
}

function setLoading(isLoading) {
  elements.queryButton.disabled = isLoading;
  elements.queryButton.innerHTML = isLoading ? "查询中..." : queryButtonDefaultHtml;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

boot();
