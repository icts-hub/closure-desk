import { escapeHtml } from "../blog/markup.js";

const SESSION_KEY = "mt-sanctuary:entered";
const IGNORED_KEYS = new Set([
  "Shift", "Control", "Alt", "Meta", "CapsLock", "NumLock", "ScrollLock",
  "F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10", "F11", "F12",
]);

/** 构成主义几何白鸽 SVG（折面三角羽翼 + 维特鲁威轨迹环 + 拉特兰光环 + 猩红楔切） */
function buildDoveSvg() {
  return `<svg class="si-motif is-dove" viewBox="0 0 440 360" fill="none" aria-hidden="true">
    <!-- 构图辅助圆规环与 28° 飞行轴线 -->
    <circle cx="216" cy="176" r="134" stroke="var(--ink)" stroke-opacity="0.16" stroke-width="1.2" stroke-dasharray="10 6"/>
    <circle cx="216" cy="176" r="96" stroke="var(--mt-primary)" stroke-opacity="0.28" stroke-width="1" stroke-dasharray="3 5"/>
    <line x1="26" y1="292" x2="412" y2="74" stroke="var(--mt-primary)" stroke-opacity="0.34" stroke-width="1.1" stroke-dasharray="6 6"/>
    <line x1="216" y1="24" x2="216" y2="330" stroke="var(--ink)" stroke-opacity="0.1" stroke-width="0.9"/>

    <!-- 后展折面主翼（深墨底面 + 克莱因蓝前缘 + 4 枚锐切飞羽） -->
    <polygon points="184,162 114,48 214,98 242,146" fill="var(--ink)" fill-opacity="0.11" stroke="var(--ink)" stroke-opacity="0.45" stroke-width="1.3"/>
    <polygon points="114,48 156,68 184,162 152,136" fill="var(--mt-primary)" fill-opacity="0.22" stroke="var(--mt-primary)" stroke-width="1.3"/>
    <polygon points="114,48 76,34 128,84" fill="var(--mt-primary)" fill-opacity="0.82"/>
    <polygon points="134,82 88,68 144,112" fill="var(--paper)" fill-opacity="0.92" stroke="var(--ink)" stroke-width="1.2"/>
    <polygon points="148,108 104,102 158,136" fill="var(--paper)" fill-opacity="0.86" stroke="var(--ink)" stroke-width="1.1"/>
    <polygon points="160,132 124,132 168,154" fill="var(--mt-crimson)" fill-opacity="0.86"/>

    <!-- 展开几何尾羽 -->
    <polygon points="154,210 56,246 112,250" fill="var(--paper)" fill-opacity="0.94" stroke="var(--ink)" stroke-width="1.4"/>
    <polygon points="164,218 76,274 140,256" fill="var(--mt-primary)" fill-opacity="0.26" stroke="var(--mt-primary)" stroke-width="1.2"/>
    <polygon points="170,224 108,284 156,256" fill="var(--ink)" fill-opacity="0.16" stroke="var(--ink)" stroke-width="1.1"/>

    <!-- 鸽身核心菱形构成主体 -->
    <polygon points="150,208 232,150 304,126 266,184 190,220" fill="var(--paper)" fill-opacity="0.96" stroke="var(--ink)" stroke-width="1.8"/>
    <polygon points="190,220 266,184 246,162 174,198" fill="var(--ink)" fill-opacity="0.09"/>
    <!-- 利西茨基猩红楔切胸翼 -->
    <polygon points="222,196 290,156 262,188" fill="var(--mt-crimson)" fill-opacity="0.9"/>

    <!-- 鸽首、锐喙与悬空拉特兰几何光环 -->
    <polygon points="282,134 316,118 308,144 276,154" fill="var(--paper)" fill-opacity="0.98" stroke="var(--ink)" stroke-width="1.6"/>
    <polygon points="314,120 348,112 312,134" fill="var(--mt-crimson)"/>
    <rect x="299" y="125" width="4.5" height="4.5" transform="rotate(45 301.25 127.25)" fill="var(--ink)"/>
    <ellipse cx="304" cy="96" rx="28" ry="8" transform="rotate(-14 304 96)" stroke="var(--mt-primary)" stroke-width="2.2"/>
    <ellipse cx="304" cy="96" rx="20" ry="5" transform="rotate(-14 304 96)" stroke="var(--mt-crimson)" stroke-opacity="0.72" stroke-width="1" stroke-dasharray="4 4"/>

    <!-- 前景折面俯冲长翼 -->
    <polygon points="204,174 148,108 258,128 236,166" fill="var(--paper)" fill-opacity="0.96" stroke="var(--ink)" stroke-width="1.6"/>
    <line x1="148" y1="108" x2="236" y2="166" stroke="var(--mt-primary)" stroke-width="1.4"/>
    <polygon points="148,108 176,112 204,174" fill="var(--mt-primary)" fill-opacity="0.16"/>

    <!-- 滑流剥离的 3 枚几何白羽片 -->
    <polygon points="94,174 122,162 108,184" fill="var(--paper)" stroke="var(--mt-primary)" stroke-width="1.1"/>
    <polygon points="58,202 82,194 70,212" fill="var(--mt-primary)" fill-opacity="0.75"/>
    <polygon points="134,296 158,284 146,304" fill="var(--mt-crimson)" fill-opacity="0.82"/>

    <!-- 建筑测绘标注（与折面翼尖错开，零文字重叠） -->
    <g font-family="var(--font-mono)" font-size="9" font-weight="700" letter-spacing="1.8">
      <text x="20" y="20" fill="var(--mt-primary)">DOVE // V-01</text>
      <text x="20" y="34" fill="var(--muted)" opacity="0.82">FACETED WING · 28.4°</text>
      <text x="326" y="78" fill="var(--mt-crimson)">HALO LOCK</text>
    </g>
    <path d="M12 8 H36 M12 8 V28 M410 332 H386 M410 332 V312" stroke="var(--ink)" stroke-opacity="0.45" stroke-width="1.5"/>
  </svg>`;
}

