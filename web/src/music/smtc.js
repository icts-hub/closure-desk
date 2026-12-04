/**
 * 本地 SMTC WebSocket 桥接客户端（ws://127.0.0.1:28990）：
 * - 老访客（localStorage.smtc_enabled === "1"）：页面加载时 300ms 静默直连，失败后经隐藏 iframe 拉起 blog-smtc://start 并 2.5s 内每 300ms 轮询；
 * - 划卡切入本地播放器时按已连接 / 已安装未运行 / 未安装三态无打扰接管；
 * - 划回塞壬唱片时不主动断开 WebSocket，避免触发本地桥接端 3 秒断连退出。
 */

export const SMTC_WS_URL = "ws://127.0.0.1:28990";
export const SMTC_SCHEME_URL = "blog-smtc://start";
export const SMTC_ENABLED_KEY = "smtc_enabled";
export const DEFAULT_BRIDGE_DOWNLOAD_URL =
  "https://github.com/icts-hub/closure-desk/releases/latest/download/bridge.exe";
export const LINUX_BRIDGE_DOWNLOAD_URL =
  "https://github.com/icts-hub/closure-desk/releases/latest/download/bridge-linux";
export const LINUX_ONE_LINER =
  `mkdir -p ~/.local/bin && curl -fsSL ${LINUX_BRIDGE_DOWNLOAD_URL} -o ~/.local/bin/blog-smtc-bridge && chmod +x ~/.local/bin/blog-smtc-bridge && nohup ~/.local/bin/blog-smtc-bridge >/dev/null 2>&1 &`;

/**
 * 识别访客操作系统并分流第二张 CD 卡策略：
 * - Windows 桌面：SMTC 桥接（bridge.exe）
 * - Linux 桌面：MPRIS2 桥接（bridge-linux）
 * - macOS / 移动端：零安装「本地碟片」纯浏览器本地音频模式（不展示无效 .exe 下载）
 */
export function detectBridgePlatform() {
  if (typeof navigator === "undefined") {
    return { os: "other", supportsBridge: false, mode: "local-disc" };
  }
  const ua = navigator.userAgent || "";
  const plat = navigator.userAgentData?.platform || navigator.platform || "";
  const isMobile = Boolean(navigator.userAgentData?.mobile) || /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  if (isMobile) {
    return { os: "mobile", supportsBridge: false, mode: "local-disc" };
  }
  if (/Win/i.test(plat) || /Windows/i.test(ua)) {
    return {
      os: "windows",
      supportsBridge: true,
      mode: "bridge",
      protocolLabel: "SMTC",
      fileName: "bridge.exe",
      downloadUrl: DEFAULT_BRIDGE_DOWNLOAD_URL,
      guideDesc: "下载后点击右上角文件即可自动接管（免安装、无黑框、仅监听本机 <code>127.0.0.1:28990</code>）。",
      inlineHint: "下载运行极简桥接端后自动接管本机播放器",
      downloadLabel: "下载 bridge.exe",
    };
  }
  if (/Linux|X11/i.test(plat) || /Linux/i.test(ua)) {
    return {
      os: "linux",
      supportsBridge: true,
      mode: "bridge",
      protocolLabel: "MPRIS",
      fileName: "bridge-linux",
      downloadUrl: LINUX_BRIDGE_DOWNLOAD_URL,
      installCmd: LINUX_ONE_LINER,
      guideDesc: "复制下方命令到终端回车即可自动下载、注册 <code>blog-smtc://</code> 并后台启动（仅监听本机 <code>127.0.0.1:28990</code>）：",
      inlineHint: "复制终端命令一键运行，或手动下载赋权后启动",
      downloadLabel: "下载 bridge-linux",
    };
  }
  return {
    os: /Mac/i.test(plat) || /Macintosh|Mac OS X/i.test(ua) ? "macos" : "other",
    supportsBridge: false,
    mode: "local-disc",
  };
}

const DIRECT_TIMEOUT_MS = 300;
const LAUNCH_POLL_INTERVAL_MS = 300;
const LAUNCH_POLL_WINDOW_MS = 2500;
const INSTALL_POLL_INTERVAL_MS = 1000;

