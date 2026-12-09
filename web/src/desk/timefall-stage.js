/**
 * 全局边缘独占“时间雨”微距水滴与冷凝渲染层（z-index: 5，pointer-events: none）：
 * - 严格边缘独占原则：动态计算主内容安全区矩形，水滴仅分布在视口外缘留白带，
 *   绝对不覆盖正文文字、文章列表、LaTeX 公式、工程曲线图或终端输出；
 * - 物理凸透镜水滴光学结构：接触暗影 + 折射透光球体 + 顶部受光暗月牙 + 底部聚光焦散亮弧 + 极细液面边缘线 + 针尖高光；
 * - 支持全局 TIMEFALL 开关与 prefers-reduced-motion: reduce，不可见或关闭时完全停帧零开销。
 */

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

export function mountTimefallStage(canvas) {
  if (!canvas || typeof canvas.getContext !== "function") {
    return {
      setEnabled() {},
      isEnabled: () => false,
      refresh() {},
    };
  }
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return {
      setEnabled() {},
      isEnabled: () => false,
      refresh() {},
    };
  }

  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let enabled = document.documentElement.dataset.timefall !== "off";
  let width = 0;
  let height = 0;
  let dpr = 1;
  let raf = 0;
  let lastTime = 0;
  let droplets = [];
  let safeRect = { left: 48, right: 1200, top: 48, bottom: 800 };

  function isDSTheme() {
    return document.documentElement.dataset.theme === "death-stranding";
  }

  function isDarkMode() {
    return document.documentElement.dataset.mode === "dark";
  }

  /** 动态计算当前视口的主内容禁入安全区（水滴严格避开该矩形内部）。 */
  function computeSafeRect() {
    const padX = width >= 1440 ? 18 : 10;
    const activeSpace = document.querySelector(".space.is-active");
    let contentEl = null;
    if (activeSpace) {
      contentEl = activeSpace.querySelector(".desk-island")
        || activeSpace.querySelector(".reading-room")
        || activeSpace.querySelector(".friends-shell")
        || activeSpace.querySelector(".shop-shell");
    }

    let left;
    let right;
    const minEdge = width >= 1200 ? 34 : width >= 760 ? 22 : 12;

    if (contentEl && activeSpace?.id !== "space-articles") {
      const r = contentEl.getBoundingClientRect();
      if (r.width > 120 && r.width < width - 20) {
        left = Math.max(minEdge, r.left - padX);
        right = Math.min(width - minEdge, r.right + padX);
      }
    } else if (activeSpace?.id === "space-articles") {
      // 阅览室：左栏贴边吸附时左侧严禁落水滴，水滴仅落在右侧阅读标尺以外的安全留白边缘，
      // 绝对不触碰左侧文章大纲侧栏、正文、LaTeX 公式、工程图或右侧进度标尺。
      const postEl = activeSpace.querySelector(".post");
      const sideEl = activeSpace.querySelector(".reading-archive");
      const pr = postEl?.getBoundingClientRect();
      const sr = sideEl?.getBoundingClientRect();
      const sideVisible = sr && sr.width > 40;
      left = sideVisible ? 0 : (pr && pr.width > 120 ? Math.max(12, pr.left - 16) : 0);
      if (pr && pr.width > 120) {
        right = Math.min(width - 14, pr.right + 96);
      } else {
        right = Math.max(width * 0.72, width - 220);
      }
    }

    if (left === undefined || right === undefined) {
      const maxContent = Math.min(1320, width - minEdge * 2);
      const margin = Math.max(minEdge, (width - maxContent) / 2);
      left = margin;
      right = width - margin;
    }

    // 保证留出最小边缘宽度给物理水滴，同时绝不侵入内容本身
    left = clamp(left, 0, width * 0.42);
    right = clamp(right, width * 0.58, width);

    safeRect = {
      left,
      right,
      top: 52,
      bottom: Math.max(120, height - 22),
    };
  }

  /** 在视口左右外缘安全带生成单个微距水滴参数。 */
  function spawnDroplet(index, total, { freshTop = false } = {}) {
    const leftStripW = safeRect.left;
    const rightStripW = width - safeRect.right;
    const hasLeft = leftStripW >= 18;
    const hasRight = rightStripW >= 18;

    let side = index % 2 === 0 ? "left" : "right";
    if (!hasLeft && hasRight) side = "right";
    else if (hasLeft && !hasRight) side = "left";

    const stripW = side === "left" ? leftStripW : rightStripW;
    const maxR = stripW >= 72 ? 6.4 : stripW >= 36 ? 4.8 : 3.2;
    const minR = stripW >= 36 ? 1.8 : 1.3;
    const r = minR + Math.pow(Math.random(), 1.65) * (maxR - minR);

    // 严格保证圆外接投影也完全位于 safeRect 之外
    const marginGuard = r + 5;
    let x;
    if (side === "left") {
      const usable = Math.max(2, leftStripW - marginGuard * 2);
      // 略偏向最外侧玻璃边缘，营造自然微距冷凝感
      const t = Math.pow(Math.random(), 1.25);
      x = Math.max(r + 2, marginGuard + t * usable);
      x = Math.min(x, safeRect.left - r - 3);
    } else {
      const usable = Math.max(2, rightStripW - marginGuard * 2);
      const t = Math.pow(Math.random(), 1.25);
      x = width - Math.max(r + 2, marginGuard + t * usable);
      x = Math.max(x, safeRect.right + r + 3);
    }

    // 避开右下角 Q 版精灵小人占据区域（约宽 195px、高 205px）
    const isBottomRightGuide = side === "right" && x > width - 210;
    const maxY = isBottomRightGuide ? Math.max(100, height - 225) : height - 18;
    const minY = 58;
    const y = freshTop
      ? minY + Math.random() * 28
      : minY + ((index + Math.random() * 0.85) / Math.max(1, total)) * Math.max(40, maxY - minY);

    // 仅约 22% 的较大水滴具备极慢重力微滑，其余静置冷凝呼吸
    const slides = r > 3.4 && Math.random() < 0.28;
    return {
      side,
      x,
      y,
      r,
      stretch: slides ? 1.18 + Math.random() * 0.16 : 1.03 + Math.random() * 0.08,
      vy: slides ? (0.008 + Math.random() * 0.014) : 0,
      wobblePhase: Math.random() * Math.PI * 2,
      wobbleAmp: slides ? 0.35 + Math.random() * 0.45 : 0,
      alpha: 0.42 + Math.random() * 0.28,
      trailLen: slides ? r * (4.2 + Math.random() * 4.5) : 0,
      maxY,
    };
  }

  function populateDroplets() {
    computeSafeRect();
    const stripArea = safeRect.left + (width - safeRect.right);
    if (stripArea < 24) {
      droplets = [];
      return;
    }
    const targetCount = clamp(Math.round((stripArea / 14) + (height / 58)), 22, 68);
    droplets = Array.from({ length: targetCount }, (_, i) => spawnDroplet(i, targetCount));
  }

  /** 绘制单颗具备物理凸透镜折射层次的微距水滴（绝非实心白点）。 */
  function drawConvexDroplet(d, dark, horizonY) {
    const rx = d.r;
    const ry = d.r * d.stretch;
    const inForestZone = d.y >= horizonY;
    const a = d.alpha * (dark ? 0.92 : 0.96);

    ctx.save();

    // 0. 微弱重力滑落尾迹（仅滑落水滴具备）
    if (d.trailLen > 1 && d.vy > 0) {
      const trailGrad = ctx.createLinearGradient(d.x, d.y - d.trailLen, d.x, d.y - ry * 0.5);
      trailGrad.addColorStop(0, "rgba(220, 232, 244, 0)");
      trailGrad.addColorStop(1, dark
        ? `rgba(148, 184, 214, ${0.14 * a})`
        : inForestZone ? `rgba(216, 230, 242, ${0.16 * a})` : `rgba(116, 134, 152, ${0.14 * a})`);
      ctx.strokeStyle = trailGrad;
      ctx.lineWidth = Math.max(0.8, rx * 0.36);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(d.x, d.y - d.trailLen);
      ctx.lineTo(d.x, d.y - ry * 0.65);
      ctx.stroke();
    }

    // 1. 轻微接触投影（水滴下缘投射到玻璃面的折射暗影）
    ctx.beginPath();
    ctx.ellipse(d.x + rx * 0.14, d.y + ry * 0.32, rx * 0.96, ry * 0.88, 0, 0, Math.PI * 2);
    ctx.fillStyle = dark
      ? `rgba(2, 6, 11, ${0.42 * a})`
      : inForestZone ? `rgba(6, 12, 18, ${0.34 * a})` : `rgba(26, 38, 50, ${0.16 * a})`;
    ctx.fill();

    // 2. 凸透镜水滴本体（模拟上下倒置折射：上暗、中透、下聚光）
    ctx.beginPath();
    ctx.ellipse(d.x, d.y, rx, ry, 0, 0, Math.PI * 2);
    const bodyGrad = ctx.createLinearGradient(d.x, d.y - ry, d.x, d.y + ry);
    if (dark) {
      bodyGrad.addColorStop(0, `rgba(6, 12, 18, ${0.58 * a})`);
      bodyGrad.addColorStop(0.42, `rgba(38, 56, 74, ${0.24 * a})`);
      bodyGrad.addColorStop(0.78, `rgba(130, 178, 214, ${0.34 * a})`);
      bodyGrad.addColorStop(1, `rgba(210, 236, 255, ${0.52 * a})`);
    } else if (inForestZone) {
      bodyGrad.addColorStop(0, `rgba(10, 18, 26, ${0.52 * a})`);
      bodyGrad.addColorStop(0.45, `rgba(64, 86, 108, ${0.24 * a})`);
      bodyGrad.addColorStop(0.80, `rgba(182, 206, 226, ${0.38 * a})`);
      bodyGrad.addColorStop(1, `rgba(240, 248, 255, ${0.62 * a})`);
    } else {
      bodyGrad.addColorStop(0, `rgba(74, 92, 110, ${0.32 * a})`);
      bodyGrad.addColorStop(0.44, `rgba(182, 196, 210, ${0.14 * a})`);
      bodyGrad.addColorStop(0.78, `rgba(244, 249, 255, ${0.48 * a})`);
      bodyGrad.addColorStop(1, `rgba(255, 255, 255, ${0.78 * a})`);
    }
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // 3. 底部聚光焦散亮弧（光穿过凸面水滴在底缘聚焦）
    ctx.beginPath();
    ctx.arc(d.x, d.y + ry * 0.12, rx * 0.72, Math.PI * 0.18, Math.PI * 0.82);
    ctx.strokeStyle = dark
      ? `rgba(184, 226, 255, ${0.58 * a})`
      : `rgba(255, 255, 255, ${0.84 * a})`;
    ctx.lineWidth = Math.max(0.7, rx * 0.24);
    ctx.lineCap = "round";
    ctx.stroke();

    // 4. 顶部微暗受光弯月弧 + 极细液面边界线
    ctx.beginPath();
    ctx.ellipse(d.x, d.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.strokeStyle = dark
      ? `rgba(188, 216, 242, ${0.24 * a})`
      : inForestZone ? `rgba(214, 230, 244, ${0.26 * a})` : `rgba(54, 70, 86, ${0.22 * a})`;
    ctx.lineWidth = 0.65;
    ctx.stroke();

    // 5. 左上角针尖镜面高光（精确光学反光点）
    if (rx >= 2.2) {
      ctx.beginPath();
      ctx.ellipse(d.x - rx * 0.34, d.y - ry * 0.34, rx * 0.22, ry * 0.15, -0.55, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255, 255, 255, ${(dark ? 0.68 : 0.88) * a})`;
      ctx.fill();
    }

    ctx.restore();
  }

  /** 在视口左右极窄边缘铺一层极克制的光学冷凝雾晕（绝不侵入内容区）。 */
  function drawEdgeCondensation(dark) {
    const leftEdge = Math.min(safeRect.left, 90);
    const rightEdge = Math.min(width - safeRect.right, 90);
    const tint = dark ? "156, 194, 224" : "242, 247, 252";
    const peak = dark ? 0.055 : 0.14;

    if (leftEdge >= 16) {
      const gl = ctx.createLinearGradient(0, 0, leftEdge, 0);
      gl.addColorStop(0, `rgba(${tint}, ${peak})`);
      gl.addColorStop(1, `rgba(${tint}, 0)`);
      ctx.fillStyle = gl;
      ctx.fillRect(0, 48, leftEdge, height - 48);
    }
    if (rightEdge >= 16) {
      const gr = ctx.createLinearGradient(width, 0, width - rightEdge, 0);
      gr.addColorStop(0, `rgba(${tint}, ${peak})`);
      gr.addColorStop(1, `rgba(${tint}, 0)`);
      ctx.fillStyle = gr;
      ctx.fillRect(width - rightEdge, 48, rightEdge, height - 48);
    }
  }

  function renderFrame(now, animate = true) {
    ctx.clearRect(0, 0, width, height);
    if (!enabled || !isDSTheme()) return;

    const dt = lastTime ? Math.min(48, now - lastTime) : 16;
    lastTime = now;
    const dark = isDarkMode();
    const horizonY = height * 0.62;

    drawEdgeCondensation(dark);

    let overlapCount = 0;
    for (let i = 0; i < droplets.length; i++) {
      const d = droplets[i];
      if (animate && d.vy > 0) {
        d.y += d.vy * dt;
        d.x += Math.sin(now * 0.0007 + d.wobblePhase) * d.wobbleAmp * 0.04;
        // 严格边界夹紧，杜绝飘入内容区
        if (d.side === "left") {
          d.x = clamp(d.x, d.r + 2, Math.max(d.r + 2, safeRect.left - d.r - 3));
        } else {
          d.x = clamp(d.x, Math.min(width - d.r - 2, safeRect.right + d.r + 3), width - d.r - 2);
        }
        if (d.y > d.maxY) {
          droplets[i] = spawnDroplet(i, droplets.length, { freshTop: true });
          continue;
        }
      }

      // 安全区双重兜底检验：若视口变化导致水滴落在内容区内则直接跳过绘制
      if (d.x + d.r > safeRect.left && d.x - d.r < safeRect.right) {
        overlapCount++;
        continue;
      }
      drawConvexDroplet(d, dark, horizonY);
    }

    // 暴露只读诊断指标供自动化验收检验“中心零重叠”
    window.__DS_TIMEFALL_DEBUG = {
      enabled,
      dropletCount: droplets.length,
      overlapCount,
      safeRect: { ...safeRect },
    };
  }

  function loop(now) {
    if (!enabled || !isDSTheme() || document.hidden || reduceMotion.matches) {
      raf = 0;
      return;
    }
    renderFrame(now, true);
    raf = requestAnimationFrame(loop);
  }

  function syncCanvasState() {
    cancelAnimationFrame(raf);
    raf = 0;
    lastTime = 0;

    const active = enabled && isDSTheme();
    canvas.classList.toggle("is-paused", !active);

    if (!active) {
      ctx.clearRect(0, 0, width, height);
      window.__DS_TIMEFALL_DEBUG = { enabled: false, dropletCount: 0, overlapCount: 0, safeRect: { ...safeRect } };
      return;
    }

    resize();
    if (reduceMotion.matches || document.hidden) {
      // 遵循 prefers-reduced-motion：仅绘制一帧静态边缘微距冷凝，不开启 RAF 循环
      renderFrame(performance.now(), false);
      return;
    }
    renderFrame(performance.now(), true);
    raf = requestAnimationFrame(loop);
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(1, window.innerWidth);
    height = Math.max(1, window.innerHeight);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    populateDroplets();
  }

  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(syncCanvasState, 120);
  }, { passive: true });
  document.addEventListener("visibilitychange", syncCanvasState);
  reduceMotion.addEventListener("change", syncCanvasState);

  const rootObs = new MutationObserver(() => syncCanvasState());
  rootObs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-mode", "data-timefall"] });

  syncCanvasState();

  return {
    setEnabled(next) {
      enabled = Boolean(next);
      syncCanvasState();
    },
    isEnabled() {
      return enabled;
    },
    refresh() {
      syncCanvasState();
    },
  };
}
