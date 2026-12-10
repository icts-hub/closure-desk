import closureIdle from "../assets/closure/closure-idle.webp";
import closureHover from "../assets/closure/closure-hover.webp";
import closureWave from "../assets/closure/closure-wave.webp";
import closureRun from "../assets/closure/closure-run-right.webp";
import exusiaiIdle from "../assets/exusiai/exusiai-idle.webp";
import exusiaiHover from "../assets/exusiai/exusiai-hover.webp";
import exusiaiWave from "../assets/exusiai/exusiai-wave.webp";
import exusiaiRunPose from "../assets/exusiai/exusiai-run-pose.webp";
import elf01Url from "../assets/death-stranding/elf-01.webp";
import elf02Url from "../assets/death-stranding/elf-02.webp";
import elf03Url from "../assets/death-stranding/elf-03.webp";
import elf04Url from "../assets/death-stranding/elf-04.webp";
import elf05Url from "../assets/death-stranding/elf-05.webp";
import elf06Url from "../assets/death-stranding/elf-06.webp";
import elf07Url from "../assets/death-stranding/elf-07.webp";
import elf08Url from "../assets/death-stranding/elf-08.webp";

// 超清原生透明花束精灵 8 张序列图集（每张 6×4=24 帧、320×320 精确居中，顺序按素材从新到旧 01→08）
const ELF_COLS = 6;
const ELF_ROWS = 4;
const ELF_FRAMES_PER_SHEET = ELF_COLS * ELF_ROWS;
const ELF_ALL_URLS = [
  elf01Url, elf02Url, elf03Url, elf04Url,
  elf05Url, elf06Url, elf07Url, elf08Url,
];

// 三态编排：待机(01→05→06→07→08 呼吸眨眼 120 帧)、悬停(04 怀花笑颜往复 46 帧)、点击(02→03 蓄力举花欢跃 48 帧)
const ELF_SEQUENCES = {
  idle: { sheets: [elf01Url, elf05Url, elf06Url, elf07Url, elf08Url], fps: 20, mode: "loop" },
  hover: { sheets: [elf04Url], fps: 22, mode: "pingpong" },
  active: { sheets: [elf02Url, elf03Url], fps: 24, mode: "once" },
};

// 三主题动态向导槽位：全站保留原版 Q 版精灵小人形象，众生行记切换新约能天使，原版保持可露希尔
const THEME_SPRITES = {
  "death-stranding": {
    idle: closureIdle,
    hover: closureHover,
    wave: closureWave,
    run: closureRun,
    alt: "可露希尔",
    nextZh: "众生行记",
    nextEn: "ACT.42",
    nextTitle: "切换为众生行记圣堂观测主题",
  },
  "masses-travels": {
    idle: exusiaiIdle,
    hover: exusiaiHover,
    wave: exusiaiWave,
    run: exusiaiRunPose,
    alt: "新约能天使",
    nextZh: "原版书桌",
    nextEn: "CLOSURE",
    nextTitle: "切换为原版可露希尔书桌主题",
  },
  closure: {
    idle: closureIdle,
    hover: closureHover,
    wave: closureWave,
    run: closureRun,
    alt: "可露希尔",
    nextZh: "极简搁浅",
    nextEn: "STRAND",
    nextTitle: "切换为原创极简搁浅美学主题",
  },
};

const CLICK_ACTIONS = [
  { pose: "wave", duration: 1980, hop: false },
  { pose: "hover", duration: 1800, hop: true },
  { pose: "run", duration: 1500, hop: false },
];

/**
 * 右下角向导小人与阿基米德螺线交互盘：
 * - 鼠标悬停安静浮出「友链 / 书桌 / 文章 / 项目」4 枚空间导航胶囊 + 第 5 枚「双版主题互切」按钮；
 * - 保持 .closure-pill 精确 4 枚（兼容 E2E 契约），主题按钮独立采用 .closure-theme-btn；
 * - 点击小人触发欢快跳跃并固定/切换菜单。
 */
