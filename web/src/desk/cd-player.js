import { escapeHtml } from "../blog/markup.js";
import { siteBase } from "../blog/content.ts";
import { readTimedStorage, writeTimedStorage } from "../api/cache.ts";
import { icon } from "../shared/icons.js";
import { readSetting, writeSetting } from "../shared/settings.js";
import { lyricAt, parseLyrics } from "../music/lyrics.js";
import { createPlaylist, playbackModes } from "../music/playlist.js";
import { createSmtcClient, detectBridgePlatform } from "../music/smtc.js";
import { createLocalDiscPlayer } from "../music/local-disc.js";
import { createSpotifyClient } from "../music/spotify.js";

const modeLabel = { sequence: "顺序播放", "repeat-one": "单曲循环", shuffle: "随机播放" };
const modeShort = { sequence: "顺序", "repeat-one": "单曲", shuffle: "随机" };
const modeIcon = { sequence: "sequence", "repeat-one": "repeat-one", shuffle: "shuffle" };
const TRACK_META_TTL_MS = 24 * 60 * 60 * 1000;
const TRACK_CACHE_PREFIX = `closure-desk:track:v1:${siteBase.href}:`;
const SLIDE_DEBOUNCE_MS = 200;

function formatTime(seconds) {
  const t = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}

/**
 * 挂载拟物双模式滑动 CD 盒播放器（塞壬唱片 ⇄ 本地 SMTC 桥接）+ 居中歌单浮窗：
 * - 支持触摸左右滑动、鼠标拖拽、横向滚轮或快捷切卡按钮在「塞壬唱片」与「本地播放器」间无缝切换；
 * - 切向本地 SMTC 时自动暂停网页 <audio> 并记住断点，200ms 防抖后触发无感拉起或卡片内引导；
 * - 划回塞壬唱片时保持本地 WebSocket 不断开，避免触发桥接端 3 秒空连退出；
 * - 新访客可点「连接本地」打开极简引导模态框；老访客（smtc_enabled=1）页面加载静默自动重连。
 */
