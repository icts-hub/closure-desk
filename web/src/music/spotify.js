/**
 * Spotify OAuth 2.0 (Authorization Code + PKCE S256) 纯前端客户端：
 * - 无需后端存储 client_secret；令牌仅存于访客自己的 localStorage；
 * - 支持读取当前播放状态（歌名、歌手、专辑、封面、进度、设备名）及远程控播（Premium）；
 * - 若未配置 SPOTIFY_CLIENT_ID / VITE_SPOTIFY_CLIENT_ID，则保持静默禁用状态，不打扰访客。
 */

import { siteBase } from "../blog/content.ts";

const AUTH_ENDPOINT = "https://accounts.spotify.com/authorize";
const TOKEN_ENDPOINT = "https://accounts.spotify.com/api/token";
const PLAYER_ENDPOINT = "https://api.spotify.com/v1/me/player";
const SCOPES = "user-read-playback-state user-modify-playback-state user-read-currently-playing";

const TOKEN_STORAGE_KEY = "closure-desk:spotify:v1";
const PKCE_STATE_KEY = "closure-desk:spotify:pkce_state";
const PKCE_VERIFIER_KEY = "closure-desk:spotify:pkce_verifier";

const ACTIVE_POLL_MS = 4000;
const BG_POLL_MS = 12000;

