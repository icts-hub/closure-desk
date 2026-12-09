import { escapeHtml } from "../blog/markup.js";
import hgZone1East from "../assets/masses-travels/hg-zone1-east.webp";
import hgZone1Right from "../assets/masses-travels/hg-zone1-right.webp";
import hgZone2Crimson from "../assets/masses-travels/hg-zone2-crimson.webp";
import hgZone3Ex from "../assets/masses-travels/hg-zone3-ex.webp";
import hgArc2 from "../assets/masses-travels/hg-arc-2.webp";
import hgArc3 from "../assets/masses-travels/hg-arc-3.webp";
import hgLetterE from "../assets/masses-travels/hg-letter-e.webp";
import hgLetterS from "../assets/masses-travels/hg-letter-s.webp";
import hgDoveTelemetry from "../assets/masses-travels/hg-dove-telemetry.webp";
import hgDoveRight from "../assets/masses-travels/hg-dove-right.webp";
import hgBirdGliding from "../assets/masses-travels/hg-bird-gliding.webp";
import hgCrowdHalos from "../assets/masses-travels/hg-crowd-halos.webp";
import hgHalosDec from "../assets/masses-travels/hg-halos-dec.webp";
import hgAsciiField from "../assets/masses-travels/hg-ascii-field.webp";
import hgGlowBars from "../assets/masses-travels/hg-glow-bars.webp";
import hgExMosaic from "../assets/masses-travels/hg-ex-mosaic.webp";
import hgLogoLaterano from "../assets/masses-travels/hg-logo-laterano.webp";
import hgTag333 from "../assets/masses-travels/hg-tag-333.webp";
import hgTagHash from "../assets/masses-travels/hg-tag-hash.webp";
import dsBridgesEmblem from "../assets/death-stranding/ds-bridges-emblem.webp";
import dsBridgesWordmarkDark from "../assets/death-stranding/ds-bridges-wordmark-dark.webp";
import dsBridgesWordmarkWhite from "../assets/death-stranding/ds-bridges-wordmark-white.webp";
import dsValleyMist from "../assets/death-stranding/ds-valley-mist.webp";
import dsValleyVista from "../assets/death-stranding/ds-valley-vista.webp";
import dsKjpBlack from "../assets/death-stranding/ds-kjp-black.webp";
import dsKjpWhite from "../assets/death-stranding/ds-kjp-white.webp";
import dsUcaSeal from "../assets/death-stranding/ds-uca-seal.webp";

const SESSION_KEY = "mt-sanctuary:entered";
const IGNORED_KEYS = new Set([
  "Shift", "Control", "Alt", "Meta", "CapsLock", "NumLock", "ScrollLock",
  "F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10", "F11", "F12",
]);

/** 鹰角网络《众生行记》官方原始平面构图层（遵循官方留白排版语言：建筑测绘底景 × 极细弧线 × 巨幅衬线字母 × 手绘飞鸽 × ASCII 矩阵 × 光环剪影，绝不硬贴蚀刻章/立绘/活动 Logo） */
function buildHypergryphStage() {
  return `
    <!-- 表世界（圣白几何）：鹰角官方 act42side_zone1 建筑测绘底景（正片叠底柔和融纸） -->
    <img class="si-hg is-zone-left is-light-only" src="${hgZone1East}" alt="" decoding="async" draggable="false">
    <img class="si-hg is-zone-right is-light-only" src="${hgZone1Right}" alt="" decoding="async" draggable="false">
    <!-- 里世界（Dark EX）：鹰角官方 zone3 去白边构成底景 + zone2 绯红构成 + 竖向扫描矩阵 + EX 像素侧影 -->
    <img class="si-hg is-zone-ex is-dark-only" src="${hgZone3Ex}" alt="" decoding="async" draggable="false">
    <img class="si-hg is-zone-crimson is-dark-only" src="${hgZone2Crimson}" alt="" decoding="async" draggable="false">
    <img class="si-hg is-glow-bars is-dark-only" src="${hgGlowBars}" alt="" decoding="async" draggable="false">
    <img class="si-hg is-ex-mosaic is-dark-only" src="${hgExMosaic}" alt="" decoding="async" draggable="false">

    <!-- 鹰角原版平面统合线：大尺度极细轨道弧线 + 巨幅古典衬线 E + 拉特兰翼环淡印 -->
    <img class="si-hg is-arc-left" src="${hgArc2}" alt="" decoding="async" draggable="false">
    <img class="si-hg is-arc-bottom" src="${hgArc3}" alt="" decoding="async" draggable="false">
    <img class="si-hg is-letter-e" src="${hgLetterE}" alt="" decoding="async" draggable="false">
    <img class="si-hg is-laterano" src="${hgLogoLaterano}" alt="" decoding="async" draggable="false">

    <!-- 呼吸感前景点缀：飞鸽群测绘 · 振翅三鸽 · 蓝色光环浮标 · 贴地众生剪影 · ASCII 字符云 · 蓝标微戳 -->
    <img class="si-hg is-dove-tl" src="${hgDoveTelemetry}" alt="" decoding="async" draggable="false">
    <img class="si-hg is-dove-br" src="${hgDoveRight}" alt="" decoding="async" draggable="false">
    <img class="si-hg is-halos-tr" src="${hgHalosDec}" alt="" decoding="async" draggable="false">
    <img class="si-hg is-crowd-bl" src="${hgCrowdHalos}" alt="" decoding="async" draggable="false">
    <img class="si-hg is-ascii-br" src="${hgAsciiField}" alt="" decoding="async" draggable="false">
    <img class="si-hg is-tag-bl" src="${hgTag333}" alt="" decoding="async" draggable="false">
    <img class="si-hg is-tag-tr" src="${hgTagHash}" alt="" decoding="async" draggable="false">
  `;
}