export function mountCdPlayer({
  audio,
  cdRoot,
  barRoot,
  progressBar,
  modal,
  playlists: initialPlaylists = [],
  tracks: initialTracks = [],
  resolveTrack,
  ensureLibrary = null,
  smtcDownloadUrl = "",
  spotifyClientId = "",
}) {
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const emptyPlaylist = { id: "", name: "暂无歌单", subtitle: "暂未收录曲目", badge: "EMPTY", tracks: [] };

  let availablePlaylists = [];
  let activePlaylistDef = emptyPlaylist;
  let playlist = createPlaylist([], readSetting("music-mode-v2", "shuffle"));

  const platform = detectBridgePlatform();
  const useBridge = platform.supportsBridge;
  const resolvedDownloadUrl = smtcDownloadUrl || platform.downloadUrl || "";
  const smtc = useBridge ? createSmtcClient({ downloadUrl: resolvedDownloadUrl }) : null;
  const localDisc = useBridge ? null : createLocalDiscPlayer();
  const spotify = createSpotifyClient({ clientId: spotifyClientId });
  let activeDeck = "msr"; // "msr" | "smtc" | "spotify"
  let slideDebounceTimer = null;
  let savedMsrTime = 0;
  let savedMsrTrackId = "";
  let deckFlyAnim = null;
  let failedSmtcCover = "";
  let failedSpCover = "";

  function getDeckOrder() {
    return spotify.isConfigured ? ["msr", "smtc", "spotify"] : ["msr", "smtc"];
  }

  function nextDeckOf(current, stepDir = 1) {
    const list = getDeckOrder();
    const idx = Math.max(0, list.indexOf(current));
    return list[(idx + stepDir + list.length) % list.length];
  }

  function normalizeCoverDataUri(raw) {
    if (!raw) return "";
    // 兼容部分 Windows SMTC 返回的逗号分隔多 MIME 列表（如 data:image/jpeg,image/jpe;base64,...）
    return raw.replace(/^data:([^,;]+)[,;][^;]*;base64,/i, "data:$1;base64,");
  }

  cdRoot.innerHTML = `<div class="cd-deck-stack" id="cd-deck-stack" data-active-deck="msr" aria-label="双模式音乐播放器，左右滑动切换塞壬唱片与本地播放器">
    <div class="cd-case is-deck-top" id="cd-case" data-deck-card="msr">
      <button class="cd-disc-stage" id="cd-stage-open" type="button" aria-label="展开音乐播放器与歌单浮窗" title="点击展开播放器浮窗">
        <div class="cd-disc-slider" aria-hidden="true">
          <div class="cd-disc-rotor">
            <div class="cd-disc-grooves"></div>
            <div class="cd-disc-label"></div>
            <div class="cd-disc-hole"></div>
          </div>
        </div>
        <div class="cd-sleeve">
          <img id="cd-cover" alt="" referrerpolicy="no-referrer" hidden>
          <div class="cd-sleeve-fallback" aria-hidden="true">
            <div class="cd-fallback-ring"></div>
            <svg class="icon"><use href="#i-music"/></svg>
            <span>MSR</span>
          </div>
          <span class="cd-sleeve-hint" aria-hidden="true">浮窗 ↗</span>
        </div>
      </button>
      <div class="cd-meta">
        <div class="cd-head">
          <strong class="cd-title" id="cd-title"></strong>
          <div class="cd-head-right">
            <span class="cd-eq" aria-hidden="true">${"<i></i>".repeat(16)}</span>
            <span class="cd-time" id="cd-time">0:00 / 0:00</span>
          </div>
        </div>
        <p class="cd-lyric-line" id="cd-lyric-line">塞壬唱片 · Monster Siren</p>
        <div class="cd-seek-row" data-no-swipe>
          <input class="cd-seek" id="cd-seek" type="range" min="0" max="1000" value="0" aria-label="播放进度">
        </div>
        <div class="cd-controls">
          <button class="cd-btn" type="button" data-music-step="-1" aria-label="上一首" title="上一首">${icon("prev")}</button>
          <button class="cd-btn is-play" type="button" data-music-play aria-label="播放音乐" title="播放音乐">${icon("play")}</button>
          <button class="cd-btn" type="button" data-music-step="1" aria-label="下一首" title="下一首">${icon("next")}</button>
          <button class="cd-btn cd-mode" id="cd-mode" type="button" title="随机播放" aria-label="切换播放模式">${icon("shuffle")}</button>
          <button class="cd-btn cd-expand-btn" id="cd-open-modal" type="button" title="展开播放器与歌单" aria-label="展开播放器与歌单">${icon("playlist")}</button>
          <div class="cd-vol-wrap" data-no-swipe>
            <button class="cd-btn cd-mute-btn" id="cd-mute-btn" type="button" title="静音" aria-label="静音">${icon("volume")}</button>
            <input class="cd-vol" id="cd-vol" type="range" min="0" max="100" value="65" aria-label="音量">
          </div>
          <span class="cd-error" id="cd-error" hidden>暂不可播</span>
        </div>
        <div class="cd-deck-bar">
          <button class="cd-playlist-chip" id="cd-playlist-chip" type="button" title="点击切换歌单与查看队列">
            <span class="cd-pl-dot" aria-hidden="true"></span>
            <span id="cd-pl-name"></span>
            <span class="cd-pl-count" id="cd-pl-count"></span>
            <span class="cd-pl-arrow" aria-hidden="true">↗</span>
          </button>
          <div class="cd-deck-actions">
            <button class="cd-switch-pill" id="cd-smtc-entry" type="button" title="${useBridge ? `左滑或点击切换到本地 ${platform.protocolLabel} 播放器` : "左滑或点击切换到本地音频碟片"}">
              <i class="cd-smtc-dot" id="cd-smtc-dot" aria-hidden="true"></i>
              <span id="cd-smtc-entry-label">${useBridge ? "连接本地" : "⇄ 本地碟片"}</span>
            </button>
            <span class="cd-mode-tag" id="cd-mode-tag">随机</span>
          </div>
        </div>
      </div>
    </div>

    <div class="cd-case cd-case-smtc is-deck-back" id="cd-case-smtc" data-deck-card="smtc">
      <div class="cd-disc-stage is-smtc-stage" aria-hidden="true">
        <div class="cd-disc-slider">
          <div class="cd-disc-rotor">
            <div class="cd-disc-grooves"></div>
            <div class="cd-disc-label"></div>
            <div class="cd-disc-hole"></div>
          </div>
        </div>
        <div class="cd-sleeve">
          <img id="smtc-cover" alt="" hidden>
          <div class="cd-sleeve-fallback is-smtc" aria-hidden="true">
            <div class="cd-fallback-ring"></div>
            <svg class="icon"><use href="#i-music"/></svg>
            <span>${useBridge ? escapeHtml(platform.protocolLabel) : "DISC"}</span>
          </div>
        </div>
      </div>

      <div class="cd-meta">
        ${useBridge ? `
        <div class="smtc-panel" id="smtc-panel-player" hidden>
          <div class="cd-head">
            <strong class="cd-title" id="smtc-title">等待本地播放器</strong>
            <span class="cd-time" id="smtc-time">0:00 / 0:00</span>
          </div>
          <p class="cd-lyric-line" id="smtc-sub">本地 ${escapeHtml(platform.protocolLabel)} 已连接 · 等待播放曲目</p>
          <div class="cd-controls">
            <button class="cd-btn" type="button" data-smtc-cmd="prev" aria-label="本地上一首" title="上一首">${icon("prev")}</button>
            <button class="cd-btn is-play" type="button" data-smtc-cmd="toggle" id="smtc-play-btn" aria-label="本地播放/暂停" title="播放/暂停">${icon("play")}</button>
            <button class="cd-btn" type="button" data-smtc-cmd="next" aria-label="本地下一首" title="下一首">${icon("next")}</button>
            <span class="smtc-live-tag" id="smtc-live-tag">LIVE · ${escapeHtml(platform.protocolLabel)}</span>
          </div>
          <div class="cd-deck-bar">
            <span class="smtc-conn-pill"><i></i>本机直连</span>
            <button class="cd-switch-pill" type="button" data-deck-switch="msr" title="划回塞壬唱片">⇄ 塞壬唱片</button>
          </div>
        </div>

        <div class="smtc-panel smtc-panel-state" id="smtc-panel-loading" hidden>
          <div class="cd-head">
            <strong class="cd-title">正在连接本地播放器…</strong>
          </div>
          <p class="cd-lyric-line">正在通过 blog-smtc:// 静默唤起本地桥接</p>
          <div class="smtc-loading-bar" aria-hidden="true"><i></i></div>
          <div class="cd-deck-bar">
            <span class="smtc-hint-mini">2.5s 内自动接管</span>
            <button class="cd-switch-pill" type="button" data-deck-switch="msr">⇄ 塞壬唱片</button>
          </div>
        </div>

        <div class="smtc-panel smtc-panel-state" id="smtc-panel-guide">
          <div class="cd-head">
            <strong class="cd-title">未检测到本地桥接</strong>
            <span class="smtc-poll-tag" id="smtc-poll-tag">监听中</span>
          </div>
          <p class="cd-lyric-line">${escapeHtml(platform.inlineHint)}</p>
          <div class="smtc-guide-actions">
            ${platform.installCmd ? `
            <button class="smtc-dl-btn" type="button" data-copy-linux-cmd>一键复制命令</button>
            <a class="cd-switch-pill" id="smtc-inline-dl" href="${escapeHtml(resolvedDownloadUrl)}" download="${escapeHtml(platform.fileName)}" title="直接下载二进制文件">直下</a>
            ` : `
            <a class="smtc-dl-btn" id="smtc-inline-dl" href="${escapeHtml(resolvedDownloadUrl)}" download="${escapeHtml(platform.fileName)}">
              ${escapeHtml(platform.downloadLabel)}
            </a>
            `}
            <button class="cd-switch-pill" type="button" data-deck-next>⇄ 切卡</button>
          </div>
        </div>
        ` : `
        <div class="smtc-panel" id="smtc-panel-player" hidden>
          <div class="cd-head">
            <strong class="cd-title" id="smtc-title">本地碟片</strong>
            <span class="cd-time" id="smtc-time">0:00 / 0:00</span>
          </div>
          <p class="cd-lyric-line" id="smtc-sub">纯浏览器本地解码 · 零上传</p>
          <div class="cd-controls">
            <button class="cd-btn" type="button" data-local-cmd="prev" aria-label="上一首" title="上一首">${icon("prev")}</button>
            <button class="cd-btn is-play" type="button" data-local-cmd="toggle" id="smtc-play-btn" aria-label="播放/暂停" title="播放/暂停">${icon("play")}</button>
            <button class="cd-btn" type="button" data-local-cmd="next" aria-label="下一首" title="下一首">${icon("next")}</button>
            <button class="cd-switch-pill is-add-local" type="button" data-local-pick title="追加本地音频文件">+ 选歌</button>
            <span class="smtc-live-tag" id="smtc-live-tag">DISC</span>
          </div>
          <div class="cd-deck-bar">
            <span class="smtc-conn-pill" id="local-disc-count"><i></i>0 首本地音频</span>
            <button class="cd-switch-pill" type="button" data-deck-next title="切换音乐卡片">⇄ 切卡</button>
          </div>
        </div>

        <div class="smtc-panel smtc-panel-state" id="smtc-panel-guide">
          <div class="cd-head">
            <strong class="cd-title">本地音频碟片</strong>
            <span class="smtc-poll-tag">零安装</span>
          </div>
          <p class="cd-lyric-line">拖入或选择 MP3 / FLAC / WAV，纯本地解码并联动系统媒体键</p>
          <div class="smtc-guide-actions">
            <button class="smtc-dl-btn" type="button" data-local-pick>选择本地音频</button>
            <button class="cd-switch-pill" type="button" data-deck-next>⇄ 切卡</button>
          </div>
        </div>
        <input id="local-disc-input" type="file" accept="audio/*,.mp3,.flac,.wav,.ogg,.m4a,.aac,.opus" multiple hidden>
        `}
      </div>
    </div>

    <div class="cd-case cd-case-spotify is-deck-deep" id="cd-case-spotify" data-deck-card="spotify" hidden>
      <div class="cd-disc-stage is-smtc-stage" aria-hidden="true">
        <div class="cd-disc-slider">
          <div class="cd-disc-rotor">
            <div class="cd-disc-grooves"></div>
            <div class="cd-disc-label"></div>
            <div class="cd-disc-hole"></div>
          </div>
        </div>
        <div class="cd-sleeve">
          <img id="sp-cover" alt="" referrerpolicy="no-referrer" hidden>
          <div class="cd-sleeve-fallback is-spotify" aria-hidden="true">
            <div class="cd-fallback-ring"></div>
            <svg class="icon"><use href="#i-music"/></svg>
            <span>SPOTIFY</span>
          </div>
        </div>
      </div>

      <div class="cd-meta">
        <div class="smtc-panel" id="sp-panel-player" hidden>
          <div class="cd-head">
            <strong class="cd-title" id="sp-title">Spotify 待机中</strong>
            <span class="cd-time" id="sp-time">0:00 / 0:00</span>
          </div>
          <p class="cd-lyric-line" id="sp-sub">Spotify OAuth 已连接</p>
          <div class="cd-controls">
            <button class="cd-btn" type="button" data-sp-cmd="prev" aria-label="Spotify 上一首" title="上一首">${icon("prev")}</button>
            <button class="cd-btn is-play" type="button" data-sp-cmd="toggle" id="sp-play-btn" aria-label="Spotify 播放/暂停" title="播放/暂停">${icon("play")}</button>
            <button class="cd-btn" type="button" data-sp-cmd="next" aria-label="Spotify 下一首" title="下一首">${icon("next")}</button>
            <span class="smtc-live-tag" id="sp-live-tag">SPOTIFY</span>
          </div>
          <div class="cd-deck-bar">
            <span class="smtc-conn-pill" id="sp-device-pill"><i></i>Spotify</span>
            <div class="cd-deck-actions">
              <button class="cd-switch-pill" type="button" id="sp-logout-btn" title="断开 Spotify 授权">断开</button>
              <button class="cd-switch-pill" type="button" data-deck-next title="切换音乐卡片">⇄ 切卡</button>
            </div>
          </div>
        </div>

        <div class="smtc-panel smtc-panel-state" id="sp-panel-auth">
          <div class="cd-head">
            <strong class="cd-title" id="sp-auth-title">连接 Spotify</strong>
            <span class="smtc-poll-tag">PKCE</span>
          </div>
          <p class="cd-lyric-line" id="sp-auth-desc">OAuth 授权读取当前播放，Premium 支持网页遥控切歌</p>
          <div class="smtc-guide-actions">
            <button class="smtc-dl-btn is-spotify-btn" type="button" id="sp-login-btn">授权登录 Spotify</button>
            <button class="cd-switch-pill" type="button" data-deck-next>⇄ 切卡</button>
          </div>
        </div>
      </div>
    </div>
  </div>`;

  // 首次点击「连接本地」入口时弹出的极简引导模态框（仅 Windows / Linux 桌面桥接模式创建）
  let guideDialog = useBridge ? document.getElementById("smtc-guide-modal") : null;
  if (useBridge && !guideDialog) {
    guideDialog = document.createElement("dialog");
    guideDialog.id = "smtc-guide-modal";
    guideDialog.className = "smtc-guide-modal";
    guideDialog.setAttribute("aria-label", "连接本地播放器引导");
    guideDialog.innerHTML = `<div class="smtc-modal-shell">
      <header class="smtc-modal-head">
        <span class="smtc-modal-kicker">LOCAL ${escapeHtml(platform.protocolLabel)} // BRIDGE</span>
        <button class="mm-close-btn" type="button" data-smtc-modal-close aria-label="关闭引导">${icon("close")}</button>
      </header>
      <div class="smtc-modal-body">
        <h3>连接本机音乐播放器</h3>
        <p class="smtc-modal-desc">${platform.guideDesc}</p>
        ${platform.installCmd ? `
        <pre class="smtc-cmd-box"><code>${escapeHtml(platform.installCmd)}</code></pre>
        ` : ""}
        <div class="smtc-modal-actions">
          ${platform.installCmd ? `
          <button class="smtc-dl-btn is-primary" type="button" data-copy-linux-cmd>一键复制命令</button>
          <a class="cd-switch-pill" id="smtc-modal-dl" href="${escapeHtml(resolvedDownloadUrl)}" download="${escapeHtml(platform.fileName)}">${escapeHtml(platform.downloadLabel)}</a>
          ` : `
          <a class="smtc-dl-btn is-primary" id="smtc-modal-dl" href="${escapeHtml(resolvedDownloadUrl)}" download="${escapeHtml(platform.fileName)}">${escapeHtml(platform.downloadLabel)}</a>
          `}
          <button class="cd-switch-pill" type="button" data-smtc-modal-close>暂不连接</button>
        </div>
        <p class="smtc-modal-status" id="smtc-modal-status"><i></i>正在后台每秒静默探测本地连接，运行后自动关闭…</p>
      </div>
    </div>`;
    document.body.appendChild(guideDialog);
  }

  if (modal) {
    modal.innerHTML = `<div class="music-modal-shell" id="music-modal-shell">
      <header class="mm-banner">
        <div class="mm-banner-left">
          <span class="mm-live-pill" id="mm-live-pill"><i></i>STANDBY</span>
          <span class="mm-brand">MONSTER SIREN // DECK</span>
        </div>
        <div class="mm-banner-right">
          <span class="mm-pl-badge" id="mm-active-pl-badge">塞壬唱片</span>
          <button class="mm-close-btn" type="button" data-mm-close aria-label="关闭播放器">${icon("close")}</button>
        </div>
      </header>
      <div class="mm-body">
        <section class="mm-stage" aria-label="当前播放">
          <div class="mm-vinyl-box" id="mm-vinyl-box">
            <div class="mm-disc-slider" aria-hidden="true">
              <div class="mm-disc-rotor">
                <div class="mm-disc-grooves"></div>
                <div class="mm-disc-label"></div>
                <div class="mm-disc-hole"></div>
              </div>
            </div>
            <div class="mm-cover-frame">
              <img id="mm-cover" alt="" referrerpolicy="no-referrer" hidden>
              <div class="cd-sleeve-fallback is-large" aria-hidden="true">
                <div class="cd-fallback-ring"></div>
                <svg class="icon"><use href="#i-music"/></svg>
                <span>MONSTER SIREN</span>
              </div>
            </div>
          </div>

          <div class="mm-track-info">
            <h3 class="mm-title" id="mm-title"></h3>
            <p class="mm-sub" id="mm-sub">塞壬唱片 · Monster Siren</p>
          </div>

          <div class="mm-seek-wrap">
            <input class="mm-seek" id="mm-seek" type="range" min="0" max="1000" value="0" aria-label="播放进度">
            <div class="mm-time-row">
              <span id="mm-cur-time">0:00</span>
              <span id="mm-dur-time">0:00</span>
            </div>
          </div>

          <div class="mm-transport">
            <button class="mm-ctrl-btn" id="mm-mode-btn" type="button" title="切换播放模式" aria-label="切换播放模式">${icon("shuffle")}</button>
            <button class="mm-ctrl-btn" type="button" data-music-step="-1" title="上一首" aria-label="上一首">${icon("prev")}</button>
            <button class="mm-ctrl-btn is-main-play" type="button" data-music-play title="播放音乐" aria-label="播放音乐">${icon("play")}</button>
            <button class="mm-ctrl-btn" type="button" data-music-step="1" title="下一首" aria-label="下一首">${icon("next")}</button>
            <div class="mm-vol-wrap">
              <button class="mm-ctrl-btn is-vol" id="mm-mute-btn" type="button" title="静音" aria-label="静音">${icon("volume")}</button>
              <input class="mm-vol" id="mm-vol" type="range" min="0" max="100" value="65" aria-label="音量">
            </div>
          </div>

          <div class="mm-lyrics-box" id="mm-lyrics-box" aria-label="歌词"></div>
        </section>

        <aside class="mm-library" aria-label="歌单与曲目列表">
          <div class="mm-lib-head">
            <span class="mm-lib-kicker">PLAYLISTS // 歌单切换</span>
            <div class="mm-playlist-tabs" id="mm-playlist-tabs" role="tablist"></div>
          </div>
          <p class="mm-playlist-desc" id="mm-playlist-desc"></p>
          <ul class="mm-queue" id="mm-queue"></ul>
        </aside>
      </div>
    </div>`;
  }

  const deckStack = cdRoot.querySelector("#cd-deck-stack");
  const cdCase = cdRoot.querySelector("#cd-case");
  const smtcCase = cdRoot.querySelector("#cd-case-smtc");
  const spCase = cdRoot.querySelector("#cd-case-spotify");
  const deckCards = { msr: cdCase, smtc: smtcCase, spotify: spCase };
  const coverImg = cdRoot.querySelector("#cd-cover");
  const cdTitle = cdRoot.querySelector("#cd-title");
  const cdTime = cdRoot.querySelector("#cd-time");
  const cdLyric = cdRoot.querySelector("#cd-lyric-line");
  const cdSeek = cdRoot.querySelector("#cd-seek");
  const cdMuteBtn = cdRoot.querySelector("#cd-mute-btn");
  const cdVol = cdRoot.querySelector("#cd-vol");
  const cdMode = cdRoot.querySelector("#cd-mode");
  const cdModeTag = cdRoot.querySelector("#cd-mode-tag");
  const cdError = cdRoot.querySelector("#cd-error");
  const cdPlName = cdRoot.querySelector("#cd-pl-name");
  const cdPlCount = cdRoot.querySelector("#cd-pl-count");
  const smtcEntryBtn = cdRoot.querySelector("#cd-smtc-entry");
  const smtcEntryLabel = cdRoot.querySelector("#cd-smtc-entry-label");
  const smtcDot = cdRoot.querySelector("#cd-smtc-dot");

  const smtcCover = cdRoot.querySelector("#smtc-cover");
  const smtcTitle = cdRoot.querySelector("#smtc-title");
  const smtcTime = cdRoot.querySelector("#smtc-time");
  const smtcSub = cdRoot.querySelector("#smtc-sub");
  const smtcPlayBtn = cdRoot.querySelector("#smtc-play-btn");
  const smtcLiveTag = cdRoot.querySelector("#smtc-live-tag");
  const smtcPanelPlayer = cdRoot.querySelector("#smtc-panel-player");
  const smtcPanelLoading = cdRoot.querySelector("#smtc-panel-loading");
  const smtcPanelGuide = cdRoot.querySelector("#smtc-panel-guide");
  const localDiscInput = cdRoot.querySelector("#local-disc-input");
  const localDiscCount = cdRoot.querySelector("#local-disc-count");

  const spCover = cdRoot.querySelector("#sp-cover");
  const spTitle = cdRoot.querySelector("#sp-title");
  const spTime = cdRoot.querySelector("#sp-time");
  const spSub = cdRoot.querySelector("#sp-sub");
  const spPlayBtn = cdRoot.querySelector("#sp-play-btn");
  const spLiveTag = cdRoot.querySelector("#sp-live-tag");
  const spDevicePill = cdRoot.querySelector("#sp-device-pill");
  const spPanelPlayer = cdRoot.querySelector("#sp-panel-player");
  const spPanelAuth = cdRoot.querySelector("#sp-panel-auth");
  const spAuthTitle = cdRoot.querySelector("#sp-auth-title");
  const spAuthDesc = cdRoot.querySelector("#sp-auth-desc");
  const spLoginBtn = cdRoot.querySelector("#sp-login-btn");
  const spLogoutBtn = cdRoot.querySelector("#sp-logout-btn");

  const barTitle = barRoot.querySelector("#bar-music-title");
  const barLyric = barRoot.querySelector("#bar-music-lyric");
  const barPlayBtns = [...barRoot.querySelectorAll("[data-music-play]")];
  const barStepBtns = [...barRoot.querySelectorAll("[data-music-step]")];

  const mmVinylBox = modal?.querySelector("#mm-vinyl-box");
  const mmLivePill = modal?.querySelector("#mm-live-pill");
  const mmActivePlBadge = modal?.querySelector("#mm-active-pl-badge");
  const mmCover = modal?.querySelector("#mm-cover");
  const mmTitle = modal?.querySelector("#mm-title");
  const mmSub = modal?.querySelector("#mm-sub");
  const mmSeek = modal?.querySelector("#mm-seek");
  const mmCurTime = modal?.querySelector("#mm-cur-time");
  const mmDurTime = modal?.querySelector("#mm-dur-time");
  const mmModeBtn = modal?.querySelector("#mm-mode-btn");
  const mmMuteBtn = modal?.querySelector("#mm-mute-btn");
  const mmVol = modal?.querySelector("#mm-vol");
  const mmLyricsBox = modal?.querySelector("#mm-lyrics-box");
  const mmPlaylistTabs = modal?.querySelector("#mm-playlist-tabs");
  const mmPlaylistDesc = modal?.querySelector("#mm-playlist-desc");
  const mmQueue = modal?.querySelector("#mm-queue");

  const msrPlayButtons = [
    ...cdCase.querySelectorAll("[data-music-play]"),
    ...(modal ? modal.querySelectorAll("[data-music-play]") : []),
  ];
  const msrStepButtons = [
    ...cdCase.querySelectorAll("[data-music-step]"),
    ...(modal ? modal.querySelectorAll("[data-music-step]") : []),
  ];

  const resolvedCache = new Map();
  let resolveController = null;
  let loadedId = null;
  let activeCoverTrackId = null;
  let resolveReq = 0;
  let playReq = 0;
  let retriedTrackId = "";
  let lyrics = [];
  let activeLyricIndex = -1;
  let currentSub = "塞壬唱片 · Monster Siren";
  let wantsPlay = false;
  let isSeeking = false;
  let modalAnim = null;
  let libraryLoaded = initialPlaylists.length > 0 || initialTracks.length > 0;
  let libraryPending = Boolean(ensureLibrary) && !libraryLoaded;

  const savedVol = Math.max(0, Math.min(100, Number(readSetting("volume", 65)) || 65));
  audio.volume = savedVol / 100;
  if (mmVol) mmVol.value = String(savedVol);
  if (cdVol) {
    cdVol.value = String(savedVol);
    cdVol.style.setProperty("--vol-pct", `${savedVol}%`);
  }

  function getCachedPlayback(trackId) {
    let entry = resolvedCache.get(trackId);
    if (!entry) {
      entry = readTimedStorage("session", `${TRACK_CACHE_PREFIX}pb:${trackId}`);
      if (entry) resolvedCache.set(trackId, entry);
    }
    if (!entry) return null;
    if (entry.expiresAtMs > 0 && Date.now() >= entry.expiresAtMs - 3000) {
      resolvedCache.delete(trackId);
      return null;
    }
    return entry;
  }

  function saveCachedPlayback(trackId, resolved) {
    resolvedCache.set(trackId, resolved);
    const ttlMs = resolved.expiresAtMs > 0
      ? Math.max(0, resolved.expiresAtMs - Date.now() - 3000)
      : 5 * 60_000;
    if (ttlMs > 2000) {
      writeTimedStorage("session", `${TRACK_CACHE_PREFIX}pb:${trackId}`, resolved, ttlMs);
    }
    writeTimedStorage("local", `${TRACK_CACHE_PREFIX}meta:${trackId}`, {
      title: resolved.title,
      artist: resolved.artist,
      album: resolved.album,
      cover: resolved.cover,
      lyrics: resolved.lyrics,
    }, TRACK_META_TTL_MS);
  }

  function getCachedTrackMeta(trackId) {
    return readTimedStorage("local", `${TRACK_CACHE_PREFIX}meta:${trackId}`);
  }

  function setCoverUrl(url) {
    for (const img of [coverImg, mmCover].filter(Boolean)) {
      if (url) {
        if (img.getAttribute("src") !== url) img.src = url;
        img.hidden = false;
      } else {
        img.hidden = true;
        img.removeAttribute("src");
      }
    }
  }

  function renderLyricsBox() {
    if (!mmLyricsBox) return;
    activeLyricIndex = -1;
    if (!lyrics.length) {
      mmLyricsBox.innerHTML = `<p class="mm-lyric-empty">纯音乐或暂未收录同步歌词 · 静享旋律</p>`;
      return;
    }
    mmLyricsBox.innerHTML = `<div class="mm-lyrics-list">${lyrics.map((item, idx) =>
      `<p class="mm-lyric-item" data-lrc-idx="${idx}">${escapeHtml(item.text)}</p>`
    ).join("")}</div>`;
  }

  function syncLyricHighlight(currentTime) {
    if (!mmLyricsBox || !lyrics.length) return;
    let idx = -1;
    for (let i = 0; i < lyrics.length; i++) {
      if (currentTime >= lyrics[i].time) idx = i;
      else break;
    }
    if (idx === activeLyricIndex) return;
    activeLyricIndex = idx;
    const rows = mmLyricsBox.querySelectorAll(".mm-lyric-item");
    rows.forEach((row, i) => row.classList.toggle("is-active", i === idx));
    if (idx >= 0 && rows[idx] && modal?.open) {
      rows[idx].scrollIntoView({ block: "center", behavior: reduceMotion.matches ? "auto" : "smooth" });
    }
  }

  function renderPlaylistUI() {
    if (cdPlName) cdPlName.textContent = activePlaylistDef.name;
    if (cdPlCount) cdPlCount.textContent = `${activePlaylistDef.tracks.length} 首`;
    if (mmActivePlBadge) mmActivePlBadge.textContent = `${activePlaylistDef.badge} · ${activePlaylistDef.name}`;
    if (mmPlaylistDesc) mmPlaylistDesc.textContent = `${activePlaylistDef.subtitle} · 共 ${activePlaylistDef.tracks.length} 首`;

    if (mmPlaylistTabs) {
      mmPlaylistTabs.innerHTML = availablePlaylists.map((pl) => `
        <button class="mm-pl-tab${pl.id === activePlaylistDef.id ? " is-active" : ""}" type="button" role="tab"
          aria-selected="${pl.id === activePlaylistDef.id}" data-pick-playlist="${escapeHtml(pl.id)}" data-playlist-name="${escapeHtml(pl.name)}">
          <span>${escapeHtml(pl.name)}</span>
          <em>${pl.tracks.length}</em>
        </button>
      `).join("");
    }

    if (mmQueue) {
      if (!playlist.tracks.length) {
        mmQueue.innerHTML = `<li class="desk-empty-card">暂无可播放曲目</li>`;
        return;
      }
      const curId = playlist.current?.id;
      const showFolder = activePlaylistDef.id === "__all__";
      mmQueue.innerHTML = playlist.tracks.map((track, idx) => {
        const isCurrent = track.id === curId;
        return `<li>
          <button class="mm-track-row${isCurrent ? " is-active" : ""}" type="button" data-pick-track="${escapeHtml(track.id)}">
            <span class="mm-row-idx">${isCurrent ? `<span class="mm-row-eq" aria-hidden="true"><i></i><i></i><i></i></span>` : String(idx + 1).padStart(2, "0")}</span>
            <span class="mm-row-title">${escapeHtml(track.title)}</span>
            <span class="mm-row-tag">${escapeHtml(showFolder ? (track.folder || "曲库") : activePlaylistDef.badge)}</span>
          </button>
        </li>`;
      }).join("");
    }
  }

  /** 同步顶部导航条播放控件（根据当前激活的卡片在塞壬唱片、SMTC/MPRIS 与本地碟片间切换数据源）。 */
  function syncTopBar() {
    if (activeDeck === "smtc" && useBridge && smtc?.state.phase === "connected") {
      const s = smtc.state;
      const playing = s.status === "playing";
      barRoot.classList.toggle("is-playing", playing);
      barTitle.textContent = s.title || "本地播放器";
      const sub = [s.artist, s.album].filter(Boolean).join(" · ");
      if (sub) {
        barLyric.textContent = sub;
        barLyric.hidden = false;
      } else {
        barLyric.hidden = true;
      }
      const pct = s.duration > 0 ? Math.min(100, (s.position / s.duration) * 100) : 0;
      if (progressBar) progressBar.style.setProperty("--music-progress", `${pct.toFixed(2)}%`);
      for (const btn of barPlayBtns) {
        btn.disabled = false;
        btn.querySelector("use")?.setAttribute("href", playing ? "#i-pause" : "#i-play");
        btn.setAttribute("aria-label", playing ? "暂停本地播放" : "继续本地播放");
        btn.title = btn.getAttribute("aria-label");
      }
      for (const btn of barStepBtns) btn.disabled = false;
      return;
    }

    if (activeDeck === "smtc" && !useBridge && localDisc && localDisc.state.count > 0) {
      const l = localDisc.state;
      barRoot.classList.toggle("is-playing", l.playing);
      barTitle.textContent = l.title || "本地碟片";
      const sub = [l.artist, l.album].filter(Boolean).join(" · ");
      if (sub) {
        barLyric.textContent = sub;
        barLyric.hidden = false;
      } else {
        barLyric.hidden = true;
      }
      const pct = l.duration > 0 ? Math.min(100, (l.position / l.duration) * 100) : 0;
      if (progressBar) progressBar.style.setProperty("--music-progress", `${pct.toFixed(2)}%`);
      for (const btn of barPlayBtns) {
        btn.disabled = false;
        btn.querySelector("use")?.setAttribute("href", l.playing ? "#i-pause" : "#i-play");
        btn.setAttribute("aria-label", l.playing ? "暂停本地碟片" : "播放本地碟片");
        btn.title = btn.getAttribute("aria-label");
      }
      for (const btn of barStepBtns) btn.disabled = l.count <= 1;
      return;
    }

    if (activeDeck === "spotify" && spotify.isConnected) {
      const sp = spotify.state;
      const playing = sp.status === "playing";
      barRoot.classList.toggle("is-playing", playing);
      barTitle.textContent = sp.title || "Spotify 待机中";
      const sub = [sp.artist, sp.album].filter(Boolean).join(" · ");
      if (sub) {
        barLyric.textContent = sub;
        barLyric.hidden = false;
      } else {
        barLyric.hidden = true;
      }
      const pct = sp.duration > 0 ? Math.min(100, (sp.position / sp.duration) * 100) : 0;
      if (progressBar) progressBar.style.setProperty("--music-progress", `${pct.toFixed(2)}%`);
      for (const btn of barPlayBtns) {
        btn.disabled = false;
        btn.querySelector("use")?.setAttribute("href", playing ? "#i-pause" : "#i-play");
        btn.setAttribute("aria-label", playing ? "暂停 Spotify" : "播放 Spotify");
        btn.title = btn.getAttribute("aria-label");
      }
      for (const btn of barStepBtns) btn.disabled = false;
      return;
    }

    const playing = !audio.paused && !audio.ended;
    const hasTracks = Boolean(playlist.current);
    barRoot.classList.toggle("is-playing", playing);
    barTitle.textContent = playlist.current?.title ?? "暂无曲目";
    const line = lyricAt(lyrics, audio.currentTime);
    if (line) {
      barLyric.textContent = line;
      barLyric.hidden = false;
    } else {
      barLyric.hidden = true;
    }
    const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
    const pct = dur ? Math.min(100, (audio.currentTime / dur) * 100) : 0;
    if (progressBar) progressBar.style.setProperty("--music-progress", `${pct.toFixed(2)}%`);
    const label = playing ? "暂停音乐" : "播放音乐";
    for (const btn of barPlayBtns) {
      btn.disabled = !hasTracks && !libraryPending;
      btn.querySelector("use")?.setAttribute("href", playing ? "#i-pause" : "#i-play");
      btn.setAttribute("aria-label", label);
      btn.title = label;
    }
    for (const btn of barStepBtns) {
      btn.disabled = playlist.tracks.length <= 1 && !libraryPending;
    }
  }

  function syncPlayState() {
    const playing = !audio.paused && !audio.ended;
    const hasTracks = Boolean(playlist.current);
    cdCase.classList.toggle("is-playing", playing);
    mmVinylBox?.classList.toggle("is-playing", playing);
    mmQueue?.classList.toggle("is-playing", playing);
    if (mmLivePill) {
      mmLivePill.classList.toggle("is-on", playing);
      mmLivePill.innerHTML = `<i></i>${playing ? "ON-AIR" : "STANDBY"}`;
    }
    const label = playing ? "暂停音乐" : "播放音乐";
    for (const btn of msrPlayButtons) {
      btn.disabled = !hasTracks && !libraryPending;
      btn.querySelector("use")?.setAttribute("href", playing ? "#i-pause" : "#i-play");
      btn.setAttribute("aria-label", label);
      btn.title = label;
    }
    for (const btn of msrStepButtons) {
      btn.disabled = playlist.tracks.length <= 1 && !libraryPending;
    }
    syncTopBar();
  }

  function syncVolumeUI() {
    const muted = audio.muted || audio.volume === 0;
    const pct = audio.muted ? 0 : Math.round(audio.volume * 100);
    for (const btn of [mmMuteBtn, cdMuteBtn].filter(Boolean)) {
      btn.querySelector("use")?.setAttribute("href", muted ? "#i-volume-mute" : "#i-volume");
      btn.title = muted ? "取消静音" : "静音";
      btn.setAttribute("aria-label", btn.title);
    }
    if (mmVol && !audio.muted) mmVol.value = String(pct);
    if (cdVol) {
      if (!audio.muted) cdVol.value = String(pct);
      cdVol.style.setProperty("--vol-pct", `${pct}%`);
    }
  }

  function syncProgress() {
    const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
    const pct = dur ? Math.min(100, (audio.currentTime / dur) * 100) : 0;
    const curStr = formatTime(audio.currentTime);
    const durStr = formatTime(dur);
    cdTime.textContent = `${curStr} / ${durStr}`;
    if (mmCurTime) mmCurTime.textContent = curStr;
    if (mmDurTime) mmDurTime.textContent = durStr;
    if (!isSeeking) {
      const valStr = String(Math.round(pct * 10));
      const pctStr = `${pct.toFixed(2)}%`;
      if (mmSeek) {
        mmSeek.value = valStr;
        mmSeek.style.setProperty("--seek-pct", pctStr);
      }
      if (cdSeek) {
        cdSeek.value = valStr;
        cdSeek.style.setProperty("--seek-pct", pctStr);
      }
    }

    const line = lyricAt(lyrics, audio.currentTime);
    cdLyric.textContent = line || currentSub;
    syncLyricHighlight(audio.currentTime);
    syncTopBar();
  }

  function syncTrackMeta() {
    const track = playlist.current;
    const name = track?.title ?? "暂无曲目";
    cdTitle.textContent = name;
    if (mmTitle) mmTitle.textContent = name;
    if (mmSub) mmSub.textContent = currentSub;
    renderPlaylistUI();
    syncProgress();
    syncPlayState();
  }

  function syncMode() {
    const m = playlist.mode;
    const label = `播放模式：${modeLabel[m]}`;
    for (const btn of [cdMode, mmModeBtn].filter(Boolean)) {
      btn.title = modeLabel[m];
      btn.setAttribute("aria-label", label);
      btn.querySelector("use")?.setAttribute("href", `#i-${modeIcon[m]}`);
    }
    if (cdModeTag) cdModeTag.textContent = modeShort[m];
    audio.loop = m === "repeat-one";
  }

  function renderSmtcUI(s) {
    const connected = s.phase === "connected";
    const launching = s.phase === "launching";
    const playing = connected && s.status === "playing";

    if (smtcDot) smtcDot.classList.toggle("is-online", connected);
    if (smtcEntryLabel) {
      smtcEntryLabel.textContent = connected ? "⇄ 本地" : (s.enabled ? "⇄ 本地" : "连接本地");
    }

    smtcCase.classList.toggle("is-playing", playing);
    smtcCase.classList.toggle("is-connected", connected);

    if (smtcPanelPlayer) smtcPanelPlayer.hidden = !connected;
    if (smtcPanelLoading) smtcPanelLoading.hidden = connected || !launching;
    if (smtcPanelGuide) smtcPanelGuide.hidden = connected || launching;

    if (connected) {
      smtcTitle.textContent = s.title || "等待本地播放器播音";
      smtcTime.textContent = `${formatTime(s.position)} / ${formatTime(s.duration)}`;
      const subParts = [s.artist, s.album].filter(Boolean);
      smtcSub.textContent = subParts.length ? subParts.join(" · ") : `已接管系统 ${platform.protocolLabel} 媒体会话`;
      if (smtcPlayBtn) {
        smtcPlayBtn.querySelector("use")?.setAttribute("href", playing ? "#i-pause" : "#i-play");
        smtcPlayBtn.setAttribute("aria-label", playing ? "暂停本地播放" : "继续本地播放");
        smtcPlayBtn.title = smtcPlayBtn.getAttribute("aria-label");
      }
      if (smtcLiveTag) {
        smtcLiveTag.textContent = playing ? "PLAYING" : (s.status === "paused" ? "PAUSED" : "READY");
        smtcLiveTag.classList.toggle("is-on", playing);
      }
      const coverUri = normalizeCoverDataUri(s.cover);
      if (coverUri && coverUri !== failedSmtcCover) {
        if (smtcCover.getAttribute("src") !== coverUri) smtcCover.src = coverUri;
        smtcCover.hidden = false;
      } else {
        smtcCover.hidden = true;
        smtcCover.removeAttribute("src");
      }

      if (guideDialog?.open) {
        guideDialog.close();
        if (activeDeck !== "smtc") switchDeck("smtc", { dir: -1, skipDebounce: true });
      }
    } else {
      smtcCover.hidden = true;
      smtcCover.removeAttribute("src");
    }

    syncTopBar();
  }

  function renderLocalDiscUI(l) {
    const hasTracks = l.count > 0;
    if (smtcDot) smtcDot.classList.toggle("is-online", l.playing);
    smtcCase.classList.toggle("is-playing", l.playing);
    smtcCase.classList.toggle("is-connected", hasTracks);

    if (smtcPanelPlayer) smtcPanelPlayer.hidden = !hasTracks;
    if (smtcPanelGuide) smtcPanelGuide.hidden = hasTracks;

    if (hasTracks) {
      smtcTitle.textContent = l.title || "本地音频";
      smtcTime.textContent = `${formatTime(l.position)} / ${formatTime(l.duration)}`;
      const subParts = [l.artist, l.album].filter(Boolean);
      smtcSub.textContent = subParts.length ? subParts.join(" · ") : "纯浏览器本地解码 · 零上传";
      if (localDiscCount) localDiscCount.innerHTML = `<i></i>${l.index + 1} / ${l.count} 首本地音频`;
      if (smtcPlayBtn) {
        smtcPlayBtn.querySelector("use")?.setAttribute("href", l.playing ? "#i-pause" : "#i-play");
        smtcPlayBtn.setAttribute("aria-label", l.playing ? "暂停本地碟片" : "播放本地碟片");
        smtcPlayBtn.title = smtcPlayBtn.getAttribute("aria-label");
      }
      if (smtcLiveTag) {
        smtcLiveTag.textContent = l.playing ? "PLAYING" : "DISC";
        smtcLiveTag.classList.toggle("is-on", l.playing);
      }
      if (l.cover) {
        if (smtcCover.getAttribute("src") !== l.cover) smtcCover.src = l.cover;
        smtcCover.hidden = false;
      } else {
        smtcCover.hidden = true;
        smtcCover.removeAttribute("src");
      }
    } else {
      smtcCover.hidden = true;
      smtcCover.removeAttribute("src");
    }

    syncTopBar();
  }

  function applyDeckClasses() {
    const order = getDeckOrder();
    const topIdx = Math.max(0, order.indexOf(activeDeck));
    for (const key of ["msr", "smtc", "spotify"]) {
      const card = deckCards[key];
      if (!card) continue;
      if (key === "spotify") card.hidden = !spotify.isConfigured;
      const pos = order.indexOf(key);
      if (pos < 0) continue;
      const rel = (pos - topIdx + order.length) % order.length;
      card.classList.toggle("is-deck-top", rel === 0);
      card.classList.toggle("is-deck-back", rel === 1);
      card.classList.toggle("is-deck-deep", rel >= 2);
      card.classList.remove("is-dragging");
      card.style.removeProperty("transform");
    }
    deckStack.dataset.activeDeck = activeDeck;
  }

  function renderSpotifyUI(sp) {
    if (spCase) spCase.hidden = !sp.configured;
    if (!sp.configured) {
      if (activeDeck === "spotify") switchDeck("msr", { dir: 1 });
      else applyDeckClasses();
      return;
    }
    applyDeckClasses();

    const connected = sp.phase === "connected";
    const authorizing = sp.phase === "authorizing";
    const playing = connected && sp.status === "playing";

    spCase.classList.toggle("is-playing", playing);
    spCase.classList.toggle("is-connected", connected);
    if (spPanelPlayer) spPanelPlayer.hidden = !connected;
    if (spPanelAuth) spPanelAuth.hidden = connected;

    if (connected) {
      spTitle.textContent = sp.title || "Spotify 待机中";
      spTime.textContent = `${formatTime(sp.position)} / ${formatTime(sp.duration)}`;
      const subParts = [sp.artist, sp.album].filter(Boolean);
      spSub.textContent = sp.notice || (subParts.length ? subParts.join(" · ") : "请在任意设备打开 Spotify 播放");
      if (spDevicePill) spDevicePill.innerHTML = `<i></i>${escapeHtml(sp.deviceName || "Spotify")}`;
      if (spPlayBtn) {
        spPlayBtn.querySelector("use")?.setAttribute("href", playing ? "#i-pause" : "#i-play");
        spPlayBtn.setAttribute("aria-label", playing ? "暂停 Spotify" : "播放 Spotify");
        spPlayBtn.title = spPlayBtn.getAttribute("aria-label");
      }
      if (spLiveTag) {
        spLiveTag.textContent = playing ? "PLAYING" : (sp.status === "paused" ? "PAUSED" : "SPOTIFY");
        spLiveTag.classList.toggle("is-on", playing);
      }
      if (sp.cover && sp.cover !== failedSpCover) {
        if (spCover.getAttribute("src") !== sp.cover) spCover.src = sp.cover;
        spCover.hidden = false;
      } else {
        spCover.hidden = true;
        spCover.removeAttribute("src");
      }
    } else {
      spCover.hidden = true;
      spCover.removeAttribute("src");
      if (spAuthTitle) spAuthTitle.textContent = authorizing ? "正在授权 Spotify…" : "连接 Spotify";
      if (spAuthDesc) {
        spAuthDesc.textContent = sp.notice || "OAuth 授权读取当前播放，Premium 支持网页遥控切歌";
      }
      if (spLoginBtn) spLoginBtn.disabled = authorizing;
    }

    syncTopBar();
  }

  /** 多卡滑动切换核心逻辑（支持 2 卡或含 Spotify 的 3 卡循环，带飞出动效、防音频冲突与 200ms 防抖）。 */
  function switchDeck(nextDeck, { dir = -1, skipDebounce = false } = {}) {
    const order = getDeckOrder();
    if (!order.includes(nextDeck)) return;
    if (nextDeck === activeDeck) {
      if (nextDeck === "smtc" && useBridge && smtc) void smtc.activateFromSlide();
      return;
    }

    const prevCard = deckCards[activeDeck];
    activeDeck = nextDeck;
    applyDeckClasses();

    if (prevCard && !reduceMotion.matches && typeof prevCard.animate === "function") {
      deckFlyAnim?.cancel();
      const sign = dir >= 0 ? 1 : -1;
      deckFlyAnim = prevCard.animate(
        [
          { transform: "translate3d(0, 0, 0) rotate(0.5deg) scale(1)", opacity: 1 },
          { transform: `translate3d(${sign * 46}px, -8px, 0) rotate(${sign * 5}deg) scale(0.98)`, opacity: 0.72, offset: 0.45 },
          { transform: "translate3d(9px, 7px, 0) rotate(-1.5deg) scale(0.972)", opacity: 0.92 },
        ],
        { duration: 360, easing: "cubic-bezier(.22, 1, .36, 1)" },
      );
    }

    clearTimeout(slideDebounceTimer);
    spotify.setActive(activeDeck === "spotify");

    if (activeDeck !== "msr") {
      // 关键防音频冲突：离开塞壬唱片时立即暂停网页音频并记住进度
      if (!audio.paused) {
        savedMsrTime = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
        savedMsrTrackId = loadedId || "";
        wantsPlay = false;
        playReq++;
        audio.pause();
        syncPlayState();
      }
    }
    if (activeDeck !== "smtc") {
      if (useBridge && smtc) smtc.pauseGuidePolling();
      else localDisc?.pause();
    }

    if (activeDeck === "smtc" && useBridge && smtc) {
      if (skipDebounce) {
        void smtc.activateFromSlide();
      } else {
        slideDebounceTimer = setTimeout(() => {
          if (activeDeck === "smtc") void smtc.activateFromSlide();
        }, SLIDE_DEBOUNCE_MS);
      }
    }

    syncTopBar();
  }

  function openGuideModal() {
    if (!useBridge || !guideDialog || guideDialog.open) return;
    guideDialog.showModal();
    smtc?.startInstallPoll();
  }

  function closeGuideModal() {
    if (!guideDialog?.open) return;
    guideDialog.close();
    if (smtc && (activeDeck !== "smtc" || smtc.state.phase !== "guide")) {
      smtc.stopInstallPoll();
    }
  }

  // 卡片指针拖拽（触摸左右滑 + 鼠标拖动，忽略内部按钮与链接）
  function attachDeckGestures(card, cardName) {
    let pointerId = null;
    let startX = 0;
    let startY = 0;
    let dx = 0;
    let locked = null; // "h" | "v" | null
    let startTime = 0;

    card.addEventListener("pointerdown", (ev) => {
      if (activeDeck !== cardName) {
        // 点击后方露出的底卡边缘直接翻上来
        if (ev.button === 0) switchDeck(cardName, { dir: -1 });
        return;
      }
      if (ev.button !== 0) return;
      if (ev.target.closest("button, a, input, [data-no-swipe]")) return;
      pointerId = ev.pointerId;
      startX = ev.clientX;
      startY = ev.clientY;
      dx = 0;
      locked = null;
      startTime = Date.now();
      card.setPointerCapture?.(pointerId);
    });

    card.addEventListener("pointermove", (ev) => {
      if (ev.pointerId !== pointerId || activeDeck !== cardName) return;
      const moveX = ev.clientX - startX;
      const moveY = ev.clientY - startY;
      if (!locked) {
        if (Math.hypot(moveX, moveY) < 8) return;
        locked = Math.abs(moveX) >= Math.abs(moveY) ? "h" : "v";
        if (locked === "v") {
          pointerId = null;
          return;
        }
        card.classList.add("is-dragging");
      }
      dx = moveX;
      const rot = Math.max(-9, Math.min(9, dx * 0.055));
      card.style.transform = `translate3d(${dx.toFixed(1)}px, ${(-Math.abs(dx) * 0.04).toFixed(1)}px, 0) rotate(${rot.toFixed(2)}deg)`;
    });

    const finishDrag = (ev) => {
      if (ev.pointerId !== pointerId) return;
      const wasH = locked === "h";
      const elapsed = Math.max(1, Date.now() - startTime);
      const velocity = Math.abs(dx) / elapsed;
      pointerId = null;
      locked = null;
      card.classList.remove("is-dragging");
      card.style.removeProperty("transform");
      if (wasH && (Math.abs(dx) > 46 || (Math.abs(dx) > 22 && velocity > 0.35))) {
        const target = nextDeckOf(cardName, dx >= 0 ? -1 : 1);
        switchDeck(target, { dir: dx >= 0 ? 1 : -1 });
      }
      dx = 0;
    };

    card.addEventListener("pointerup", finishDrag);
    card.addEventListener("pointercancel", finishDrag);
  }

  attachDeckGestures(cdCase, "msr");
  attachDeckGestures(smtcCase, "smtc");
  attachDeckGestures(spCase, "spotify");

  // 支持触控板横向滑动 / Shift+滚轮快速切卡
  let wheelLockUntil = 0;
  deckStack.addEventListener("wheel", (ev) => {
    const delta = Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : (ev.shiftKey ? ev.deltaY : 0);
    if (Math.abs(delta) < 34) return;
    ev.preventDefault();
    const now = Date.now();
    if (now < wheelLockUntil) return;
    wheelLockUntil = now + 420;
    const target = nextDeckOf(activeDeck, delta > 0 ? 1 : -1);
    switchDeck(target, { dir: delta > 0 ? -1 : 1 });
  }, { passive: false });

  async function loadTrack(track, autoplay, { forceFresh = false, deferResolve = false } = {}) {
    resolveController?.abort();
    resolveController = null;
    if (!track || !resolveTrack) {
      loadedId = null;
      activeCoverTrackId = null;
      lyrics = [];
      setCoverUrl("");
      renderLyricsBox();
      syncTrackMeta();
      return;
    }
    wantsPlay = autoplay;
    const req = ++resolveReq;
    playReq++;
    if (!forceFresh) retriedTrackId = "";
    const sameTrack = activeCoverTrackId === track.id;
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    loadedId = null;
    if (!sameTrack) {
      lyrics = [];
      currentSub = `${activePlaylistDef.name} · Monster Siren`;
    }
    cdError.hidden = true;

    const cached = forceFresh ? null : getCachedPlayback(track.id);
    const localMeta = cached ? null : getCachedTrackMeta(track.id);
    if (cached) {
      activeCoverTrackId = track.id;
      setCoverUrl(cached.cover);
      currentSub = cached.album ? `${cached.album} · ${cached.artist || "塞壬唱片-MSR"}` : currentSub;
      lyrics = parseLyrics(cached.lyrics);
    } else if (localMeta) {
      activeCoverTrackId = track.id;
      setCoverUrl(localMeta.cover);
      currentSub = localMeta.album
        ? `${localMeta.album} · ${localMeta.artist || "塞壬唱片-MSR"}`
        : `${activePlaylistDef.name} · Monster Siren`;
      lyrics = parseLyrics(localMeta.lyrics);
    } else if (!sameTrack) {
      activeCoverTrackId = null;
      setCoverUrl("");
    }
    renderLyricsBox();
    syncTrackMeta();

    if (!autoplay && !forceFresh && !cached && (localMeta || deferResolve)) {
      return;
    }

    const controller = new AbortController();
    resolveController = controller;
    try {
      const resolved = cached ?? await resolveTrack(track.id, controller.signal);
      if (req !== resolveReq) return;
      saveCachedPlayback(track.id, resolved);
      if (!resolved.source) throw new Error("No audio");
      activeCoverTrackId = track.id;
      lyrics = parseLyrics(resolved.lyrics);
      currentSub = resolved.album
        ? `${resolved.album} · ${resolved.artist || "塞壬唱片-MSR"}`
        : `${activePlaylistDef.name} · Monster Siren`;
      setCoverUrl(resolved.cover);
      renderLyricsBox();
      if (mmSub) mmSub.textContent = currentSub;
      audio.src = resolved.source;
      loadedId = track.id;
      syncProgress();
      if (wantsPlay) triggerPlay();
    } catch {
      if (req === resolveReq) {
        wantsPlay = false;
        if (autoplay) cdError.hidden = false;
        syncPlayState();
      }
    }
  }

  function triggerPlay() {
    const current = playlist.current;
    if (!current) return;
    const cached = getCachedPlayback(current.id);
    if (loadedId !== current.id || !cached) {
      loadTrack(current, true, { forceFresh: !cached });
      return;
    }
    if (savedMsrTrackId === current.id && savedMsrTime > 0 && audio.currentTime < 0.5) {
      try {
        audio.currentTime = savedMsrTime;
      } catch {}
      savedMsrTime = 0;
      savedMsrTrackId = "";
    }
    const req = ++playReq;
    cdError.hidden = true;
    audio.play().catch((err) => {
      if (req !== playReq || err.name === "AbortError") return;
      if (retriedTrackId !== current.id) {
        retriedTrackId = current.id;
        resolvedCache.delete(current.id);
        loadTrack(current, true, { forceFresh: true });
        return;
      }
      wantsPlay = false;
      cdError.hidden = false;
      syncPlayState();
    });
  }

  async function togglePlay() {
    if (!libraryLoaded && ensureLibrary) {
      await ensureLibrary({ autoplay: true });
      return;
    }
    if (!playlist.current) return;
    if (audio.paused || audio.ended) {
      wantsPlay = true;
      triggerPlay();
    } else {
      wantsPlay = false;
      playReq++;
      audio.pause();
      syncPlayState();
    }
  }

  async function step(dir, ended = false) {
    if (!libraryLoaded && ensureLibrary) {
      await ensureLibrary({ autoplay: false });
    }
    if (!playlist.tracks.length) return;
    const auto = ended || !audio.paused || wantsPlay;
    const next = playlist.advance(dir, ended);
    if (next) loadTrack(next, auto);
  }

  function cycleMode() {
    const next = playbackModes[(playbackModes.indexOf(playlist.mode) + 1) % playbackModes.length];
    playlist.setMode(next);
    writeSetting("music-mode-v2", next);
    syncMode();
  }

  function switchPlaylist(playlistId, { autoplay } = {}) {
    const target = availablePlaylists.find((p) => p.id === playlistId || p.name === playlistId);
    if (!target || target.id === activePlaylistDef.id) return;
    const shouldPlay = autoplay ?? (!audio.paused || wantsPlay);
    activePlaylistDef = target;
    writeSetting("music-playlist", target.id);
    playlist = createPlaylist(target.tracks, playlist.mode);
    if (playlist.mode === "shuffle" && target.tracks.length > 1) {
      const pick = target.tracks[Math.floor(Math.random() * target.tracks.length)];
      if (pick) playlist.select(pick.id);
    }
    syncMode();
    loadTrack(playlist.current, shouldPlay);
  }

  function setLibrary({ playlists = [], tracks = [] } = {}, { autoplay = false, deferResolve = false, silentInit = false } = {}) {
    resolvedCache.clear();
    if (!silentInit) {
      libraryLoaded = true;
      libraryPending = false;
    }
    if (playlists.length > 0) {
      availablePlaylists = playlists;
    } else if (tracks.length > 0) {
      availablePlaylists = [{ id: "__default__", name: "全部曲目", subtitle: "全站收录曲库", badge: "ALL", tracks }];
    } else {
      availablePlaylists = [];
    }

    if (!availablePlaylists.length) {
      activePlaylistDef = emptyPlaylist;
      playlist = createPlaylist([], playlist.mode);
      currentSub = silentInit && libraryPending ? "塞壬唱片 · 点击播放" : "暂未收录曲目";
      loadTrack(null, false);
      return;
    }

    const savedPlaylistId = readSetting("music-playlist", "");
    activePlaylistDef = availablePlaylists.find((p) => p.id === savedPlaylistId || p.name === savedPlaylistId)
      ?? availablePlaylists[0];
    playlist = createPlaylist(activePlaylistDef.tracks, playlist.mode);
    if (playlist.mode === "shuffle" && activePlaylistDef.tracks.length > 1) {
      const pick = activePlaylistDef.tracks[Math.floor(Math.random() * activePlaylistDef.tracks.length)];
      if (pick) playlist.select(pick.id);
    }
    syncMode();
    loadTrack(playlist.current, autoplay, { deferResolve });
  }

  function animateOpenModal(originEl) {
    if (!modal || reduceMotion.matches) return;
    const shell = modal.querySelector("#music-modal-shell");
    if (!shell || typeof shell.animate !== "function") return;
    modalAnim?.cancel();
    let dx = 0;
    let dy = 20;
    let sx = 0.86;
    if (originEl && typeof originEl.getBoundingClientRect === "function") {
      const from = originEl.getBoundingClientRect();
      const to = shell.getBoundingClientRect();
      if (from.width > 0 && to.width > 0) {
        dx = (from.left + from.width / 2) - (to.left + to.width / 2);
        dy = (from.top + from.height / 2) - (to.top + to.height / 2);
        sx = Math.max(0.36, Math.min(0.68, from.width / to.width));
      }
    }
    modalAnim = shell.animate(
      [
        { opacity: 0, transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(${sx.toFixed(3)})` },
        { opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" },
      ],
      { duration: 340, easing: "cubic-bezier(.22, 1, .36, 1)" },
    );
  }

  function openModal(originEl = cdCase) {
    if (!modal || modal.open) return;
    if (!libraryLoaded && ensureLibrary) {
      ensureLibrary({ autoplay: false });
    } else if (playlist.current && !activeCoverTrackId && !getCachedPlayback(playlist.current.id)) {
      loadTrack(playlist.current, false);
    }
    renderPlaylistUI();
    syncPlayState();
    syncProgress();
    syncVolumeUI();
    modal.showModal();
    animateOpenModal(originEl);
  }

  function closeModal() {
    if (!modal?.open) return;
    modalAnim?.cancel();
    modal.close();
  }

  // 塞壬卡与浮窗播放控制
  for (const btn of msrPlayButtons) btn.addEventListener("click", togglePlay);
  for (const btn of msrStepButtons) btn.addEventListener("click", () => step(Number(btn.dataset.musicStep)));

  // 顶栏播放控制：按当前激活卡片自动路由至塞壬唱片、本地桥接、本地碟片或 Spotify
  for (const btn of barPlayBtns) {
    btn.addEventListener("click", () => {
      if (activeDeck === "spotify" && spotify.isConnected) void spotify.sendCommand("toggle");
      else if (activeDeck === "smtc" && useBridge && smtc?.isConnected) smtc.sendCommand("toggle");
      else if (activeDeck === "smtc" && !useBridge && localDisc && localDisc.state.count > 0) localDisc.toggle();
      else void togglePlay();
    });
  }
  for (const btn of barStepBtns) {
    btn.addEventListener("click", () => {
      const dir = Number(btn.dataset.musicStep);
      if (activeDeck === "spotify" && spotify.isConnected) void spotify.sendCommand(dir < 0 ? "prev" : "next");
      else if (activeDeck === "smtc" && useBridge && smtc?.isConnected) smtc.sendCommand(dir < 0 ? "prev" : "next");
      else if (activeDeck === "smtc" && !useBridge && localDisc && localDisc.state.count > 0) localDisc.step(dir);
      else void step(dir);
    });
  }

  // Spotify 卡片控制
  for (const btn of spCase.querySelectorAll("[data-sp-cmd]")) {
    btn.addEventListener("click", () => { void spotify.sendCommand(btn.dataset.spCmd); });
  }
  spLoginBtn?.addEventListener("click", () => { void spotify.login(); });
  spLogoutBtn?.addEventListener("click", () => spotify.logout());

  // Linux 一键安装命令复制按钮（卡片内引导态 & 模态弹窗通用）
  async function copyText(text) {
    if (!text) return false;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {}
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }
  for (const rootEl of [cdRoot, guideDialog].filter(Boolean)) {
    for (const btn of rootEl.querySelectorAll("[data-copy-linux-cmd]")) {
      const origLabel = btn.textContent;
      let resetTimer = null;
      btn.addEventListener("click", async () => {
        const ok = await copyText(platform.installCmd);
        btn.textContent = ok ? "已复制 ✓" : "复制失败";
        clearTimeout(resetTimer);
        resetTimer = setTimeout(() => { btn.textContent = origLabel; }, 1800);
      });
    }
  }

  // SMTC / MPRIS / 本地碟片 卡片控制与切换事件
  for (const btn of smtcCase.querySelectorAll("[data-smtc-cmd]")) {
    btn.addEventListener("click", () => smtc?.sendCommand(btn.dataset.smtcCmd));
  }
  for (const btn of smtcCase.querySelectorAll("[data-local-cmd]")) {
    btn.addEventListener("click", () => {
      const c = btn.dataset.localCmd;
      if (c === "toggle") localDisc?.toggle();
      else if (c === "prev") localDisc?.step(-1);
      else if (c === "next") localDisc?.step(1);
    });
  }
  for (const btn of smtcCase.querySelectorAll("[data-local-pick]")) {
    btn.addEventListener("click", () => localDiscInput?.click());
  }
  localDiscInput?.addEventListener("change", () => {
    if (localDiscInput.files?.length) {
      if (!audio.paused) audio.pause();
      void localDisc?.addFiles(localDiscInput.files, { autoplay: true });
      localDiscInput.value = "";
    }
  });
  if (!useBridge && localDisc) {
    smtcCase.addEventListener("dragover", (ev) => {
      ev.preventDefault();
      smtcCase.classList.add("is-drop-over");
    });
    smtcCase.addEventListener("dragleave", () => smtcCase.classList.remove("is-drop-over"));
    smtcCase.addEventListener("drop", (ev) => {
      ev.preventDefault();
      smtcCase.classList.remove("is-drop-over");
      if (ev.dataTransfer?.files?.length) {
        if (!audio.paused) audio.pause();
        void localDisc.addFiles(ev.dataTransfer.files, { autoplay: true });
      }
    });
  }

  for (const btn of cdRoot.querySelectorAll("[data-deck-switch]")) {
    btn.addEventListener("click", () => switchDeck(btn.dataset.deckSwitch, { dir: 1 }));
  }
  for (const btn of cdRoot.querySelectorAll("[data-deck-next]")) {
    btn.addEventListener("click", () => switchDeck(nextDeckOf(activeDeck, 1), { dir: -1 }));
  }
  smtcEntryBtn?.addEventListener("click", () => {
    if (!useBridge) {
      switchDeck("smtc", { dir: -1 });
      return;
    }
    if (smtc.isConnected || smtc.state.enabled) {
      switchDeck("smtc", { dir: -1 });
    } else {
      openGuideModal();
    }
  });
  guideDialog?.addEventListener("click", (ev) => {
    if (ev.target === guideDialog || ev.target.closest("[data-smtc-modal-close]")) {
      closeGuideModal();
    }
  });
  guideDialog?.addEventListener("cancel", () => {
    if (smtc && (activeDeck !== "smtc" || smtc.state.phase !== "guide")) smtc.stopInstallPoll();
  });

  cdMode.addEventListener("click", cycleMode);
  mmModeBtn?.addEventListener("click", cycleMode);

  cdRoot.querySelector("#cd-stage-open")?.addEventListener("click", () => openModal(cdCase));
  cdRoot.querySelector("#cd-open-modal")?.addEventListener("click", () => openModal(cdCase));
  cdRoot.querySelector("#cd-playlist-chip")?.addEventListener("click", () => openModal(cdCase));
  barRoot.querySelector("[data-music-open]")?.addEventListener("click", () => {
    if (activeDeck === "spotify") {
      cdRoot.scrollIntoView({ behavior: reduceMotion.matches ? "auto" : "smooth", block: "center" });
    } else if (activeDeck === "smtc") {
      if (useBridge && !smtc?.isConnected) openGuideModal();
      else cdRoot.scrollIntoView({ behavior: reduceMotion.matches ? "auto" : "smooth", block: "center" });
    } else {
      openModal(barRoot);
    }
  });

  modal?.addEventListener("click", (event) => {
    if (event.target === modal || event.target.closest("[data-mm-close]")) {
      closeModal();
      return;
    }
    const plBtn = event.target.closest("[data-pick-playlist]");
    if (plBtn) {
      switchPlaylist(plBtn.dataset.pickPlaylist);
      return;
    }
    const trackBtn = event.target.closest("[data-pick-track]");
    if (trackBtn) {
      playlist.select(trackBtn.dataset.pickTrack);
      loadTrack(playlist.current, true);
    }
  });

  function bindSeekControl(seekEl) {
    if (!seekEl) return;
    seekEl.addEventListener("pointerdown", () => { isSeeking = true; });
    seekEl.addEventListener("input", () => {
      const pct = Number(seekEl.value) / 10;
      const pctStr = `${pct.toFixed(2)}%`;
      for (const el of [mmSeek, cdSeek].filter(Boolean)) {
        el.value = seekEl.value;
        el.style.setProperty("--seek-pct", pctStr);
      }
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        const target = (pct / 100) * audio.duration;
        const curStr = formatTime(target);
        if (mmCurTime) mmCurTime.textContent = curStr;
        cdTime.textContent = `${curStr} / ${formatTime(audio.duration)}`;
      }
    });
    const commitSeek = () => {
      if (!isSeeking) return;
      isSeeking = false;
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        audio.currentTime = (Number(seekEl.value) / 1000) * audio.duration;
      }
    };
    seekEl.addEventListener("change", commitSeek);
    seekEl.addEventListener("pointerup", commitSeek);
  }
  bindSeekControl(mmSeek);
  bindSeekControl(cdSeek);

  for (const btn of [mmMuteBtn, cdMuteBtn].filter(Boolean)) {
    btn.addEventListener("click", () => {
      audio.muted = !audio.muted;
      syncVolumeUI();
    });
  }
  for (const volEl of [mmVol, cdVol].filter(Boolean)) {
    volEl.addEventListener("input", () => {
      const v = Math.max(0, Math.min(100, Number(volEl.value) || 0));
      audio.muted = v === 0;
      audio.volume = v / 100;
      writeSetting("volume", v);
      syncVolumeUI();
    });
  }

  for (const evt of ["play", "pause", "ended", "timeupdate", "loadedmetadata", "durationchange", "emptied"]) {
    audio.addEventListener(evt, () => { syncPlayState(); syncProgress(); });
  }
  audio.addEventListener("ended", () => step(1, true));
  for (const img of [coverImg, mmCover].filter(Boolean)) {
    img.addEventListener("error", () => { img.hidden = true; });
  }
  smtcCover?.addEventListener("error", () => {
    failedSmtcCover = smtcCover.getAttribute("src") || "";
    smtcCover.hidden = true;
  });
  spCover?.addEventListener("error", () => {
    failedSpCover = spCover.getAttribute("src") || "";
    spCover.hidden = true;
  });

  if (useBridge && smtc) {
    smtc.subscribe(renderSmtcUI);
    // 老访客页面加载无感自动拉起（仅当 localStorage.smtc_enabled === "1" 时触发）
    void smtc.autoConnectOnLoad();
  } else if (localDisc) {
    localDisc.subscribe(renderLocalDiscUI);
  }

  spotify.subscribe(renderSpotifyUI);
  void spotify.init().then(({ justConnected } = {}) => {
    if (justConnected) switchDeck("spotify", { dir: -1, skipDebounce: true });
  });

  applyDeckClasses();
  syncMode();
  syncVolumeUI();
  setLibrary({ playlists: initialPlaylists, tracks: initialTracks }, { silentInit: !libraryLoaded });

  return {
    setLibrary,
    ensurePreview() {
      if (playlist.current && !activeCoverTrackId && !getCachedPlayback(playlist.current.id)) {
        loadTrack(playlist.current, false);
      }
    },
    togglePlay,
    next: () => step(1),
    openModal,
    closeModal,
    switchPlaylist,
    switchDeck,
    openSmtcGuide: openGuideModal,
    get activeDeck() { return activeDeck; },
    get current() { return playlist.current; },
    get playlist() { return activePlaylistDef; },
  };
}