function base64UrlEncode(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function randomBase64Url(byteLen = 48) {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return base64UrlEncode(bytes);
}

async function sha256Base64Url(input) {
  const data = new TextEncoder().encode(input);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return base64UrlEncode(new Uint8Array(hash));
}

function readStoredTokens() {
  try {
    const raw = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.accessToken !== "string") return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeStoredTokens(tokens) {
  try {
    if (tokens) localStorage.setItem(TOKEN_STORAGE_KEY, JSON.stringify(tokens));
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // 隐私模式或存储受限时忽略
  }
}

function getRedirectUri() {
  // Spotify 要求 Redirect URI 与 Dashboard 中登记的值完全一致（如 https://icts-blog.pages.dev/）
  try {
    return new URL("./", siteBase).href;
  } catch {
    return `${globalThis.location.origin}/`;
  }
}

async function resolveClientId(explicitId = "") {
  const fromArg = String(explicitId || "").trim();
  if (fromArg) return fromArg;

  try {
    const fromEnv = String(import.meta.env?.VITE_SPOTIFY_CLIENT_ID || "").trim();
    if (fromEnv) return fromEnv;
  } catch {}

  try {
    const res = await fetch(new URL("api/spotify-config", siteBase).href, {
      method: "GET",
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return "";
    const data = await res.json();
    return typeof data?.clientId === "string" ? data.clientId.trim() : "";
  } catch {
    return "";
  }
}

export function createSpotifyClient({ clientId: explicitClientId = "" } = {}) {
  let clientId = "";
  let tokens = readStoredTokens();
  let pollTimer = null;
  let tickTimer = null;
  let lastTickAt = 0;
  let activeView = false;
  let rateLimitUntil = 0;
  let refreshPromise = null;

  const listeners = new Set();
  const state = {
    configured: false,
    phase: tokens ? "connected" : "disconnected", // "unconfigured" | "disconnected" | "authorizing" | "connected"
    status: "idle", // "idle" | "playing" | "paused"
    title: "",
    artist: "",
    album: "",
    cover: "",
    deviceName: "",
    position: 0,
    duration: 0,
    notice: "",
  };

  function emit() {
    const snap = { ...state };
    for (const fn of listeners) {
      try {
        fn(snap);
      } catch {}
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

  function stopPolling() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function restartPolling() {
    stopPolling();
    if (state.phase !== "connected") return;
    if (typeof document !== "undefined" && document.hidden) return;
    const interval = activeView ? ACTIVE_POLL_MS : BG_POLL_MS;
    pollTimer = setInterval(() => {
      if (typeof document !== "undefined" && document.hidden) return;
      void pollNowPlaying();
    }, interval);
  }

  function clearSession(notice = "") {
    tokens = null;
    writeStoredTokens(null);
    stopPolling();
    stopTick();
    state.phase = state.configured ? "disconnected" : "unconfigured";
    state.status = "idle";
    state.title = "";
    state.artist = "";
    state.album = "";
    state.cover = "";
    state.deviceName = "";
    state.position = 0;
    state.duration = 0;
    state.notice = notice;
    emit();
  }

  async function refreshAccessToken() {
    if (!tokens?.refreshToken || !clientId) {
      clearSession("授权已过期，请重新连接 Spotify");
      return null;
    }
    if (refreshPromise) return refreshPromise;

    refreshPromise = (async () => {
      try {
        const body = new URLSearchParams({
          grant_type: "refresh_token",
          refresh_token: tokens.refreshToken,
          client_id: clientId,
        });
        const res = await fetch(TOKEN_ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body,
        });
        if (!res.ok) {
          clearSession("Spotify 授权已失效，请重新登录");
          return null;
        }
        const data = await res.json();
        tokens = {
          accessToken: data.access_token,
          refreshToken: data.refresh_token || tokens.refreshToken,
          expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000,
        };
        writeStoredTokens(tokens);
        return tokens.accessToken;
      } catch {
        return null;
      } finally {
        refreshPromise = null;
      }
    })();

    return refreshPromise;
  }

  async function getValidAccessToken() {
    if (!tokens?.accessToken) return null;
    if (Date.now() >= (tokens.expiresAt || 0) - 60_000) {
      return refreshAccessToken();
    }
    return tokens.accessToken;
  }

  async function apiFetch(url, options = {}, retried = false) {
    const token = await getValidAccessToken();
    if (!token) return null;
    const res = await fetch(url, {
      ...options,
      headers: {
        ...(options.headers || {}),
        Authorization: `Bearer ${token}`,
      },
    });
    if (res.status === 401 && !retried) {
      const nextToken = await refreshAccessToken();
      if (!nextToken) return null;
      return apiFetch(url, options, true);
    }
    if (res.status === 429) {
      const retrySec = Number(res.headers.get("Retry-After")) || 5;
      rateLimitUntil = Date.now() + retrySec * 1000;
    }
    return res;
  }

  async function pollNowPlaying() {
    if (state.phase !== "connected" || Date.now() < rateLimitUntil) return;
    try {
      const res = await apiFetch(PLAYER_ENDPOINT, { method: "GET" });
      if (!res) return;
      if (res.status === 204) {
        state.status = "idle";
        state.title = "";
        state.artist = "";
        state.album = "";
        state.cover = "";
        state.deviceName = "";
        state.position = 0;
        state.duration = 0;
        syncTick();
        emit();
        return;
      }
      if (!res.ok) return;

      const data = await res.json();
      const item = data?.item;
      state.status = data?.is_playing ? "playing" : (item ? "paused" : "idle");
      state.title = item?.name || "";
      state.artist = Array.isArray(item?.artists)
        ? item.artists.map((a) => a?.name).filter(Boolean).join(" / ")
        : (item?.show?.publisher || "");
      state.album = item?.album?.name || item?.show?.name || "";
      const images = item?.album?.images || item?.images || [];
      state.cover = images[1]?.url || images[0]?.url || "";
      state.deviceName = data?.device?.name || "";
      state.position = Number.isFinite(data?.progress_ms) ? data.progress_ms / 1000 : 0;
      state.duration = Number.isFinite(item?.duration_ms) ? item.duration_ms / 1000 : 0;
      lastTickAt = Date.now();
      syncTick();
      emit();
    } catch {
      // 网络抖动时保留上次展示状态
    }
  }

  async function handleOAuthCallbackIfPresent() {
    if (typeof globalThis.location === "undefined") return false;
    const params = new URLSearchParams(globalThis.location.search);
    const code = params.get("code");
    const returnedState = params.get("state");
    const oauthErr = params.get("error");

    const savedState = sessionStorage.getItem(PKCE_STATE_KEY);
    const verifier = sessionStorage.getItem(PKCE_VERIFIER_KEY);
    if (!savedState || (!code && !oauthErr)) return false;

    // 立即清理 URL 中的一次性 code/state 参数，防止刷新重复换取
    const cleanUrl = new URL(globalThis.location.href);
    cleanUrl.searchParams.delete("code");
    cleanUrl.searchParams.delete("state");
    cleanUrl.searchParams.delete("error");
    globalThis.history?.replaceState?.({}, "", cleanUrl.pathname + cleanUrl.search + cleanUrl.hash);

    sessionStorage.removeItem(PKCE_STATE_KEY);
    sessionStorage.removeItem(PKCE_VERIFIER_KEY);

    if (oauthErr || !code || returnedState !== savedState || !verifier || !clientId) {
      state.notice = oauthErr === "access_denied" ? "已取消 Spotify 授权" : "Spotify 授权校验失败";
      state.phase = state.configured ? "disconnected" : "unconfigured";
      emit();
      return false;
    }

    state.phase = "authorizing";
    state.notice = "";
    emit();

    try {
      const body = new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: getRedirectUri(),
        client_id: clientId,
        code_verifier: verifier,
      });
      const res = await fetch(TOKEN_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      tokens = {
        accessToken: data.access_token,
        refreshToken: data.refresh_token || "",
        expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000,
      };
      writeStoredTokens(tokens);
      state.phase = "connected";
      state.notice = "";
      emit();
      await pollNowPlaying();
      restartPolling();
      return true;
    } catch {
      clearSession("Spotify 令牌换取失败，请检查 Redirect URI 配置");
      return false;
    }
  }

  async function init() {
    clientId = await resolveClientId(explicitClientId);
    state.configured = Boolean(clientId);
    if (!state.configured) {
      state.phase = "unconfigured";
      emit();
      return { configured: false, justConnected: false };
    }

    const justConnected = await handleOAuthCallbackIfPresent();
    if (!justConnected) {
      if (tokens?.accessToken) {
        state.phase = "connected";
        emit();
        void pollNowPlaying();
        restartPolling();
      } else {
        state.phase = "disconnected";
        emit();
      }
    }
    return { configured: true, justConnected };
  }

  async function login() {
    if (!clientId) return;
    const verifier = randomBase64Url(64);
    const challenge = await sha256Base64Url(verifier);
    const csrfState = randomBase64Url(24);
    sessionStorage.setItem(PKCE_STATE_KEY, csrfState);
    sessionStorage.setItem(PKCE_VERIFIER_KEY, verifier);

    const url = new URL(AUTH_ENDPOINT);
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("redirect_uri", getRedirectUri());
    url.searchParams.set("scope", SCOPES);
    url.searchParams.set("state", csrfState);
    url.searchParams.set("code_challenge_method", "S256");
    url.searchParams.set("code_challenge", challenge);
    globalThis.location.assign(url.toString());
  }

  async function sendCommand(cmd) {
    if (state.phase !== "connected") return false;
    let url = "";
    let method = "POST";
    if (cmd === "toggle") {
      method = "PUT";
      url = state.status === "playing" ? `${PLAYER_ENDPOINT}/pause` : `${PLAYER_ENDPOINT}/play`;
    } else if (cmd === "next") {
      url = `${PLAYER_ENDPOINT}/next`;
    } else if (cmd === "prev") {
      url = `${PLAYER_ENDPOINT}/previous`;
    } else {
      return false;
    }

    try {
      const res = await apiFetch(url, { method });
      if (!res) return false;
      if (res.status === 403) {
        state.notice = "仅展示（远程控播需 Spotify Premium）";
        emit();
        return false;
      }
      if (res.status === 404) {
        state.notice = "请先在任意设备打开 Spotify 客户端";
        emit();
        return false;
      }
      if (res.ok || res.status === 204) {
        state.notice = "";
        if (cmd === "toggle") {
          state.status = state.status === "playing" ? "paused" : "playing";
          syncTick();
          emit();
        }
        setTimeout(() => void pollNowPlaying(), 450);
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  function setActive(active) {
    activeView = Boolean(active);
    if (state.phase === "connected") {
      if (activeView) void pollNowPlaying();
      restartPolling();
    }
  }

  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        stopPolling();
      } else if (state.phase === "connected") {
        void pollNowPlaying();
        restartPolling();
      }
    });
  }

  return {
    get state() { return { ...state }; },
    get isConfigured() { return state.configured; },
    get isConnected() { return state.phase === "connected"; },
    init,
    login,
    logout: () => clearSession(""),
    sendCommand,
    pollNowPlaying,
    setActive,
    subscribe(fn) {
      listeners.add(fn);
      fn({ ...state });
      return () => listeners.delete(fn);
    },
  };
}
