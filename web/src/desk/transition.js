import closureRunLeft from "../assets/closure/closure-run-left.webp";
import closureRunRight from "../assets/closure/closure-run-right.webp";
import exusiaiRunLeft from "../assets/exusiai/exusiai-run-left.webp";
import exusiaiRunRight from "../assets/exusiai/exusiai-run-right.webp";
import dsBridgesEmblem from "../assets/death-stranding/ds-bridges-emblem.webp";

const THEME_CONFIG = {
  "death-stranding": {
    runLeft: dsBridgesEmblem,
    runRight: dsBridgesEmblem,
    marquee: "BRIDGES // UNITED CITIES OF AMERICA · CHIRAL NETWORK LINK // Q-PID AUTHENTICATED · NEW STRAND ESTABLISHED",
    stickers: [
      { text: "Q-PID // SYNC", kind: "air" },
      { text: "CHIRAL LINK", kind: "fm" },
      { text: "UCA // NODE", kind: "caution" },
      { text: "BB-28 // OK", kind: "sdpl" },
    ],
    titles: {
      friends: "UCA // STRAND CONTRACTS",
      desk: "BRIDGES // DELIVERY TERMINAL",
      articles: "DATA ARCHIVE // INTERVIEWS",
      projects: "FABRICATE // EQUIPMENT",
    },
  },
  "masses-travels": {
    runLeft: exusiaiRunLeft,
    runRight: exusiaiRunRight,
    marquee: "THE MASSES' TRAVELS // SANCTUARY ARCHIVE · PERSONAL BLOG // LATERANO CODEX · THE MASSES' TRAVELS",
    stickers: [
      { text: "A1 · LOCK", kind: "air" },
      { text: "COVENANT", kind: "fm" },
      { text: "† LAW", kind: "caution" },
      { text: "ASCII // 95", kind: "sdpl" },
    ],
    titles: {
      friends: "RHODES // PASSES",
      desk: "SANCTUARY · DESK",
      articles: "CODEX ARCHIVE",
      projects: "EX // PROJECTS",
    },
  },
  closure: {
    runLeft: closureRunLeft,
    runRight: closureRunRight,
    marquee: "CLOSURE DESK // RHODES ISLAND ENGINEERING · PERSONAL BLOG // PRTS TERMINAL · CLOSURE DESK",
    stickers: [
      { text: "ON AIR", kind: "air" },
      { text: "PRTS // FM", kind: "fm" },
      { text: "CAUTION", kind: "caution" },
      { text: "SDPL // 01", kind: "sdpl" },
    ],
    titles: {
      friends: "RHODES // PASSES",
      desk: "CLOSURE · DESK",
      articles: "READING ROOM",
      projects: "CLOSURE // LAB",
    },
  },
};

const SPARK_SVG = `<svg viewBox="0 0 28 28" aria-hidden="true"><path d="M14 2 L15.4 12.6 L26 14 L15.4 15.4 L14 26 L12.6 15.4 L2 14 L12.6 12.6 Z"/></svg>`;