/** 构成主义六弹巢左轮弹轮机械剖面 SVG（持续慢速公转 + 12 点猩红实弹锁靶） */
function buildCylinderSvg() {
  const cx = 160;
  const cy = 160;
  const chambers = [];
  for (let i = 0; i < 6; i++) {
    const rad = ((i * 60 - 90) * Math.PI) / 180;
    const x = (cx + Math.cos(rad) * 58).toFixed(1);
    const y = (cy + Math.sin(rad) * 58).toFixed(1);
    const fluteRad = ((i * 60 - 60) * Math.PI) / 180;
    const fx = (cx + Math.cos(fluteRad) * 108).toFixed(1);
    const fy = (cy + Math.sin(fluteRad) * 108).toFixed(1);
    const isLoaded = i === 0;
    chambers.push(`
      <circle cx="${fx}" cy="${fy}" r="14" fill="var(--desk-bg)" stroke="var(--ink)" stroke-opacity="0.34" stroke-width="1.2"/>
      <circle cx="${x}" cy="${y}" r="22" fill="${isLoaded ? "var(--mt-crimson)" : "var(--ink)"}" fill-opacity="${isLoaded ? "0.18" : "0.1"}" stroke="${isLoaded ? "var(--mt-crimson)" : "var(--ink)"}" stroke-width="${isLoaded ? "2.2" : "1.5"}"/>
      <circle cx="${x}" cy="${y}" r="13.5" fill="none" stroke="${isLoaded ? "var(--mt-crimson)" : "var(--mt-primary)"}" stroke-opacity="${isLoaded ? "0.9" : "0.52"}" stroke-width="1.2" ${isLoaded ? "" : 'stroke-dasharray="3 3"'}/>
      ${isLoaded ? `<circle cx="${x}" cy="${y}" r="5.5" fill="var(--mt-crimson)"/>` : `<circle cx="${x}" cy="${y}" r="3" fill="var(--mt-primary)" fill-opacity="0.72"/>`}
    `);
  }

  return `<svg class="si-motif is-cylinder" viewBox="0 0 320 320" fill="none" aria-hidden="true">
    <!-- 外围狙击刻度弧 + 猩红锁靶楔 -->
    <path d="M 160 22 A 138 138 0 0 1 298 160" stroke="var(--mt-primary)" stroke-width="4"/>
    <path d="M 160 298 A 138 138 0 0 1 22 160" stroke="var(--ink)" stroke-opacity="0.45" stroke-width="2.5"/>
    <polygon points="160,8 170,28 150,28" fill="var(--mt-crimson)"/>
    <line x1="160" y1="28" x2="160" y2="306" stroke="var(--ink)" stroke-opacity="0.16" stroke-width="1" stroke-dasharray="5 5"/>
    <line x1="14" y1="160" x2="306" y2="160" stroke="var(--ink)" stroke-opacity="0.16" stroke-width="1" stroke-dasharray="5 5"/>

    <!-- 自转六弹巢主体 -->
    <g class="si-cyl-spin">
      <circle cx="160" cy="160" r="106" fill="var(--paper)" fill-opacity="0.52" stroke="var(--ink)" stroke-width="2.2"/>
      <circle cx="160" cy="160" r="96" stroke="var(--mt-primary)" stroke-opacity="0.42" stroke-width="1" stroke-dasharray="8 6"/>
      ${chambers.join("")}
      <!-- 中心退壳棘轮六芒星 -->
      <polygon points="160,138 167,149 179,149 172,160 179,171 167,171 160,182 153,171 141,171 148,160 141,149 153,149" fill="var(--ink)" fill-opacity="0.22" stroke="var(--ink)" stroke-width="1.4"/>
      <circle cx="160" cy="160" r="8" fill="var(--paper)" stroke="var(--mt-primary)" stroke-width="2"/>
    </g>

    <g font-family="var(--font-mono)" font-size="8.5" font-weight="700" letter-spacing="1.6">
      <text x="182" y="24" fill="var(--mt-crimson)">CHAMBER // 01</text>
      <text x="18" y="308" fill="var(--mt-primary)">6-CH REVOLVER · 60°</text>
    </g>
  </svg>`;
}