function readSmtcEnabled() {
  try {
    return localStorage.getItem(SMTC_ENABLED_KEY) === "1";
  } catch {
    return false;
  }
}

function writeSmtcEnabled(enabled) {
  try {
    if (enabled) localStorage.setItem(SMTC_ENABLED_KEY, "1");
    else localStorage.removeItem(SMTC_ENABLED_KEY);
  } catch {
    // 隐私模式或存储受限时忽略
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function triggerProtocolLaunch() {
  if (typeof document === "undefined" || !document.body) return;
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;width:0;height:0;border:0;opacity:0;pointer-events:none;";
  frame.src = SMTC_SCHEME_URL;
  document.body.appendChild(frame);
  setTimeout(() => frame.remove(), 1500);
}

export function createSmtcClient({
  wsUrl = SMTC_WS_URL,
  downloadUrl = DEFAULT_BRIDGE_DOWNLOAD_URL,
} = {}) {
  let ws = null;
  let connectingPromise = null;
  let installPollTimer = null;
  let installProbeBusy = false;
  let tickTimer = null;
  let lastTickAt = 0;

  const listeners = new Set();
  const state = {
    phase: "idle", // "idle" | "launching" | "connected" | "guide"
    enabled: readSmtcEnabled(),
    status: "idle", // "idle" | "playing" | "paused" | "stopped"
    title: "",
    artist: "",
    album: "",
    cover: "",
    position: 0,
    duration: 0,
    downloadUrl,
  };

  function emit() {
    const snap = { ...state };
    for (const fn of listeners) {
      try {
        fn(snap);
      } catch {
        // 隔离订阅方异常
      }
    }
  }

  function stopTick() {
    if (tickTimer) {
      clearInterval(tickTimer);
      tickTimer = null;
    }
  }

  function syncTick() {
    if (state.phase === "connected" && state.status === "playing") {
      if (!tickTimer) {
        lastTickAt = Date.now();
        tickTimer = setInterval(() => {
          const now = Date.now();
          const dt = Math.max(0, (now - lastTickAt) / 1000);
          lastTickAt = now;
          const nextPos = state.duration > 0
            ? Math.min(state.duration, state.position + dt)
            : state.position + dt;
          if (Math.floor(nextPos) !== Math.floor(state.position)) {
            state.position = nextPos;
            emit();
          } else {
            state.position = nextPos;
          }
        }, 500);
      }
    } else {
      stopTick();
    }
  }

  function stopInstallPoll() {
    if (installPollTimer) {
      clearInterval(installPollTimer);
      installPollTimer = null;
    }
    installProbeBusy = false;
  }

  function attachSocket(socket) {
    ws = socket;
    stopInstallPoll();
    state.phase = "connected";
    state.enabled = true;
    writeSmtcEnabled(true);
    emit();

    socket.addEventListener("message", (event) => {
      if (ws !== socket) return;
      try {
        const data = JSON.parse(String(event.data || "{}"));
        state.status = typeof data.status === "string" ? data.status : "idle";
        state.title = typeof data.title === "string" ? data.title : "";
        state.artist = typeof data.artist === "string" ? data.artist : "";
        state.album = typeof data.album === "string" ? data.album : "";
        state.cover = typeof data.cover === "string" ? data.cover : "";
        state.position = Number.isFinite(Number(data.position)) ? Math.max(0, Number(data.position)) : 0;
        state.duration = Number.isFinite(Number(data.duration)) ? Math.max(0, Number(data.duration)) : 0;
        lastTickAt = Date.now();
        syncTick();
        emit();
      } catch {
        // 忽略非 JSON 消息
      }
    });

    socket.addEventListener("close", () => {
      if (ws !== socket) return;
      ws = null;
      stopTick();
      state.status = "idle";
      state.phase = "idle";
      emit();
    });

    socket.addEventListener("error", () => {
      // close 事件会统一回收状态
    });
  }

  function probeOnce(timeoutMs = DIRECT_TIMEOUT_MS) {
    if (ws && ws.readyState === WebSocket.OPEN) {
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      let settled = false;
      let socket;
      try {
        socket = new WebSocket(wsUrl);
      } catch {
        resolve(false);
        return;
      }

      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          socket.close();
        } catch {}
        resolve(false);
      }, timeoutMs);

      socket.addEventListener("open", () => {
        if (settled) {
          try {
            socket.close();
          } catch {}
          return;
        }
        settled = true;
        clearTimeout(timer);
        attachSocket(socket);
        resolve(true);
      });

      socket.addEventListener("error", () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try {
          socket.close();
        } catch {}
        resolve(false);
      });

      socket.addEventListener("close", () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(false);
      });
    });
  }

  async function connectWithAutoLaunch() {
    if (ws && ws.readyState === WebSocket.OPEN) return true;
    if (connectingPromise) return connectingPromise;

    connectingPromise = (async () => {
      // 1. 先 300ms 静默直连，已运行则零延迟接管
      if (await probeOnce(DIRECT_TIMEOUT_MS)) return true;

      // 2. 通过隐藏 iframe 静默拉起自定义协议 blog-smtc://start
      triggerProtocolLaunch();

      // 3. 2.5 秒内每 300ms 轮询连接一次
      const deadline = Date.now() + LAUNCH_POLL_WINDOW_MS;
      while (Date.now() < deadline) {
        await sleep(LAUNCH_POLL_INTERVAL_MS);
        if (ws && ws.readyState === WebSocket.OPEN) return true;
        const remain = Math.max(150, Math.min(DIRECT_TIMEOUT_MS, deadline - Date.now()));
        if (await probeOnce(remain)) return true;
      }
      return false;
    })().finally(() => {
      connectingPromise = null;
    });

    return connectingPromise;
  }

  /** 老访客页面加载时无感自动拉起；未开启 smtc_enabled 则零动作。 */
  async function autoConnectOnLoad() {
    state.enabled = readSmtcEnabled();
    if (!state.enabled) return false;
    const ok = await connectWithAutoLaunch();
    if (!ok && state.phase !== "connected") {
      state.phase = "idle";
      emit();
    }
    return ok;
  }

  /** 首次连接弹窗或卡片引导态开启期间，每 1 秒后台静默探测端口。 */
  function startInstallPoll() {
    if (ws && ws.readyState === WebSocket.OPEN) return;
    if (installPollTimer) return;
    const runProbe = async () => {
      if (installProbeBusy || (ws && ws.readyState === WebSocket.OPEN)) return;
      installProbeBusy = true;
      try {
        await probeOnce(650);
      } finally {
        installProbeBusy = false;
      }
    };
    void runProbe();
    installPollTimer = setInterval(runProbe, INSTALL_POLL_INTERVAL_MS);
  }

  /** 从塞壬唱片划入本地 SMTC 卡片后的连接编排（不弹全屏遮罩）。 */
  async function activateFromSlide() {
    if (ws && ws.readyState === WebSocket.OPEN) {
      state.phase = "connected";
      emit();
      return true;
    }

    state.enabled = readSmtcEnabled();
    if (state.enabled) {
      state.phase = "launching";
      emit();
      const ok = await connectWithAutoLaunch();
      if (ok) return true;
    }

    // 未安装或拉起超时：直接在卡片内切入极简引导态并后台每秒静默轮询
    state.phase = "guide";
    emit();
    startInstallPoll();
    return false;
  }

  /** 划回塞壬唱片时调用：停止安装轮询，但保持已有 WebSocket 不断开。 */
  function pauseGuidePolling() {
    stopInstallPoll();
  }

  function sendCommand(cmd) {
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    if (cmd !== "toggle" && cmd !== "next" && cmd !== "prev") return false;
    try {
      ws.send(cmd);
      return true;
    } catch {
      return false;
    }
  }

  function subscribe(fn) {
    listeners.add(fn);
    fn({ ...state });
    return () => listeners.delete(fn);
  }

  return {
    get state() {
      return { ...state };
    },
    get isConnected() {
      return Boolean(ws && ws.readyState === WebSocket.OPEN);
    },
    subscribe,
    autoConnectOnLoad,
    activateFromSlide,
    startInstallPoll,
    stopInstallPoll,
    pauseGuidePolling,
    sendCommand,
    triggerProtocolLaunch,
  };
}
