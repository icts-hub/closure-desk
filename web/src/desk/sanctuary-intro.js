import { escapeHtml } from "../blog/markup.js";
import adamHandsUrl from "../assets/masses-travels/mt-adam-hands.webp";
import exAnatomyUrl from "../assets/masses-travels/mt-ex-anatomy.webp";
import vitruvianUrl from "../assets/masses-travels/mt-vitruvian-emblem.webp";
import marbleUrl from "../assets/masses-travels/mt-exusiai-marble.webp";

const SESSION_KEY = "mt-sanctuary:entered";
const IGNORED_KEYS = new Set([
  "Shift", "Control", "Alt", "Meta", "CapsLock", "NumLock", "ScrollLock",
  "F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10", "F11", "F12",
]);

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

  // 12 枚克莱因蓝菱形星链光环（致敬 BV1Lvn46dEo5 天使之翼星环） + 罗马数字钟盘刻度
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

  // 阿基米德螺线采样路径（从中心向外平稳旋出 1.6 圈）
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
    <!-- 外圈构成主义粗黑断环 + 36 刻度建筑罗盘（慢速自转） -->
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

    <!-- 维特鲁威内接方 + 45° 菱形 + 对角切割线 + 阿基米德螺线（依次绘制） -->
    <g fill="none">
      <circle cx="${cx}" cy="${cy}" r="188" stroke="var(--ink)" stroke-opacity="0.34" stroke-width="1.2" class="si-draw" pathLength="1" style="--d:120ms"/>
      <rect x="127" y="127" width="266" height="266" stroke="var(--ink)" stroke-opacity="0.34" stroke-width="1.1" class="si-draw" pathLength="1" style="--d:220ms"/>
      <rect x="127" y="127" width="266" height="266" transform="rotate(45 260 260)" stroke="var(--mt-primary)" stroke-opacity="0.52" stroke-width="1.15" class="si-draw" pathLength="1" style="--d:310ms"/>
      <path d="${spiralPts.join(" ")}" stroke="var(--mt-primary)" stroke-opacity="0.52" stroke-width="1.2" class="si-draw" pathLength="1" style="--d:380ms"/>
      <line x1="20" y1="260" x2="500" y2="260" stroke="var(--ink)" stroke-opacity="0.22" stroke-width="0.9" class="si-draw" pathLength="1" style="--d:260ms"/>
      <line x1="260" y1="20" x2="260" y2="500" stroke="var(--ink)" stroke-opacity="0.22" stroke-width="0.9" class="si-draw" pathLength="1" style="--d:260ms"/>
      <line x1="48" y1="472" x2="472" y2="48" stroke="var(--mt-primary)" stroke-opacity="0.32" stroke-width="1.1" class="si-draw" pathLength="1" style="--d:300ms"/>
    </g>

    <!-- 众生行记标志性 1/4 狙击镜强切割弧（浅色克莱因蓝+黑 / 暗色电光蓝+品红） -->
    <g class="si-scope-arc" fill="none">
      <path d="M 260 44 A 216 216 0 0 1 476 260" stroke="var(--mt-primary)" stroke-width="4.2" stroke-linecap="butt"/>
      <path d="M 260 476 A 216 216 0 0 1 44 260" stroke="var(--ink)" stroke-width="2.6" stroke-opacity="0.65" stroke-linecap="butt"/>
      <rect x="408" y="102" width="9" height="9" fill="var(--mt-primary)"/>
      <circle cx="107.3" cy="412.7" r="4.5" fill="var(--mt-crimson)"/>
    </g>

    <!-- 六弹巢轨道（触发进入时顺时针咔哒旋转 60° 上膛） -->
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
 * 挂载「众生行记」圣堂毛玻璃入场仪式幕布（TOUCH ANY BUTTON）：
 * - 自动化测试（navigator.webdriver）或带 ?skipIntro=1 时自动跳过，零干扰既有 E2E 与直达子路由；
 * - 任意按键（非纯修饰键）或点击/触碰屏幕任意处触发三阶段 60fps 仪式入场：
 *   1) 六弹巢 60° 上膛 + 对角圣光脉冲；
 *   2) 双扇毛玻璃圣堂大幕斜向开启；
 *   3) 底层书桌卡片错峰轻弹入场并彻底停止画布循环（后台零开销）。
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

  function themeLabel() {
    return document.documentElement.dataset.mode === "dark" ? "EX 黑曜解剖 · 切圣白几何" : "圣白几何构成 · 切 EX 解剖";
  }

  function renderMarkup() {
    const isDark = document.documentElement.dataset.mode === "dark";
    el.innerHTML = `
      <div class="si-door is-left" aria-hidden="true"></div>
      <div class="si-door is-right" aria-hidden="true"></div>
      <!-- 官方实装素材底幕：浅色=创造亚当手骨+新约能天使大理石雕塑 | 暗色=EX过曝维特鲁威解剖原图 -->
      <div class="si-official-stage" aria-hidden="true">
        <img class="si-art is-adam" src="${adamHandsUrl}" alt="">
        <img class="si-art is-marble" src="${marbleUrl}" alt="">
        <img class="si-art is-ex" src="${exAnatomyUrl}" alt="">
        <img class="si-art is-emblem" src="${vitruvianUrl}" alt="">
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
      <span class="si-comp-letter is-tl" aria-hidden="true">E</span>
      <span class="si-comp-letter is-br" aria-hidden="true">A</span>
      <span class="si-comp-ribbon is-left" aria-hidden="true">GEOMETRY · THEOLOGY · N.1</span>
      <span class="si-comp-ribbon is-right" aria-hidden="true">THE MASSES' TRAVELS · MT-S-1</span>
      <canvas class="si-canvas" id="si-canvas" aria-hidden="true"></canvas>

      <div class="si-hud">
        <div class="si-hud-row">
          <span class="si-hud-tag"><i class="si-hud-dot"></i>${isDark ? "MT-S-1 // EX ANATOMY GATE" : "OPERATION · ACT.42 // N.1"}</span>
          <div class="si-hud-right-group">
            ${onToggleTheme ? `<button class="si-theme-switch" type="button" id="si-theme-switch" data-si-ignore>${escapeHtml(themeLabel())}</button>` : ""}
            <span id="si-clock">${escapeHtml(formatClockText())}</span>
          </div>
        </div>
        <div class="si-hud-row">
          <span id="si-hud-bl">${isDark ? "EX CODEX TERMINAL · PERSONAL BLOG" : "GEOMETRY × THEOLOGY · PERSONAL BLOG"}</span>
          <span class="si-hud-ascii">01001100 01000001 01010111\n&lt;&lt;&lt;&lt;&lt;&lt; THE MASSES' TRAVELS</span>
        </div>
      </div>

      <div class="si-center">
        ${buildGeometrySvg()}
        <div class="si-glass-emblem">
          <i class="si-anchor is-tl" aria-hidden="true"></i>
          <i class="si-anchor is-tr" aria-hidden="true"></i>
          <i class="si-anchor is-bl" aria-hidden="true"></i>
          <i class="si-anchor is-br" aria-hidden="true"></i>
          <div class="si-op-bar" aria-hidden="true">
            <span>OPERATION</span>
            <em>MT-01 · BLOG</em>
          </div>
          <span class="si-eyebrow">${isDark ? "MT-S-1 // EX CODEX" : "THE MASSES' TRAVELS // N.1"}</span>
          <h1 class="si-title" id="si-site-title">${escapeHtml(currentSiteName())}</h1>
          <p class="si-subtitle">Geometry &amp; Theology · Personal Blog</p>
          <span class="si-divider" aria-hidden="true">◆</span>
          <div class="si-blog-pillars" aria-label="博客导航空间">
            <span>书桌</span><i></i><span>文章</span><i></i><span>项目</span><i></i><span>友链</span>
          </div>
          <button class="si-prompt" type="button" id="si-enter-btn">
            <span class="si-prompt-reticle" aria-hidden="true"></span>
            <span>TOUCH ANY BUTTON</span>
          </button>
          <p class="si-prompt-sub">按任意键或点击屏幕任意处进入博客</p>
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
    const eyebrow = el.querySelector(".si-eyebrow");
    if (eyebrow) eyebrow.textContent = isDark ? "MT-S-1 // EX CODEX" : "THE MASSES' TRAVELS // N.1";
    const hudTag = el.querySelector(".si-hud-tag");
    if (hudTag) hudTag.innerHTML = `<i class="si-hud-dot"></i>${isDark ? "MT-S-1 // EX ANATOMY GATE" : "OPERATION · ACT.42 // N.1"}`;
    const hudBl = el.querySelector("#si-hud-bl");
    if (hudBl) hudBl.textContent = isDark ? "EX CODEX TERMINAL · PERSONAL BLOG" : "GEOMETRY × THEOLOGY · PERSONAL BLOG";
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

    // 漂浮圣洁白鸽羽片 + 几何十字微尘
    const particles = Array.from({ length: 34 }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      vx: 0.00009 + Math.random() * 0.00016,
      vy: -(0.00012 + Math.random() * 0.00022),
      size: 6 + (i % 5) * 3.4,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.009,
      phase: Math.random() * Math.PI * 2,
      kind: i % 3 === 0 ? "feather" : i % 3 === 1 ? "cross" : "ring",
    }));

    function drawFeather(size, alpha, dark) {
      ctx.beginPath();
      ctx.moveTo(-size, 0);
      ctx.quadraticCurveTo(-size * 0.1, -size * 0.44, size, -size * 0.08);
      ctx.quadraticCurveTo(size * 0.05, size * 0.34, -size, 0);
      ctx.closePath();
      ctx.fillStyle = dark
        ? `rgba(218, 232, 255, ${alpha * 0.36})`
        : `rgba(255, 255, 255, ${alpha * 0.85})`;
      ctx.fill();
      ctx.strokeStyle = dark
        ? `rgba(75, 126, 255, ${alpha * 0.55})`
        : `rgba(27, 77, 255, ${alpha * 0.34})`;
      ctx.lineWidth = 0.85;
      ctx.stroke();
      // 羽轴细线
      ctx.beginPath();
      ctx.moveTo(-size * 0.92, 0);
      ctx.lineTo(size * 0.85, -size * 0.06);
      ctx.strokeStyle = dark
        ? `rgba(255, 255, 255, ${alpha * 0.3})`
        : `rgba(140, 129, 104, ${alpha * 0.42})`;
      ctx.lineWidth = 0.6;
      ctx.stroke();
    }

    function frame(t) {
      if (!isOpen) {
        rafId = 0;
        return;
      }
      ctx.clearRect(0, 0, width, height);
      const dark = document.documentElement.dataset.mode === "dark";
      const primary = dark ? "27, 92, 255" : "0, 56, 255";
      const second = dark ? "240, 20, 90" : "14, 17, 22";

      // 斜向圣洁冷白光束（浅色） / 电光蓝暗束（暗色）
      const sway = Math.sin(t * 0.00032) * 40;
      const beam = ctx.createLinearGradient(width * 0.16 + sway, 0, width * 0.68 + sway, height);
      beam.addColorStop(0, dark ? "rgba(27, 92, 255, 0.16)" : "rgba(255, 255, 255, 0.72)");
      beam.addColorStop(0.5, dark ? "rgba(255, 255, 255, 0.05)" : "rgba(0, 56, 255, 0.04)");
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
        const alpha = 0.45 + 0.45 * Math.sin(t * 0.0014 + p.phase);

        ctx.save();
        ctx.translate(x, y);
        if (!dark) {
          ctx.rotate(p.rot);
          if (p.kind === "feather") {
            // 视频 1 标志性纯净克莱因蓝菱形星屑与白鸽细羽交替
            const s = p.size * 0.58;
            ctx.beginPath();
            ctx.moveTo(0, -s); ctx.lineTo(s * 0.55, 0); ctx.lineTo(0, s); ctx.lineTo(-s * 0.55, 0);
            ctx.closePath();
            ctx.fillStyle = `rgba(0, 56, 255, ${alpha * 0.46})`;
            ctx.fill();
          } else if (p.kind === "cross") {
            const s = p.size * 0.44;
            ctx.strokeStyle = `rgba(14, 17, 22, ${alpha * 0.42})`;
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.moveTo(-s, 0); ctx.lineTo(s, 0);
            ctx.moveTo(0, -s); ctx.lineTo(0, s);
            ctx.stroke();
          } else {
            const s = p.size * 0.4;
            ctx.strokeStyle = `rgba(0, 56, 255, ${alpha * 0.44})`;
            ctx.lineWidth = 0.9;
            ctx.strokeRect(-s, -s, s * 2, s * 2);
          }
        } else {
          if (p.kind === "feather") {
            const s = Math.round(p.size * 0.95);
            ctx.fillStyle = `rgba(27, 92, 255, ${alpha * 0.40})`;
            ctx.fillRect(-s / 2, -s / 2, s, s);
            ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.34})`;
            ctx.lineWidth = 0.8;
            ctx.strokeRect(s * 0.3, -s * 0.7, s * 0.55, s * 0.55);
          } else if (p.kind === "cross") {
            const s = p.size * 0.44;
            ctx.strokeStyle = `rgba(240, 20, 90, ${alpha * 0.65})`;
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.moveTo(-s, 0); ctx.lineTo(s, 0);
            ctx.moveTo(0, -s); ctx.lineTo(0, s);
            ctx.stroke();
          } else {
            ctx.beginPath();
            ctx.arc(0, 0, p.size * 0.34, 0, Math.PI * 0.6);
            ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.52})`;
            ctx.lineWidth = 1.2;
            ctx.stroke();
          }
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
    // 强制重排以重启 SVG 描边入场关键帧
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
