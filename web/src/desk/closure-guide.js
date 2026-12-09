import closureIdle from "../assets/closure/closure-idle.webp";
import closureHover from "../assets/closure/closure-hover.webp";
import closureWave from "../assets/closure/closure-wave.webp";
import closureRun from "../assets/closure/closure-run-right.webp";
import exusiaiIdle from "../assets/exusiai/exusiai-idle.webp";
import exusiaiHover from "../assets/exusiai/exusiai-hover.webp";
import exusiaiWave from "../assets/exusiai/exusiai-wave.webp";
import exusiaiRunPose from "../assets/exusiai/exusiai-run-pose.webp";
import dsPatchBb from "../assets/death-stranding/ds-patch-bb.webp";

// 三主题动态向导精灵槽位：死亡搁浅（BB Pod + Odradek 扫描环）、众生行记（新约能天使）、原版（可露希尔）
const THEME_SPRITES = {
  "death-stranding": {
    idle: dsPatchBb,
    hover: dsPatchBb,
    wave: dsPatchBb,
    run: dsPatchBb,
    alt: "BB-28 · Odradek 扫描仪",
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
    nextZh: "死亡搁浅",
    nextEn: "BRIDGES",
    nextTitle: "切换为死亡搁浅 Bridges 终端主题",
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
    <button class="closure-avatar-btn" type="button" data-pose="idle" aria-label="页面导航与扫描仪" aria-expanded="false">
      <span class="ds-odradek-ring" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
      <img class="closure-sprite is-idle" id="closure-sprite" src="${closureIdle}" alt="可露希尔" draggable="false" decoding="async">
      <img class="closure-sprite is-hover" src="${closureHover}" alt="" aria-hidden="true" draggable="false" decoding="async">
      <img class="closure-sprite is-wave" src="${closureWave}" alt="" aria-hidden="true" draggable="false" decoding="async">
      <img class="closure-sprite is-run" src="${closureRun}" alt="" aria-hidden="true" draggable="false" decoding="async">
    </button>`;

  const avatarBtn = root.querySelector(".closure-avatar-btn");
  const spacePills = [...root.querySelectorAll("[data-cg]")];
  const themeBtn = root.querySelector("[data-cg-theme]");
  const themeZh = root.querySelector("[data-theme-zh]");
  const themeEn = root.querySelector("[data-theme-en]");
  const idleImg = root.querySelector(".closure-sprite.is-idle");
  const hoverImg = root.querySelector(".closure-sprite.is-hover");
  const waveImg = root.querySelector(".closure-sprite.is-wave");
  const runImg = root.querySelector(".closure-sprite.is-run");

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

  // 平时与悬停展开菜单时均安静保持待机动作，仅点击时触发三选一互动动作
  const openFromHover = () => {
    clearTimeout(closeTimer);
    hovered = true;
    setMenuOpen(true);
  };

  avatarBtn.addEventListener("pointerenter", openFromHover);
  root.addEventListener("pointerenter", () => {
    if (root.classList.contains("is-open")) openFromHover();
  });

  root.addEventListener("pointerleave", () => {
    hovered = false;
    if (!pinned) {
      closeTimer = setTimeout(() => {
        if (!hovered && !pinned) setMenuOpen(false);
      }, 240);
    }
  });

  avatarBtn.addEventListener("click", () => {
    pinned = !pinned;
    setMenuOpen(pinned || hovered);
    triggerRandomAction();
    if (document.documentElement.dataset.theme === "death-stranding") {
      const rect = avatarBtn.getBoundingClientRect();
      avatarBtn.classList.remove("is-scanning");
      void avatarBtn.offsetWidth;
      avatarBtn.classList.add("is-scanning");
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