export function mountClosureGuide(root, { onNavigateSpace, onToggleTheme, onOdradekScan, initialTheme = "death-stranding" }) {
  root.innerHTML = `<nav class="closure-menu" aria-label="页面切换与主题控制">
      <button class="closure-pill" type="button" data-cg="friends" style="--i:0">
        <span class="cg-dot"></span>
        <span class="cg-zh">友链</span>
        <span class="cg-en">PASS</span>
      </button>
      <button class="closure-pill" type="button" data-cg="desk" style="--i:1">
        <span class="cg-dot"></span>
        <span class="cg-zh">书桌</span>
        <span class="cg-en">DESK</span>
      </button>
      <button class="closure-pill" type="button" data-cg="articles" style="--i:2">
        <span class="cg-dot"></span>
        <span class="cg-zh">文章</span>
        <span class="cg-en">BLOG</span>
      </button>
      <button class="closure-pill" type="button" data-cg="projects" style="--i:3">
        <span class="cg-dot"></span>
        <span class="cg-zh">项目</span>
        <span class="cg-en">LAB</span>
      </button>
      <button class="closure-theme-btn" type="button" data-cg-theme style="--i:4" title="在「众生行记」与「原版可露希尔」两版主题间互切">
        <span class="cg-dot"></span>
        <span class="cg-zh" data-theme-zh>切原版</span>
        <span class="cg-en" data-theme-en>CLOSURE</span>
      </button>
    </nav>
    <div class="closure-bubble" id="closure-bubble" aria-live="polite">READY // 空间导航</div>
    <button class="closure-avatar-btn" type="button" data-pose="idle" aria-label="空间导航与主题切换" aria-expanded="false">
      <canvas class="ds-elf-sprite" id="ds-elf-sprite" width="320" height="320" role="img" aria-label="花束精灵小人"></canvas>
      <img class="closure-sprite is-idle" id="closure-sprite" src="${closureIdle}" alt="可露希尔" draggable="false" decoding="async">
      <img class="closure-sprite is-hover" src="${closureHover}" alt="" aria-hidden="true" draggable="false" decoding="async">
      <img class="closure-sprite is-wave" src="${closureWave}" alt="" aria-hidden="true" draggable="false" decoding="async">
      <img class="closure-sprite is-run" src="${closureRun}" alt="" aria-hidden="true" draggable="false" decoding="async">
    </button>`;

  const avatarBtn = root.querySelector(".closure-avatar-btn");
  const elfSpriteEl = root.querySelector("#ds-elf-sprite");
  const bubbleEl = root.querySelector("#closure-bubble");
  const spacePills = [...root.querySelectorAll("[data-cg]")];
  const themeBtn = root.querySelector("[data-cg-theme]");
  const themeZh = root.querySelector("[data-theme-zh]");
  const themeEn = root.querySelector("[data-theme-en]");
  const idleImg = root.querySelector(".closure-sprite.is-idle");
  const hoverImg = root.querySelector(".closure-sprite.is-hover");
  const waveImg = root.querySelector(".closure-sprite.is-wave");
  const runImg = root.querySelector(".closure-sprite.is-run");

  // 驱动超清 8 图集花束精灵三态帧动画：将每张图集预解码为常驻 ImageBitmap，用 <canvas> 同步裁切绘制，彻底消除 CSS 换图瞬闪
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const elfCtx = elfSpriteEl?.getContext?.("2d") || null;
  const bitmapCache = new Map();
  let elfState = "idle";
  let elfStep = 0;
  let elfDir = 1;
  let elfRaf = 0;
  let lastFrameAt = 0;
  let lastDrawnKey = "";
  let preloadStarted = false;

  function loadSheetBitmap(url, highPriority = false) {
    if (bitmapCache.has(url)) return;
    const img = new Image();
    img.decoding = "async";
    if (highPriority && "fetchPriority" in img) img.fetchPriority = "high";
    img.onload = async () => {
      try {
        if (typeof img.decode === "function") await img.decode().catch(() => {});
        const bmp = typeof createImageBitmap === "function" ? await createImageBitmap(img) : img;
        bitmapCache.set(url, bmp);
        if (!lastDrawnKey && url === elf01Url) renderElfAt(url, 0);
      } catch {
        bitmapCache.set(url, img);
        if (!lastDrawnKey && url === elf01Url) renderElfAt(url, 0);
      }
    };
    img.src = url;
  }

  function preloadElfSheets() {
    if (preloadStarted) return;
    preloadStarted = true;
    loadSheetBitmap(elf01Url, true);
    for (const url of ELF_ALL_URLS) {
      if (url !== elf01Url) loadSheetBitmap(url, false);
    }
  }

  function renderElfAt(url, localFrame) {
    if (!elfCtx) return;
    const bmp = bitmapCache.get(url);
    if (!bmp) return;
    const key = `${url}#${localFrame}`;
    if (key === lastDrawnKey) return;
    lastDrawnKey = key;
    const col = localFrame % ELF_COLS;
    const row = Math.floor(localFrame / ELF_COLS);
    elfCtx.clearRect(0, 0, 320, 320);
    elfCtx.drawImage(bmp, col * 320, row * 320, 320, 320, 0, 0, 320, 320);
  }

  function stopElfLoop() {
    if (elfRaf) {
      cancelAnimationFrame(elfRaf);
      elfRaf = 0;
    }
  }

  function resolveSheetsFor(spec) {
    // 仅取从首张开始的连续已解码前缀，防止网络乱序到达时已播索引发生插队跳帧
    const ready = [];
    for (const u of spec.sheets) {
      if (bitmapCache.has(u)) ready.push(u);
      else break;
    }
    if (ready.length) return ready;
    return bitmapCache.has(elf01Url) ? [elf01Url] : [];
  }

  function setElfState(nextState) {
    const key = nextState in ELF_SEQUENCES ? nextState : "idle";
    const spec = ELF_SEQUENCES[key];
    elfState = key;
    elfStep = 0;
    elfDir = 1;
    lastFrameAt = 0;
    if (document.documentElement.dataset.theme === "death-stranding") {
      preloadElfSheets();
    }
    const initialSheets = resolveSheetsFor(spec);
    if (initialSheets.length) renderElfAt(initialSheets[0], 0);
    stopElfLoop();
    if (reduceMotion.matches || document.hidden || document.documentElement.dataset.theme !== "death-stranding") {
      return;
    }
    const frameInterval = 1000 / spec.fps;
    const tick = (now) => {
      if (document.hidden || document.documentElement.dataset.theme !== "death-stranding") {
        elfRaf = 0;
        return;
      }
      if (!lastFrameAt) lastFrameAt = now;
      if (now - lastFrameAt >= frameInterval) {
        // 按实际流逝帧步进但最多单次追帧 1 格，切页恢复不跳帧
        lastFrameAt = now - ((now - lastFrameAt) % frameInterval);
        const sheets = resolveSheetsFor(spec);
        if (sheets.length) {
          const total = sheets.length * ELF_FRAMES_PER_SHEET;
          if (spec.mode === "pingpong") {
            elfStep += elfDir;
            if (elfStep >= total - 1) {
              elfStep = total - 1;
              elfDir = -1;
            } else if (elfStep <= 0) {
              elfStep = 0;
              elfDir = 1;
            }
          } else {
            elfStep += 1;
            if (elfStep >= total) {
              if (spec.mode === "loop") {
                elfStep = 0;
              } else {
                setElfState(hovered ? "hover" : "idle");
                return;
              }
            }
          }
          const sheetIdx = Math.min(sheets.length - 1, Math.floor(elfStep / ELF_FRAMES_PER_SHEET));
          const localFrame = elfStep % ELF_FRAMES_PER_SHEET;
          renderElfAt(sheets[sheetIdx], localFrame);
        }
      }
      elfRaf = requestAnimationFrame(tick);
    };
    elfRaf = requestAnimationFrame(tick);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopElfLoop();
    else if (document.documentElement.dataset.theme === "death-stranding") setElfState(elfState);
  });
  reduceMotion.addEventListener?.("change", () => setElfState(elfState));

  const CLICK_QUIPS = [
    "LINK // 信号良好",
    "NAV // 选择上方空间",
    "SYNC // 欢迎来访",
  ];
  let bubbleTimer = null;
  let quipIdx = 0;

  function showBubble(text, holdMs = 2000) {
    if (!bubbleEl) return;
    clearTimeout(bubbleTimer);
    bubbleEl.textContent = text;
    bubbleEl.classList.add("is-visible");
    if (holdMs > 0) {
      bubbleTimer = setTimeout(() => {
        if (!hovered && !pinned) bubbleEl.classList.remove("is-visible");
      }, holdMs);
    }
  }

  let pinned = false;
  let hovered = false;
  let actionTimer = null;
  let closeTimer = null;
  let lastClickIdx = -1;

  function applyThemeVisual(theme) {
    const key = theme in THEME_SPRITES ? theme : "death-stranding";
    const pack = THEME_SPRITES[key];
    if (idleImg && idleImg.getAttribute("src") !== pack.idle) idleImg.src = pack.idle;
    if (idleImg) idleImg.alt = pack.alt;
    if (hoverImg && hoverImg.getAttribute("src") !== pack.hover) hoverImg.src = pack.hover;
    if (waveImg && waveImg.getAttribute("src") !== pack.wave) waveImg.src = pack.wave;
    if (runImg && runImg.getAttribute("src") !== pack.run) runImg.src = pack.run;
    if (themeZh) themeZh.textContent = pack.nextZh;
    if (themeEn) themeEn.textContent = pack.nextEn;
    if (themeBtn) {
      themeBtn.title = pack.nextTitle;
      themeBtn.setAttribute("aria-label", pack.nextTitle);
    }
    if (key === "death-stranding") {
      setElfState(hovered ? "hover" : "idle");
    } else {
      stopElfLoop();
    }
  }
  applyThemeVisual(initialTheme);

  function settleIdle() {
    avatarBtn.classList.remove("is-hopping");
    avatarBtn.dataset.pose = "idle";
  }

  function playAction(pose, duration = 1800, hop = false) {
    clearTimeout(actionTimer);
    avatarBtn.classList.remove("is-hopping");
    if (hop) {
      void avatarBtn.offsetWidth;
      avatarBtn.classList.add("is-hopping");
    }
    avatarBtn.dataset.pose = pose;
    actionTimer = setTimeout(() => {
      actionTimer = null;
      settleIdle();
    }, duration);
  }

  function triggerJump() {
    playAction("hover", 1800, true);
  }

  function triggerWave() {
    playAction("wave", 1980, false);
  }

  function triggerRandomAction() {
    let idx = Math.floor(Math.random() * CLICK_ACTIONS.length);
    if (idx === lastClickIdx) {
      idx = (idx + 1 + Math.floor(Math.random() * (CLICK_ACTIONS.length - 1))) % CLICK_ACTIONS.length;
    }
    lastClickIdx = idx;
    const act = CLICK_ACTIONS[idx];
    playAction(act.pose, act.duration, act.hop);
  }

  function setMenuOpen(open) {
    root.classList.toggle("is-open", open);
    avatarBtn.setAttribute("aria-expanded", String(open));
  }

  // 平时保持待机；悬停展开轻量玻璃导航盘与状态提示；点击触发动作与微提示后平滑归位
  const openFromHover = () => {
    clearTimeout(closeTimer);
    hovered = true;
    setMenuOpen(true);
    if (elfState !== "active") setElfState("hover");
    if (!actionTimer) showBubble("READY // 空间导航", 0);
  };

  avatarBtn.addEventListener("pointerenter", openFromHover);
  root.addEventListener("pointerenter", () => {
    if (root.classList.contains("is-open")) openFromHover();
  });

  root.addEventListener("pointerleave", () => {
    hovered = false;
    if (!pinned) {
      closeTimer = setTimeout(() => {
        if (!hovered && !pinned) {
          setMenuOpen(false);
          bubbleEl?.classList.remove("is-visible");
          if (elfState !== "active") setElfState("idle");
        }
      }, 240);
    }
  });

  avatarBtn.addEventListener("click", () => {
    pinned = !pinned;
    setMenuOpen(pinned || hovered);
    triggerRandomAction();
    setElfState("active");
    showBubble(CLICK_QUIPS[quipIdx++ % CLICK_QUIPS.length], 2200);
    if (document.documentElement.dataset.theme === "death-stranding") {
      const rect = avatarBtn.getBoundingClientRect();
      onOdradekScan?.(rect.left + rect.width * 0.5, rect.top + rect.height * 0.5);
    }
  });

  document.addEventListener("pointerdown", (event) => {
    if (pinned && !root.contains(event.target)) {
      pinned = false;
      setMenuOpen(false);
    }
  });

  root.addEventListener("click", (event) => {
    const toggleBtn = event.target.closest("[data-cg-theme]");
    if (toggleBtn) {
      triggerJump();
      const nextTheme = onToggleTheme?.();
      if (nextTheme) applyThemeVisual(nextTheme);
      return;
    }
    const btn = event.target.closest("[data-cg]");
    if (!btn) return;
    const action = btn.dataset.cg;
    triggerWave();
    if (action === "friends" || action === "desk" || action === "articles" || action === "projects") {
      pinned = false;
      setMenuOpen(false);
      onNavigateSpace?.(action);
    }
  });

  return {
    syncSpace(spaceId) {
      for (const pill of spacePills) {
        pill.classList.toggle("is-active", pill.dataset.cg === spaceId);
      }
    },
    setTheme: applyThemeVisual,
    wave: triggerWave,
    jump: triggerJump,
  };
}