/** 生成 36 刻度维特鲁威罗盘外圈 + 六弹巢圆环 + 阿基米德螺线 + 电光蓝狙击镜弧线 SVG。 */
function buildGeometrySvg() {
  const cx = 260;
  const cy = 260;
  const ticks = [];
  for (let i = 0; i < 36; i++) {
    const rad = (i * 10 * Math.PI) / 180;
    const isMajor = i % 3 === 0;
    const r1 = isMajor ? 228 : 235;
    const r2 = 244;
    const x1 = (cx + Math.cos(rad) * r1).toFixed(1);
    const y1 = (cy + Math.sin(rad) * r1).toFixed(1);
    const x2 = (cx + Math.cos(rad) * r2).toFixed(1);
    const y2 = (cy + Math.sin(rad) * r2).toFixed(1);
    ticks.push(
      `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${isMajor ? "var(--mt-primary)" : "var(--ink)"}" stroke-opacity="${isMajor ? "0.68" : "0.24"}" stroke-width="${isMajor ? "1.3" : "0.8"}"/>`,
    );
  }

  // 6 枚左轮弹巢分布（罗马数字 I–VI，步进 60°），第 1 枚对齐 12 点位绯红圣印
  const ROMANS = ["I", "II", "III", "IV", "V", "VI"];
  const chambers = [];
  for (let i = 0; i < 6; i++) {
    const rad = ((i * 60 - 90) * Math.PI) / 180;
    const x = (cx + Math.cos(rad) * 190).toFixed(1);
    const y = (cy + Math.sin(rad) * 190).toFixed(1);
    const isPrimary = i === 0;
    chambers.push(`
      <g>
        <circle cx="${x}" cy="${y}" r="17" fill="var(--glass-bg)" fill-opacity="0.86" stroke="${isPrimary ? "var(--mt-crimson)" : "var(--mt-gold)"}" stroke-opacity="${isPrimary ? "0.94" : "0.68"}" stroke-width="${isPrimary ? "1.6" : "1.1"}"/>
        <circle cx="${x}" cy="${y}" r="12.5" fill="none" stroke="var(--mt-gold)" stroke-opacity="0.34" stroke-width="0.7" stroke-dasharray="2 3"/>
        <text x="${x}" y="${(Number(y) + 3.5).toFixed(1)}" text-anchor="middle" font-family="var(--font-display)" font-size="9.5" font-weight="700" fill="${isPrimary ? "var(--mt-crimson)" : "var(--muted)"}">${ROMANS[i]}</text>
      </g>`);
  }

  // 12 枚克莱因蓝菱形星链光环 + 罗马数字钟盘刻度
  const clockNumerals = ["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"];
  const rosePetals = [];
  for (let i = 0; i < 12; i++) {
    const rad = ((i * 30 - 90) * Math.PI) / 180;
    const dx = (cx + Math.cos(rad) * 164).toFixed(1);
    const dy = (cy + Math.sin(rad) * 164).toFixed(1);
    const nx = (cx + Math.cos(rad) * 212).toFixed(1);
    const ny = (cy + Math.sin(rad) * 212 + 3.5).toFixed(1);
    const deg = i * 30;
    rosePetals.push(
      `<polygon points="0,-5.5 3.4,0 0,5.5 -3.4,0" transform="translate(${dx} ${dy}) rotate(${deg})" fill="var(--mt-primary)" fill-opacity="${i % 3 === 0 ? "0.88" : "0.42"}"/>`,
      `<text x="${nx}" y="${ny}" text-anchor="middle" font-family="var(--font-display)" font-size="9" font-weight="600" fill="var(--ink)" fill-opacity="${i % 3 === 0 ? "0.62" : "0.28"}">${clockNumerals[i]}</text>`,
    );
  }

  // 阿基米德螺线采样路径
  const spiralPts = [];
  const turns = 1.55;
  const steps = 84;
  for (let i = 0; i <= steps; i++) {
    const frac = i / steps;
    const angle = frac * turns * Math.PI * 2 - Math.PI * 0.5;
    const radius = 26 + frac * 174;
    const px = (cx + Math.cos(angle) * radius).toFixed(1);
    const py = (cy + Math.sin(angle) * radius).toFixed(1);
    spiralPts.push(`${i === 0 ? "M" : "L"}${px} ${py}`);
  }

  return `<svg class="si-geometry" viewBox="0 0 520 520" aria-hidden="true">
    <g class="si-orbit-outer">
      <circle cx="${cx}" cy="${cy}" r="248" fill="none" stroke="var(--ink)" stroke-opacity="0.22" stroke-width="10" stroke-dasharray="110 38 150 52 84 44" class="si-draw" pathLength="1" style="--d:40ms"/>
      <circle cx="${cx}" cy="${cy}" r="224" fill="none" stroke="var(--mt-primary)" stroke-opacity="0.42" stroke-width="1" stroke-dasharray="2 6"/>
      ${ticks.join("")}
      ${rosePetals.join("")}
      <text x="260" y="9" text-anchor="middle" font-family="var(--font-display)" font-size="9.5" font-weight="700" letter-spacing="2" fill="var(--mt-primary)" opacity="0.95">I · A1</text>
      <text x="260" y="517" text-anchor="middle" font-family="var(--font-display)" font-size="9.5" font-weight="700" letter-spacing="2" fill="var(--mt-crimson)" opacity="0.95">II · A2</text>
      <text x="512" y="263" text-anchor="middle" font-family="var(--font-display)" font-size="9.5" font-weight="700" fill="var(--ink)" opacity="0.72">X</text>
      <text x="8" y="263" text-anchor="middle" font-family="var(--font-display)" font-size="9.5" font-weight="700" fill="var(--ink)" opacity="0.72">Y</text>
    </g>

    <g fill="none">
      <circle cx="${cx}" cy="${cy}" r="188" stroke="var(--ink)" stroke-opacity="0.34" stroke-width="1.2" class="si-draw" pathLength="1" style="--d:120ms"/>
      <rect x="127" y="127" width="266" height="266" stroke="var(--ink)" stroke-opacity="0.34" stroke-width="1.1" class="si-draw" pathLength="1" style="--d:220ms"/>
      <rect x="127" y="127" width="266" height="266" transform="rotate(45 260 260)" stroke="var(--mt-primary)" stroke-opacity="0.52" stroke-width="1.15" class="si-draw" pathLength="1" style="--d:310ms"/>
      <path d="${spiralPts.join(" ")}" stroke="var(--mt-primary)" stroke-opacity="0.52" stroke-width="1.2" class="si-draw" pathLength="1" style="--d:380ms"/>
      <line x1="20" y1="260" x2="500" y2="260" stroke="var(--ink)" stroke-opacity="0.22" stroke-width="0.9" class="si-draw" pathLength="1" style="--d:260ms"/>
      <line x1="260" y1="20" x2="260" y2="500" stroke="var(--ink)" stroke-opacity="0.22" stroke-width="0.9" class="si-draw" pathLength="1" style="--d:260ms"/>
      <line x1="48" y1="472" x2="472" y2="48" stroke="var(--mt-primary)" stroke-opacity="0.32" stroke-width="1.1" class="si-draw" pathLength="1" style="--d:300ms"/>
    </g>

    <g class="si-scope-arc" fill="none">
      <path d="M 260 44 A 216 216 0 0 1 476 260" stroke="var(--mt-primary)" stroke-width="4.2" stroke-linecap="butt"/>
      <path d="M 260 476 A 216 216 0 0 1 44 260" stroke="var(--ink)" stroke-width="2.6" stroke-opacity="0.65" stroke-linecap="butt"/>
      <rect x="408" y="102" width="9" height="9" fill="var(--mt-primary)"/>
      <circle cx="107.3" cy="412.7" r="4.5" fill="var(--mt-crimson)"/>
    </g>

    <g class="si-orbit-chambers">
      ${chambers.join("")}
    </g>
  </svg>`;
}