/** 双版主题拉幕转场：众生行记圣堂切幕与原版可露希尔拉幕随 data-theme 自动同步。 */
export function createSpaceTransition(overlay, { onStart, onEnd, initialTheme = "death-stranding" } = {}) {
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let busy = false;
  let queued = null;
  let activeTheme = initialTheme in THEME_CONFIG ? initialTheme : "death-stranding";

  overlay.innerHTML = `<div class="run-curtain" id="run-curtain" aria-hidden="true">
      <div class="run-curtain-fill">
        <div class="run-band is-left"></div>
        <div class="run-body">
          <div class="run-marquee" id="run-marquee">${THEME_CONFIG[activeTheme].marquee}</div>
        </div>
        <div class="run-band is-right"></div>
      </div>
      <div class="run-actor" id="run-actor">
        <div class="run-speedlines"><i></i><i></i><i></i><i></i></div>
        <div class="run-dust"><i></i><i></i></div>
        <div class="run-bob">
          <img class="run-sprite is-left" id="run-sprite" src="${THEME_CONFIG[activeTheme].runLeft}" alt="" draggable="false" decoding="async">
          <img class="run-sprite is-right" src="${THEME_CONFIG[activeTheme].runRight}" alt="" draggable="false" decoding="async">
        </div>
      </div>
    </div>
    <div class="run-trail" id="run-trail" aria-hidden="true"></div>
    <div class="run-banner" aria-hidden="true">
      <div class="shutter-badge">
        <span class="shutter-onair"><i></i>SYNC</span>
        <span class="shutter-title" id="shutter-label">CODEX ARCHIVE</span>
      </div>
    </div>`;

  const curtain = overlay.querySelector("#run-curtain");
  const trail = overlay.querySelector("#run-trail");
  const labelEl = overlay.querySelector("#shutter-label");
  const marqueeEl = overlay.querySelector("#run-marquee");
  const runLeftImg = overlay.querySelector(".run-sprite.is-left");
  const runRightImg = overlay.querySelector(".run-sprite.is-right");

  function setTheme(theme) {
    activeTheme = theme in THEME_CONFIG ? theme : "death-stranding";
    const cfg = THEME_CONFIG[activeTheme];
    if (marqueeEl) marqueeEl.textContent = cfg.marquee;
    if (runLeftImg && runLeftImg.getAttribute("src") !== cfg.runLeft) runLeftImg.src = cfg.runLeft;
    if (runRightImg && runRightImg.getAttribute("src") !== cfg.runRight) runRightImg.src = cfg.runRight;
  }

  function spawnTrail(isForward) {
    trail.replaceChildren();
    const frag = document.createDocumentFragment();
    const driftSign = isForward ? 1 : -1;
    const stickers = THEME_CONFIG[activeTheme].stickers;

    stickers.forEach((st, idx) => {
      const el = document.createElement("span");
      el.className = `trail-sticker is-${st.kind}`;
      el.textContent = st.text;
      const t = (idx + 0.55) / stickers.length;
      const xPct = isForward ? 88 - t * 76 : 12 + t * 76;
      const yPct = idx % 2 === 0 ? 32 + idx * 2 : 66 - idx * 2;
      const rot = (idx % 2 === 0 ? -1 : 1) * (3 + (idx % 3) * 2);
      el.style.setProperty("--tx", `${xPct.toFixed(1)}%`);
      el.style.setProperty("--ty", `${yPct.toFixed(1)}%`);
      el.style.setProperty("--tr", `${rot}deg`);
      el.style.setProperty("--tdx", `${driftSign * (26 + idx * 8)}px`);
      el.style.setProperty("--tdy", `${idx % 2 === 0 ? -18 : 16}px`);
      el.style.setProperty("--tdelay", `${Math.round(75 + t * 360)}ms`);
      frag.append(el);
    });

    const tones = ["cyan", "pink", "indigo"];
    for (let i = 0; i < 12; i++) {
      const p = document.createElement("span");
      const isSpark = i % 2 === 0;
      const tone = tones[i % tones.length];
      p.className = isSpark ? `trail-spark is-${tone}` : `trail-diamond is-${tone}`;
      if (isSpark) p.innerHTML = SPARK_SVG;
      const t = (i + 0.35) / 12;
      const xPct = isForward ? 92 - t * 84 : 8 + t * 84;
      const yPct = 24 + ((i * 23) % 52);
      const size = isSpark ? 15 + (i % 3) * 6 : 7 + (i % 3) * 3.5;
      p.style.setProperty("--tx", `${xPct.toFixed(1)}%`);
      p.style.setProperty("--ty", `${yPct.toFixed(1)}%`);
      p.style.setProperty("--ts", `${size}px`);
      p.style.setProperty("--tdx", `${driftSign * (26 + (i % 4) * 14)}px`);
      p.style.setProperty("--tdy", `${((i % 3) - 1) * 26 - 10}px`);
      p.style.setProperty("--tdelay", `${Math.round(50 + t * 400)}ms`);
      frag.append(p);
    }

    trail.append(frag);
  }

  const SPACE_ORDER = { friends: -1, desk: 0, articles: 1, projects: 2 };

  function run(fromSpace, targetSpace, commitSwitch) {
    if (reduceMotion.matches) {
      commitSwitch();
      return;
    }
    if (busy) {
      queued = { fromSpace, targetSpace, commitSwitch };
      return;
    }
    busy = true;
    const isForward = (SPACE_ORDER[targetSpace] ?? 1) >= (SPACE_ORDER[fromSpace] ?? 0);
    labelEl.textContent = THEME_CONFIG[activeTheme].titles[targetSpace] ?? THEME_CONFIG[activeTheme].titles.desk;

    onStart?.(targetSpace);

    overlay.dataset.dir = isForward ? "forward" : "back";
    overlay.classList.remove("is-entering", "is-leaving", "is-hold");
    overlay.classList.add("is-primed");
    curtain.getBoundingClientRect();

    spawnTrail(isForward);
    overlay.classList.remove("is-primed");
    overlay.classList.add("is-entering");

    setTimeout(() => {
      commitSwitch();
      overlay.classList.add("is-hold");

      setTimeout(() => {
        overlay.classList.remove("is-entering", "is-hold");
        overlay.classList.add("is-leaving");

        setTimeout(() => {
          onEnd?.(targetSpace);
        }, 240);

        setTimeout(() => {
          overlay.classList.remove("is-leaving");
          trail.replaceChildren();
          busy = false;
          if (queued) {
            const next = queued;
            queued = null;
            run(next.fromSpace, next.targetSpace, next.commitSwitch);
          }
        }, 450);
      }, 95);
    }, 520);
  }

  return { run, setTheme };
}