/** 拉特兰重型左轮铳侧视机械构成蓝图 SVG（朝左瞄准主轴，零商业Logo感） */
function buildFirearmSvg() {
  return `<svg class="si-motif is-gun" viewBox="0 0 560 280" fill="none" aria-hidden="true">
    <!-- 射击轴线与 CAD 尺寸引线 -->
    <line x1="12" y1="82" x2="546" y2="82" stroke="var(--mt-primary)" stroke-opacity="0.38" stroke-width="1.1" stroke-dasharray="8 5"/>
    <line x1="56" y1="24" x2="56" y2="146" stroke="var(--ink)" stroke-opacity="0.24" stroke-width="0.9" stroke-dasharray="3 3"/>
    <line x1="398" y1="24" x2="398" y2="146" stroke="var(--ink)" stroke-opacity="0.24" stroke-width="0.9" stroke-dasharray="3 3"/>
    <line x1="56" y1="30" x2="398" y2="30" stroke="var(--ink)" stroke-opacity="0.32" stroke-width="1"/>
    <polygon points="10,82 40,73 40,91" fill="var(--mt-crimson)"/>

    <!-- 构成主义克莱因蓝底块衬影 -->
    <polygon points="246,66 394,66 378,150 246,150" fill="var(--mt-primary)" fill-opacity="0.14"/>

    <!-- 八角重型枪管 + 顶部克莱因蓝散热瞄准肋条 + 枪口制退槽 -->
    <rect x="64" y="54" width="194" height="8" fill="var(--mt-primary)"/>
    <rect x="92" y="56" width="22" height="4" fill="var(--paper)"/>
    <rect x="130" y="56" width="22" height="4" fill="var(--paper)"/>
    <rect x="168" y="56" width="22" height="4" fill="var(--paper)"/>
    <rect x="206" y="56" width="22" height="4" fill="var(--paper)"/>
    <!-- 猩红准星片 -->
    <polygon points="62,54 76,44 82,54" fill="var(--mt-crimson)"/>

    <!-- 枪管主体与下护木 -->
    <polygon points="56,62 258,62 258,104 68,104 56,92" fill="var(--paper)" fill-opacity="0.92" stroke="var(--ink)" stroke-width="2"/>
    <line x1="56" y1="82" x2="258" y2="82" stroke="var(--ink)" stroke-opacity="0.4" stroke-width="1.2"/>
    <rect x="70" y="68" width="5" height="18" fill="var(--ink)"/>
    <rect x="82" y="68" width="5" height="18" fill="var(--ink)"/>
    <polygon points="94,104 258,104 258,120 110,120" fill="var(--ink)" fill-opacity="0.82"/>
    <line x1="126" y1="112" x2="246" y2="112" stroke="var(--paper)" stroke-opacity="0.72" stroke-width="1.6"/>

    <!-- 机匣框体 + 侧视铣槽左轮弹巢 -->
    <polygon points="258,60 398,60 404,90 384,148 258,148" fill="var(--paper)" fill-opacity="0.94" stroke="var(--ink)" stroke-width="2.1"/>
    <rect x="268" y="70" width="84" height="66" fill="var(--ink)" fill-opacity="0.12" stroke="var(--ink)" stroke-width="1.8"/>
    <rect x="276" y="78" width="68" height="11" rx="4" fill="var(--mt-primary)" fill-opacity="0.28" stroke="var(--mt-primary)" stroke-width="1.2"/>
    <rect x="276" y="97" width="68" height="12" rx="4" fill="var(--ink)" fill-opacity="0.18" stroke="var(--ink)" stroke-width="1.2"/>
    <rect x="276" y="117" width="68" height="11" rx="4" fill="var(--mt-primary)" fill-opacity="0.28" stroke="var(--mt-primary)" stroke-width="1.2"/>
    <line x1="352" y1="70" x2="352" y2="136" stroke="var(--mt-crimson)" stroke-width="2.4"/>

    <!-- 击锤（猩红构成尖角）与后照门 -->
    <polygon points="374,60 392,52 398,60" fill="var(--ink)"/>
    <polygon points="396,62 426,48 432,58 412,78 398,82" fill="var(--mt-crimson)" stroke="var(--ink)" stroke-width="1.5"/>

    <!-- 切角扳机护圈与几何扳机 -->
    <polygon points="292,148 380,148 370,192 308,192" fill="none" stroke="var(--ink)" stroke-width="2"/>
    <polygon points="348,150 360,150 352,178 338,184 344,168" fill="var(--mt-crimson)"/>

    <!-- 拉特兰折面握把（纯黑护片 + 克莱因蓝饰条 + 圣堂菱形镂空） -->
    <polygon points="384,116 426,110 492,232 438,248 374,158" fill="var(--ink)" fill-opacity="0.9" stroke="var(--ink)" stroke-width="2"/>
    <polygon points="396,132 422,128 472,222 444,230" fill="var(--paper)" fill-opacity="0.16" stroke="var(--mt-primary)" stroke-width="1.4"/>
    <polygon points="434,174 446,184 436,196 424,186" fill="var(--mt-primary)"/>
    <polygon points="444,238 486,226 492,236 446,250" fill="var(--mt-crimson)"/>

    <!-- 技术制图标注 -->
    <g font-family="var(--font-mono)" font-size="9" font-weight="700" letter-spacing="1.6">
      <text x="168" y="24" fill="var(--ink)" opacity="0.72">L: 288MM // LATERANO ARM-01</text>
      <text x="64" y="142" fill="var(--mt-primary)">CAL .45 · SANKTA REVOLVER</text>
      <text x="16" y="70" fill="var(--mt-crimson)">AXIS 00°</text>
    </g>
  </svg>`;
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

  function themeLabel() {
    return document.documentElement.dataset.mode === "dark" ? "EX 黑曜解剖 · 切圣白几何" : "圣白几何构成 · 切 EX 解剖";
  }

  function renderMarkup() {
    const isDark = document.documentElement.dataset.mode === "dark";
    el.innerHTML = `
      <div class="si-door is-left" aria-hidden="true"></div>
      <div class="si-door is-right" aria-hidden="true"></div>
      <!-- 纯构成主义几何原型舞台：白鸽（左）× 六弹巢左轮（右上）× 拉特兰铳蓝图（右下） -->
      <div class="si-construct-stage" aria-hidden="true">
        ${buildDoveSvg()}
        ${buildCylinderSvg()}
        ${buildFirearmSvg()}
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
      <span class="si-comp-ribbon is-left" aria-hidden="true">DOVE · REVOLVER · SANCTUM</span>
      <span class="si-comp-ribbon is-right" aria-hidden="true">CONSTRUCTIVISM · CAL.45 · N.1</span>
      <canvas class="si-canvas" id="si-canvas" aria-hidden="true"></canvas>

      <div class="si-hud">
        <div class="si-hud-row">
          <span class="si-hud-tag"><i class="si-hud-dot"></i>${isDark ? "EX // CONSTRUCT BLUEPRINT" : "OPERATION · GEOMETRY // N.1"}</span>
          <div class="si-hud-right-group">
            ${onToggleTheme ? `<button class="si-theme-switch" type="button" id="si-theme-switch" data-si-ignore>${escapeHtml(themeLabel())}</button>` : ""}
            <span id="si-clock">${escapeHtml(formatClockText())}</span>
          </div>
        </div>
        <div class="si-hud-row">
          <span id="si-hud-bl">${isDark ? "6-CH CYLINDER · SANKTA ARM-01" : "DOVE × REVOLVER · PERSONAL DESK"}</span>
          <span class="si-hud-ascii">01001001 01000011 01010100 01010011\n&lt;&lt;&lt;&lt;&lt;&lt; CONSTRUCT // CAL.45</span>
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
            <span>ARCHIVE // 01</span>
            <em>ICTS · DESK</em>
          </div>
          <span class="si-eyebrow">${isDark ? "EX CODEX // 6-CH LOCK" : "GEOMETRY &amp; BALLISTICS // N.1"}</span>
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
    const eyebrow = el.querySelector(".si-eyebrow");
    if (eyebrow) eyebrow.textContent = isDark ? "EX CODEX // 6-CH LOCK" : "GEOMETRY & BALLISTICS // N.1";
    const hudTag = el.querySelector(".si-hud-tag");
    if (hudTag) hudTag.innerHTML = `<i class="si-hud-dot"></i>${isDark ? "EX // CONSTRUCT BLUEPRINT" : "OPERATION · GEOMETRY // N.1"}`;
    const hudBl = el.querySelector("#si-hud-bl");
    if (hudBl) hudBl.textContent = isDark ? "6-CH CYLINDER · SANKTA ARM-01" : "DOVE × REVOLVER · PERSONAL DESK";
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

    // 漂浮折面白鸽剪影、圣洁羽片、六弹巢微靶与克莱因蓝菱形微尘
    const particles = Array.from({ length: 36 }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      vx: 0.0001 + Math.random() * 0.00018,
      vy: -(0.00011 + Math.random() * 0.0002),
      size: 7 + (i % 5) * 3.2,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.008,
      phase: Math.random() * Math.PI * 2,
      kind: i % 5 === 0 ? "dove" : i % 4 === 0 ? "cylinder" : i % 2 === 0 ? "feather" : "diamond",
    }));

    function drawFeather(size, alpha, dark) {
      ctx.beginPath();
      ctx.moveTo(-size, 0);
      ctx.lineTo(-size * 0.15, -size * 0.36);
      ctx.lineTo(size, -size * 0.06);
      ctx.lineTo(size * 0.1, size * 0.28);
      ctx.closePath();
      ctx.fillStyle = dark
        ? `rgba(226, 238, 255, ${alpha * 0.34})`
        : `rgba(255, 255, 255, ${alpha * 0.92})`;
      ctx.fill();
      ctx.strokeStyle = dark
        ? `rgba(27, 92, 255, ${alpha * 0.68})`
        : `rgba(0, 56, 255, ${alpha * 0.48})`;
      ctx.lineWidth = 0.95;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-size * 0.88, 0);
      ctx.lineTo(size * 0.85, -size * 0.05);
      ctx.strokeStyle = dark
        ? `rgba(240, 20, 90, ${alpha * 0.55})`
        : `rgba(12, 14, 19, ${alpha * 0.36})`;
      ctx.lineWidth = 0.65;
      ctx.stroke();
    }

    function drawMiniDove(size, alpha, dark) {
      const s = size * 0.72;
      ctx.beginPath();
      ctx.moveTo(-s, s * 0.25);
      ctx.lineTo(-s * 0.12, -s * 0.82);
      ctx.lineTo(s * 0.28, -s * 0.08);
      ctx.lineTo(s, -s * 0.24);
      ctx.lineTo(s * 0.22, s * 0.32);
      ctx.closePath();
      ctx.fillStyle = dark
        ? `rgba(255, 255, 255, ${alpha * 0.38})`
        : `rgba(255, 255, 255, ${alpha * 0.94})`;
      ctx.fill();
      ctx.strokeStyle = dark
        ? `rgba(27, 92, 255, ${alpha * 0.78})`
        : `rgba(12, 14, 19, ${alpha * 0.58})`;
      ctx.lineWidth = 1.05;
      ctx.stroke();
      // 猩红翼尖微点
      ctx.fillStyle = dark
        ? `rgba(240, 20, 90, ${alpha * 0.85})`
        : `rgba(224, 18, 63, ${alpha * 0.82})`;
      ctx.fillRect(s * 0.55, -s * 0.24, 3, 3);
    }

    function drawMiniCylinder(size, alpha, dark) {
      const r = size * 0.62;
      ctx.strokeStyle = dark
        ? `rgba(27, 92, 255, ${alpha * 0.68})`
        : `rgba(12, 14, 19, ${alpha * 0.42})`;
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
      for (let k = 0; k < 6; k++) {
        const ang = (k * Math.PI) / 3;
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * r * 0.54, Math.sin(ang) * r * 0.54, r * 0.18, 0, Math.PI * 2);
        ctx.fillStyle = k === 0
          ? (dark ? `rgba(240, 20, 90, ${alpha * 0.85})` : `rgba(224, 18, 63, ${alpha * 0.82})`)
          : (dark ? `rgba(255, 255, 255, ${alpha * 0.42})` : `rgba(0, 56, 255, ${alpha * 0.52})`);
        ctx.fill();
      }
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
        if (p.kind === "dove") {
          ctx.rotate(-0.34 + Math.sin(t * 0.002 + p.phase) * 0.14);
          drawMiniDove(p.size, alpha, dark);
        } else if (p.kind === "cylinder") {
          ctx.rotate(p.rot * 0.7);
          drawMiniCylinder(p.size, alpha, dark);
        } else if (p.kind === "feather") {
          ctx.rotate(p.rot);
          drawFeather(p.size * 0.85, alpha, dark);
        } else {
          ctx.rotate(p.rot);
          const s = p.size * 0.52;
          ctx.beginPath();
          ctx.moveTo(0, -s); ctx.lineTo(s * 0.55, 0); ctx.lineTo(0, s); ctx.lineTo(-s * 0.55, 0);
          ctx.closePath();
          ctx.fillStyle = `rgba(${primary}, ${alpha * 0.48})`;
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