function formatClockText() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}.${pad(now.getMonth() + 1)}.${pad(now.getDate())} · ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}

/**
 * 挂载纯粹构成主义 × 拉特兰几何入场幕布（白鸽 · 六弹巢左轮 · 铳机械蓝图）：
 * - 彻底摒弃角色立绘与官方活动 Logo 拼贴，全矢量俄式构成主义几何原件渲染；
 * - 任意按键（非纯修饰键）或点击屏幕触发三阶段 60fps 仪式入场：
 *   1) 六弹巢 60° 上膛 + 对角圣光脉冲；
 *   2) 双扇圣堂几何幕布斜向开启；
 *   3) 底层书桌钢脊拉射 + 8 大模块交错卡位入场。
 */
export function mountSanctuaryIntro(el, { getSiteName, initialSpace = "desk", onToggleTheme, onEnterComplete } = {}) {
  if (!el) {
    return { replay() {}, syncSiteName() {}, isOpen: () => false };
  }

  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const params = new URLSearchParams(location.search);
  const forceIntro = params.get("intro") === "1";
  const skipIntro = params.get("skipIntro") === "1" || navigator.webdriver === true;

  let isOpen = false;
  let isExiting = false;
  let rafId = 0;
  let clockTimer = 0;
  let pointer = { x: 0.5, y: 0.5, active: false };
  const burstRings = [];

  function shouldAutoOpen() {
    if (forceIntro) return true;
    if (skipIntro) return false;
    if (initialSpace !== "desk") return false;
    try {
      return sessionStorage.getItem(SESSION_KEY) !== "1";
    } catch {
      return true;
    }
  }

  function currentSiteName() {
    const raw = (getSiteName?.() || "").trim();
    return raw || "冻鱼的小站";
  }

  function isDeathStranding() {
    return document.documentElement.dataset.theme === "death-stranding";
  }

  function themeLabel() {
    const dark = document.documentElement.dataset.mode === "dark";
    if (isDeathStranding()) {
      return dark ? "CUFF LINKS 暗色终端 · 切冰岛晨雾" : "CHIRAL MIST 冰岛晨雾 · 切暗色终端";
    }
    return dark ? "EX 黑曜解剖 · 切圣白几何" : "圣白几何构成 · 切 EX 解剖";
  }

  function renderMarkup() {
    const isDark = document.documentElement.dataset.mode === "dark";
    if (isDeathStranding()) {
      el.innerHTML = `
        <div class="si-door is-left" aria-hidden="true"></div>
        <div class="si-door is-right" aria-hidden="true"></div>
        <div class="ds-intro-stage" aria-hidden="true">
          <img class="ds-intro-bg is-light-only" src="${dsValleyMist}" alt="" decoding="async" draggable="false">
          <img class="ds-intro-bg is-dark-only" src="${dsValleyVista}" alt="" decoding="async" draggable="false">
          <div class="ds-intro-vignette"></div>
          <div class="ds-intro-scanlines"></div>
          <span class="ds-intro-dash is-tl"></span>
          <span class="ds-intro-dash is-tr"></span>
          <span class="ds-intro-dash is-bl"></span>
          <span class="ds-intro-dash is-br"></span>
        </div>
        <canvas class="si-canvas" id="si-canvas" aria-hidden="true"></canvas>

        <div class="si-hud ds-intro-hud">
          <div class="si-hud-row">
            <span class="si-hud-tag"><i class="si-hud-dot"></i>B-Handcuffs Auto Calibration Check OK. READY.</span>
            <div class="si-hud-right-group">
              ${onToggleTheme ? `<button class="si-theme-switch" type="button" id="si-theme-switch" data-si-ignore>${escapeHtml(themeLabel())}</button>` : ""}
              <span class="ds-intro-online"><i></i>ONLINE</span>
              <span id="si-clock">${escapeHtml(formatClockText())}</span>
            </div>
          </div>
          <div class="si-hud-row ds-intro-foot">
            <span class="ds-intro-studio">
              <img class="is-light-only" src="${dsKjpBlack}" alt="" decoding="async" draggable="false">
              <img class="is-dark-only" src="${dsKjpWhite}" alt="" decoding="async" draggable="false">
              <span>UNITED CITIES OF AMERICA · CHIRAL NETWORK TERMINAL</span>
            </span>
            <span class="ds-intro-telemetry">Q-PID AUTH // UCA-01 · 120.0 kg · STRAND READY</span>
          </div>
        </div>

        <div class="si-center ds-intro-center">
          <img class="ds-intro-emblem" src="${dsUcaSeal}" alt="" decoding="async" draggable="false" aria-hidden="true">
          <div class="ds-intro-wordmark-wrap" aria-hidden="true">
            <img class="ds-intro-wordmark is-light-only" src="${dsBridgesWordmarkDark}" alt="" decoding="async" draggable="false">
            <img class="ds-intro-wordmark is-dark-only" src="${dsBridgesWordmarkWhite}" alt="" decoding="async" draggable="false">
          </div>
          <h1 class="ds-intro-title" id="si-site-title">${escapeHtml(currentSiteName())}</h1>
          <p class="ds-intro-sub">DELIVERY TERMINAL // PERSONAL CHIRAL ARCHIVE</p>
          <div class="ds-intro-pillars" aria-label="博客终端节点">
            <span>书桌终端</span><i></i><span>档案阅览</span><i></i><span>装备制造</span><i></i><span>契约友链</span>
          </div>
          <button class="ds-intro-cta" type="button" id="si-enter-btn">
            <span class="ds-cta-flare" aria-hidden="true"></span>
            <span class="ds-cta-text">ESTABLISH CHIRAL LINK</span>
          </button>
          <p class="ds-intro-hint">按任意键或点击屏幕接入开罗尔网络</p>
        </div>
      `;
      const switchBtn = el.querySelector("#si-theme-switch");
      if (switchBtn && onToggleTheme) {
        switchBtn.addEventListener("pointerdown", (ev) => ev.stopPropagation());
        switchBtn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          onToggleTheme();
          syncThemeText();
        });
      }
      return;
    }
    el.innerHTML = `
      <div class="si-door is-left" aria-hidden="true"></div>
      <div class="si-door is-right" aria-hidden="true"></div>
      <!-- 鹰角网络官方《众生行记》原始美术构成舞台 -->
      <div class="si-construct-stage" aria-hidden="true">
        ${buildHypergryphStage()}
      </div>
      <!-- 构成主义高反差斜切黑蓝平行四边形块 + 01.02.03.04. 标定柱 -->
      <div class="si-const-frame" aria-hidden="true">
        <i class="si-slash is-tl-1"></i>
        <i class="si-slash is-tl-2"></i>
        <i class="si-slash is-br-1"></i>
        <i class="si-slash is-br-2"></i>
        <ol class="si-index-rail"><li>01.</li><li>02.</li><li>03.</li><li>04.</li></ol>
      </div>
      <div class="si-holy-glow" aria-hidden="true"></div>
      <div class="si-seam-beam" aria-hidden="true"></div>
      <span class="si-comp-ribbon is-left" aria-hidden="true">LATERANO · ACT.42 · SANCTUM</span>
      <span class="si-comp-ribbon is-right" aria-hidden="true">GEOMETRY · CONSTRUCT · N.1</span>
      <canvas class="si-canvas" id="si-canvas" aria-hidden="true"></canvas>

      <div class="si-hud">
        <div class="si-hud-row">
          <span class="si-hud-tag"><i class="si-hud-dot"></i>${isDark ? "EX // ZONE-03 ARCHIVE" : "SANCTUARY ARCHIVE // N.1"}</span>
          <div class="si-hud-right-group">
            ${onToggleTheme ? `<button class="si-theme-switch" type="button" id="si-theme-switch" data-si-ignore>${escapeHtml(themeLabel())}</button>` : ""}
            <span id="si-clock">${escapeHtml(formatClockText())}</span>
          </div>
        </div>
        <div class="si-hud-row">
          <span id="si-hud-bl">${isDark ? "LATERANO EX · Z-AXIS TELEMETRY" : "LATERANO · PERSONAL DESK"}</span>
          <span class="si-hud-ascii">01001001 01000011 01010100 01010011\n&lt;&lt;&lt;&lt;&lt;&lt; ACT.42 // -333 ↵</span>
        </div>
      </div>

      <div class="si-center">
        ${buildGeometrySvg()}
        <div class="si-glass-emblem">
          <img class="si-emblem-dove" src="${hgBirdGliding}" alt="" decoding="async" draggable="false" aria-hidden="true">
          <img class="si-emblem-crest" src="${hgLetterS}" alt="" decoding="async" draggable="false" aria-hidden="true">
          <i class="si-anchor is-tl" aria-hidden="true"></i>
          <i class="si-anchor is-tr" aria-hidden="true"></i>
          <i class="si-anchor is-bl" aria-hidden="true"></i>
          <i class="si-anchor is-br" aria-hidden="true"></i>
          <div class="si-op-bar" aria-hidden="true">
            <span>ARCHIVE // 01</span>
            <em>ICTS · DESK</em>
          </div>
          <span class="si-eyebrow">${isDark ? "EX CODEX // Z-AXIS" : "SANCTUARY &amp; GEOMETRY // N.1"}</span>
          <h1 class="si-title" id="si-site-title">${escapeHtml(currentSiteName())}</h1>
          <p class="si-subtitle">Constructivist Study · Personal Desk</p>
          <span class="si-divider" aria-hidden="true">◆</span>
          <div class="si-blog-pillars" aria-label="博客导航空间">
            <span>书桌</span><i></i><span>文章</span><i></i><span>项目</span><i></i><span>友链</span>
          </div>
          <button class="si-prompt" type="button" id="si-enter-btn">
            <span class="si-prompt-reticle" aria-hidden="true"></span>
            <span>TOUCH ANY BUTTON</span>
          </button>
          <p class="si-prompt-sub">按任意键或点击屏幕任意处进入书桌</p>
        </div>
      </div>
    `;
    const switchBtn = el.querySelector("#si-theme-switch");
    if (switchBtn && onToggleTheme) {
      switchBtn.addEventListener("pointerdown", (ev) => {
        ev.stopPropagation();
      });
      switchBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        onToggleTheme();
        syncThemeText();
      });
    }
  }

  function syncThemeText() {
    const isDark = document.documentElement.dataset.mode === "dark";
    const sw = el.querySelector("#si-theme-switch");
    if (sw) sw.textContent = themeLabel();
    if (isDeathStranding()) return;
    const eyebrow = el.querySelector(".si-eyebrow");
    if (eyebrow) eyebrow.textContent = isDark ? "EX CODEX // Z-AXIS" : "SANCTUARY & GEOMETRY // N.1";
    const hudTag = el.querySelector(".si-hud-tag");
    if (hudTag) hudTag.innerHTML = `<i class="si-hud-dot"></i>${isDark ? "EX // ZONE-03 ARCHIVE" : "SANCTUARY ARCHIVE // N.1"}`;
    const hudBl = el.querySelector("#si-hud-bl");
    if (hudBl) hudBl.textContent = isDark ? "LATERANO EX · Z-AXIS TELEMETRY" : "LATERANO · PERSONAL DESK";
  }

  function startAmbientCanvas() {
    cancelAnimationFrame(rafId);
    rafId = 0;
    const canvas = el.querySelector("#si-canvas");
    if (!canvas || typeof canvas.getContext !== "function" || reduceMotion.matches) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let dpr = 1;

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, window.innerWidth);
      height = Math.max(1, window.innerHeight);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    // 极简漂浮微羽与克莱因蓝菱形微尘（克制退居鹰角官方原画之后）
    const particles = Array.from({ length: 28 }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      vx: 0.00008 + Math.random() * 0.00014,
      vy: -(0.00009 + Math.random() * 0.00016),
      size: 6 + (i % 4) * 2.6,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.006,
      phase: Math.random() * Math.PI * 2,
      kind: i % 3 === 0 ? "feather" : "diamond",
    }));

    function drawFeather(size, alpha, dark) {
      ctx.beginPath();
      ctx.moveTo(-size, 0);
      ctx.lineTo(-size * 0.15, -size * 0.34);
      ctx.lineTo(size, -size * 0.06);
      ctx.lineTo(size * 0.1, size * 0.26);
      ctx.closePath();
      ctx.fillStyle = dark
        ? `rgba(226, 238, 255, ${alpha * 0.3})`
        : `rgba(255, 255, 255, ${alpha * 0.88})`;
      ctx.fill();
      ctx.strokeStyle = dark
        ? `rgba(27, 92, 255, ${alpha * 0.56})`
        : `rgba(0, 56, 255, ${alpha * 0.38})`;
      ctx.lineWidth = 0.85;
      ctx.stroke();
    }

    function frame(t) {
      if (!isOpen) {
        rafId = 0;
        return;
      }
      ctx.clearRect(0, 0, width, height);
      const dark = document.documentElement.dataset.mode === "dark";
      if (isDeathStranding()) {
        // 死亡搁浅序幕画布：主标题区垂直垂落黑/青开罗尔丝线 + 斜向微细时间雨 + 点击 Odradek 雷达脉冲
        const cyan = dark ? "24, 181, 240" : "0, 134, 196";
        const amber = dark ? "240, 116, 40" : "217, 95, 24";
        const strandCol = dark ? "152, 224, 255" : "14, 22, 32";
        const pxOff = (pointer.x - 0.5) * 14;

        // 12 根从标题区向下垂落至地平线的死亡搁浅标志性垂丝（致敬官方主菜单界面）
        const strandAnchors = [0.24, 0.29, 0.35, 0.40, 0.45, 0.49, 0.54, 0.59, 0.65, 0.71, 0.76];
        const topY = height * 0.43;
        for (let i = 0; i < strandAnchors.length; i++) {
          const sx = width * strandAnchors[i] + pxOff * (0.4 + (i % 3) * 0.25);
          const sway = Math.sin(t * 0.00075 + i * 1.4) * (4 + (i % 3) * 2);
          const endY = height * (0.76 + ((i * 19) % 22) / 100);
          const g = ctx.createLinearGradient(sx, topY, sx, endY);
          g.addColorStop(0, `rgba(${strandCol}, ${dark ? 0.38 : 0.48})`);
          g.addColorStop(0.55, `rgba(${strandCol}, ${dark ? 0.16 : 0.22})`);
          g.addColorStop(1, `rgba(${strandCol}, 0)`);
          ctx.strokeStyle = g;
          ctx.lineWidth = i % 2 === 0 ? 1.35 : 0.85;
          ctx.beginPath();
          ctx.moveTo(sx, topY);
          ctx.bezierCurveTo(sx + sway, topY + (endY - topY) * 0.35, sx - sway * 0.6, topY + (endY - topY) * 0.7, sx + sway * 0.4, endY);
          ctx.stroke();
        }

        // 斜向细微时间雨丝
        for (const p of particles) {
          p.x -= 0.00038;
          p.y += 0.0022 + (p.size * 0.00015);
          if (p.x < -0.05) p.x = 1.05;
          if (p.y > 1.06) { p.y = -0.06; p.x = Math.random(); }
          const rx = p.x * width;
          const ry = p.y * height;
          const len = 14 + p.size * 2.2;
          const alpha = 0.16 + 0.18 * Math.sin(t * 0.0018 + p.phase);
          ctx.strokeStyle = `rgba(${cyan}, ${dark ? alpha * 1.25 : alpha * 0.85})`;
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - len * 0.2, ry + len);
          ctx.stroke();
        }

        // 点击/按键进入时触发 Odradek 全屏青色扫描扩散波
        for (let i = burstRings.length - 1; i >= 0; i--) {
          const b = burstRings[i];
          const age = (t - b.born) / 760;
          if (age >= 1) { burstRings.splice(i, 1); continue; }
          const ease = 1 - Math.pow(1 - age, 3);
          const r = 20 + ease * Math.hypot(width, height) * 0.65;
          const fade = 1 - age;
          ctx.beginPath();
          ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(${cyan}, ${fade * 0.9})`;
          ctx.lineWidth = 2.2;
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(b.x, b.y, r * 0.76, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(${amber}, ${fade * 0.65})`;
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }

        rafId = requestAnimationFrame(frame);
        return;
      }
      const primary = dark ? "27, 92, 255" : "0, 56, 255";
      const second = dark ? "240, 20, 90" : "14, 17, 22";

      // 斜向冷白 / 电光蓝几何光束
      const sway = Math.sin(t * 0.00032) * 38;
      const beam = ctx.createLinearGradient(width * 0.16 + sway, 0, width * 0.68 + sway, height);
      beam.addColorStop(0, dark ? "rgba(27, 92, 255, 0.15)" : "rgba(255, 255, 255, 0.72)");
      beam.addColorStop(0.5, dark ? "rgba(255, 255, 255, 0.04)" : "rgba(0, 56, 255, 0.045)");
      beam.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(width * 0.16 + sway, 0);
      ctx.lineTo(width * 0.44 + sway, 0);
      ctx.lineTo(width * 0.80 + sway, height);
      ctx.lineTo(width * 0.48 + sway, height);
      ctx.closePath();
      ctx.fill();

      const pxOff = (pointer.x - 0.5) * 18;
      const pyOff = (pointer.y - 0.5) * 14;

      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vrot;
        if (p.x > 1.06) p.x = -0.06;
        if (p.y < -0.06) {
          p.y = 1.06;
          p.x = Math.random();
        }
        const x = p.x * width + pxOff * (p.size / 14);
        const y = p.y * height + pyOff * (p.size / 14);
        const alpha = 0.46 + 0.46 * Math.sin(t * 0.0014 + p.phase);

        ctx.save();
        ctx.translate(x, y);
        if (p.kind === "feather") {
          ctx.rotate(p.rot);
          drawFeather(p.size * 0.85, alpha, dark);
        } else {
          ctx.rotate(p.rot);
          const s = p.size * 0.48;
          ctx.beginPath();
          ctx.moveTo(0, -s); ctx.lineTo(s * 0.55, 0); ctx.lineTo(0, s); ctx.lineTo(-s * 0.55, 0);
          ctx.closePath();
          ctx.fillStyle = `rgba(${primary}, ${alpha * 0.44})`;
          ctx.fill();
        }
        ctx.restore();
      }

      for (let i = burstRings.length - 1; i >= 0; i--) {
        const b = burstRings[i];
        const age = (t - b.born) / 560;
        if (age >= 1) { burstRings.splice(i, 1); continue; }
        const ease = 1 - Math.pow(1 - age, 3);
        const r = 18 + ease * 210;
        const fade = 1 - age;
        ctx.beginPath();
        ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${primary}, ${fade * 0.72})`;
        ctx.lineWidth = 1.6;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(b.x, b.y, r * 0.62, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${second}, ${fade * 0.52})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      rafId = requestAnimationFrame(frame);
    }

    resize();
    window.addEventListener("resize", resize, { passive: true });
    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      rafId = 0;
      window.removeEventListener("resize", resize);
    };
  }

  let stopCanvas = null;

  function updateClock() {
    const node = el.querySelector("#si-clock");
    if (node) node.textContent = formatClockText();
  }

  function triggerEnter(originX = window.innerWidth * 0.5, originY = window.innerHeight * 0.5) {
    if (!isOpen || isExiting) return;
    isExiting = true;
    detachListeners();

    try {
      sessionStorage.setItem(SESSION_KEY, "1");
    } catch {
      /* 隐私模式下静默忽略 */
    }

    el.classList.add("is-exiting");
    burstRings.push({ x: originX, y: originY, born: performance.now() });

    if (reduceMotion.matches) {
      el.classList.add("is-opening");
      setTimeout(() => {
        finishClose();
      }, 230);
      return;
    }

    // 阶段 1：左轮六弹巢顺时针 60° 上膛 + 对角圣光脉冲
    el.classList.add("is-locking");

    // 阶段 2：毛玻璃圣堂双幕斜向开启 + 书桌卡片错峰入场
    setTimeout(() => {
      el.classList.add("is-opening");
      document.body.classList.add("is-sanctuary-arriving");
    }, 240);

    // 阶段 3：彻底收起幕布，零残留 GPU/RAF 开销
    setTimeout(() => {
      finishClose();
    }, 1040);
  }

  function finishClose() {
    isOpen = false;
    isExiting = false;
    clearInterval(clockTimer);
    clockTimer = 0;
    stopCanvas?.();
    stopCanvas = null;
    el.hidden = true;
    el.classList.remove("is-exiting", "is-locking", "is-opening");
    setTimeout(() => {
      document.body.classList.remove("is-sanctuary-arriving");
    }, 450);
    onEnterComplete?.();
  }

  function onPointerMove(event) {
    pointer = {
      x: event.clientX / Math.max(1, window.innerWidth),
      y: event.clientY / Math.max(1, window.innerHeight),
      active: true,
    };
    const stage = el.querySelector(".si-construct-stage");
    if (stage && !reduceMotion.matches) {
      const dx = ((pointer.x - 0.5) * 18).toFixed(1);
      const dy = ((pointer.y - 0.5) * 12).toFixed(1);
      stage.style.setProperty("--px", `${dx}px`);
      stage.style.setProperty("--py", `${dy}px`);
    }
  }

  function onPointerDown(event) {
    if (!isOpen || isExiting) return;
    if (event.target.closest("[data-si-ignore]")) return;
    event.preventDefault();
    triggerEnter(event.clientX, event.clientY);
  }

  function onKeyDown(event) {
    if (!isOpen || isExiting || event.isComposing) return;
    if (IGNORED_KEYS.has(event.key)) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    triggerEnter(window.innerWidth * 0.5, window.innerHeight * 0.5);
  }

  function attachListeners() {
    el.addEventListener("pointermove", onPointerMove, { passive: true });
    el.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown, true);
  }

  function detachListeners() {
    el.removeEventListener("pointermove", onPointerMove);
    el.removeEventListener("pointerdown", onPointerDown);
    window.removeEventListener("keydown", onKeyDown, true);
  }

  function open() {
    if (isOpen) return;
    isOpen = true;
    isExiting = false;
    renderMarkup();
    el.classList.remove("is-exiting", "is-locking", "is-opening");
    el.hidden = false;
    el.getBoundingClientRect();
    attachListeners();
    stopCanvas = startAmbientCanvas();
    clearInterval(clockTimer);
    clockTimer = setInterval(updateClock, 1000);
    el.focus?.({ preventScroll: true });
  }

  if (shouldAutoOpen()) {
    open();
  }

  return {
    replay() {
      open();
    },
    syncSiteName(name) {
      const titleEl = el.querySelector("#si-site-title");
      if (titleEl && name) titleEl.textContent = name;
    },
    isOpen: () => isOpen,
  };
}
