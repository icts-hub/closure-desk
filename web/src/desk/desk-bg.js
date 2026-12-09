/**
 * 舟式美学 × 几何与神学的碰撞 — 双态互动画布（隐藏空间自动休眠零开销）：
 * - Light Mode（冷白雕塑 × 理性网格）：极细克莱因蓝菱形星屑、CAD 十字准星 (+)、白鸽剪影微羽、散落衬线坐标 (A1/N.1/Y5) 与蓝色选框点击波纹；
 * - Dark Mode（EX 过曝圣光 × 像素解剖）：阶梯克莱因蓝/局域品红像素方块、凌厉银白微刃、1/4 狙击弧与高反差过曝标定波纹。
 */
export function mountDeskCanvas(canvas, surface, { count = 42, speed = 1 } = {}) {
  if (!canvas || typeof canvas.getContext !== "function") return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const spaceEl = canvas.closest(".space");
  const LIGHT_GLYPHS = ["A1", "A2", "N.1", "Y5", "O", "↵", "+"];
  const DARK_GLYPHS = ["01", "10", "<", "E", "A", "MT", "+"];
  let width = 0;
  let height = 0;
  let dpr = 1;
  let raf = 0;
  let pointer = { x: -9999, y: -9999, active: false };
  const ripples = [];

  const nodes = Array.from({ length: count }, (_, i) => ({
    x: Math.random(),
    y: Math.random(),
    vx: (Math.random() - 0.5) * 0.00018 * speed,
    vy: (Math.random() - 0.5) * 0.00016 * speed,
    r: 2.1 + (i % 4) * 0.8,
    rot: Math.random() * Math.PI * 2,
    vrot: (Math.random() - 0.5) * 0.007,
    kind: i % 5 === 0 ? "diamond" : i % 4 === 0 ? "glyph" : i % 3 === 0 ? "crosshair" : "box",
    lightGlyph: LIGHT_GLYPHS[i % LIGHT_GLYPHS.length],
    darkGlyph: DARK_GLYPHS[i % DARK_GLYPHS.length],
    tone: i % 5 === 0 ? 0 : i % 3 === 0 ? 1 : 2,
    phase: Math.random() * Math.PI * 2,
  }));

  function isActiveSpace() {
    return !spaceEl || spaceEl.classList.contains("is-active");
  }

  function resize() {
    const rect = canvas.parentElement.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(1, rect.width);
    height = Math.max(1, rect.height);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function draw(t) {
    ctx.clearRect(0, 0, width, height);
    const dark = document.documentElement.dataset.mode === "dark";
    const theme = document.documentElement.dataset.theme;
    const isClosure = theme === "closure";
    const isDS = theme === "death-stranding";

    if (isDS) {
      // === 死亡搁浅：开罗尔网络拓扑 × 时间雨丝 × 顶部黑色/青色垂落股线 × Odradek 地形扫描波 ===
      const primary = dark ? "24, 181, 240" : "0, 134, 196";
      const amber = dark ? "240, 116, 40" : "217, 95, 24";
      const strandInk = dark ? "24, 181, 240" : "13, 24, 36";

      // 1. 顶部垂落开罗尔丝线（克制置于留白上沿，致敬主菜单垂丝视觉语法）
      const strandCount = 11;
      for (let i = 0; i < strandCount; i++) {
        const sx = width * (0.06 + (i / (strandCount - 1)) * 0.88) + Math.sin(t * 0.00045 + i * 1.7) * 5;
        const len = (54 + ((i * 37) % 92)) * (0.85 + 0.15 * Math.sin(t * 0.0007 + i));
        const g = ctx.createLinearGradient(sx, 0, sx, len);
        g.addColorStop(0, `rgba(${strandInk}, ${dark ? 0.24 : 0.16})`);
        g.addColorStop(1, `rgba(${strandInk}, 0)`);
        ctx.strokeStyle = g;
        ctx.lineWidth = i % 3 === 0 ? 1.15 : 0.7;
        ctx.beginPath();
        ctx.moveTo(sx, 0);
        ctx.quadraticCurveTo(sx + Math.sin(t * 0.0006 + i) * 3, len * 0.5, sx, len);
        ctx.stroke();
      }

      // 2. 极轻斜向时间雨丝 + 漂浮开罗尔微粒 + 拓扑十字点
      ctx.font = '600 8.5px "JetBrains Mono", Consolas, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      for (const n of nodes) {
        n.x += n.vx * 0.45 - (dark ? 0.00018 : 0.00011);
        n.y += Math.abs(n.vy) * 1.85 + (dark ? 0.00055 : 0.00032);
        if (n.x < -0.04) n.x = 1.04;
        if (n.x > 1.04) n.x = -0.04;
        if (n.y > 1.04) { n.y = -0.04; n.x = Math.random(); }

        const px = n.x * width;
        const py = n.y * height;
        const pulse = 0.45 + 0.55 * Math.sin(t * 0.0014 + n.phase);

        if (pointer.active) {
          const dist = Math.hypot(pointer.x - px, pointer.y - py);
          if (dist < 175 && dist > 1) {
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(pointer.x, pointer.y);
            ctx.strokeStyle = `rgba(${primary}, ${(1 - dist / 175) * (dark ? 0.28 : 0.18)})`;
            ctx.lineWidth = 0.75;
            ctx.stroke();
          }
        }

        if (n.kind === "box") {
          // 斜向时间雨细丝
          const dropLen = 10 + n.r * 3.8;
          ctx.strokeStyle = `rgba(${primary}, ${(dark ? 0.22 : 0.15) * pulse})`;
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px - dropLen * 0.22, py + dropLen);
          ctx.stroke();
        } else if (n.kind === "diamond") {
          // 开罗尔金/青微晶点
          const s = n.r * 1.5;
          ctx.fillStyle = `rgba(${n.tone === 0 ? amber : primary}, ${(dark ? 0.44 : 0.34) * pulse})`;
          ctx.beginPath();
          ctx.moveTo(px, py - s);
          ctx.lineTo(px + s * 0.65, py);
          ctx.lineTo(px, py + s);
          ctx.lineTo(px - s * 0.65, py);
          ctx.closePath();
          ctx.fill();
        } else if (n.kind === "crosshair") {
          const s = 3.5;
          ctx.strokeStyle = `rgba(${primary}, ${(dark ? 0.32 : 0.24) * pulse})`;
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(px - s, py); ctx.lineTo(px + s, py);
          ctx.moveTo(px, py - s); ctx.lineTo(px, py + s);
          ctx.stroke();
        }
      }

      // 3. Odradek 光标海拔与开罗尔浓度读数（极克制细线）
      if (pointer.active) {
        const px = Math.round(pointer.x) + 0.5;
        const py = Math.round(pointer.y) + 0.5;
        ctx.save();
        ctx.strokeStyle = `rgba(${primary}, ${dark ? 0.14 : 0.08})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(px - 36, py); ctx.lineTo(px - 10, py);
        ctx.moveTo(px + 10, py); ctx.lineTo(px + 36, py);
        ctx.moveTo(px, py - 24); ctx.lineTo(px, py - 10);
        ctx.moveTo(px, py + 10); ctx.lineTo(px, py + 24);
        ctx.stroke();

        ctx.strokeStyle = `rgba(${primary}, ${dark ? 0.65 : 0.48})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(pointer.x, pointer.y, 7.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = `rgba(${amber}, 0.9)`;
        ctx.fillRect(pointer.x - 1.5, pointer.y - 1.5, 3, 3);

        const elev = Math.round(120 + ((height - pointer.y) / Math.max(1, height)) * 260);
        ctx.font = '600 8.5px "JetBrains Mono", Consolas, monospace';
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillStyle = dark ? "rgba(180, 228, 250, 0.55)" : "rgba(15, 35, 56, 0.48)";
        ctx.fillText(`ELEV +${elev}m // STRAND OK`, pointer.x + 14, pointer.y + 8);
        ctx.restore();
      }

      // 4. Odradek 地形扫描扩散波（点击空白或点击右下角 Odradek 触发）
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        const maxDur = r.wide ? 1280 : 940;
        const age = (t - r.born) / maxDur;
        if (age >= 1) { ripples.splice(i, 1); continue; }
        const ease = 1 - Math.pow(1 - age, 3);
        const maxRad = r.wide ? Math.hypot(width, height) * 0.72 : 168;
        const radius = 16 + ease * maxRad;
        const fade = 1 - age;

        // 主扫描青环
        ctx.beginPath();
        ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${primary}, ${fade * (dark ? 0.84 : 0.66)})`;
        ctx.lineWidth = r.wide ? 2 : 1.5;
        ctx.stroke();

        // 内层虚线地形等高环
        ctx.save();
        ctx.setLineDash([6, 8]);
        ctx.beginPath();
        ctx.arc(r.x, r.y, radius * 0.74, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${primary}, ${fade * 0.42})`;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();

        // 橙色 BB 辅助定位象限弧
        ctx.beginPath();
        ctx.arc(r.x, r.y, radius * 0.88, -0.45 + ease * 1.4, 0.35 + ease * 1.4);
        ctx.strokeStyle = `rgba(${amber}, ${fade * 0.75})`;
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // 6 顶点六边形地形测绘节点
        const hexR = radius * 0.52;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const ang = (k * Math.PI) / 3 + ease * 0.25;
          const hx = r.x + Math.cos(ang) * hexR;
          const hy = r.y + Math.sin(ang) * hexR;
          if (k === 0) ctx.moveTo(hx, hy);
          else ctx.lineTo(hx, hy);
        }
        ctx.closePath();
        ctx.strokeStyle = `rgba(${primary}, ${fade * 0.28})`;
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }

      if (!reduceMotion.matches && !document.hidden && isActiveSpace()) {
        raf = requestAnimationFrame(draw);
      } else {
        raf = 0;
      }
      return;
    }

    if (isClosure) {
      // === 原版可露希尔主题：柔和蓝紫/青/粉科技微粒与细连线 ===
      const tones = dark
        ? ["125, 138, 255", "30, 216, 204", "255, 92, 174"]
        : ["86, 98, 240", "30, 216, 204", "255, 62, 157"];
      for (const n of nodes) {
        n.x += n.vx * 0.9;
        n.y += n.vy * 0.9;
        if (n.x < -0.02) n.x = 1.02;
        if (n.x > 1.02) n.x = -0.02;
        if (n.y < -0.02) n.y = 1.02;
        if (n.y > 1.02) n.y = -0.02;
        const px = n.x * width;
        const py = n.y * height;
        const color = tones[n.tone];
        const pulse = 0.45 + 0.45 * Math.sin(t * 0.0014 + n.phase);
        if (pointer.active) {
          const dist = Math.hypot(pointer.x - px, pointer.y - py);
          if (dist < 155 && dist > 1) {
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(pointer.x, pointer.y);
            ctx.strokeStyle = `rgba(${tones[0]}, ${(1 - dist / 155) * 0.22})`;
            ctx.lineWidth = 0.85;
            ctx.stroke();
          }
        }
        ctx.beginPath();
        ctx.arc(px, py, n.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${color}, ${0.38 * pulse})`;
        ctx.fill();
      }
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        const age = (t - r.born) / 720;
        if (age >= 1) { ripples.splice(i, 1); continue; }
        const radius = 12 + (1 - Math.pow(1 - age, 3)) * 90;
        ctx.beginPath();
        ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${tones[0]}, ${(1 - age) * 0.45})`;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      if (!reduceMotion.matches && !document.hidden && isActiveSpace()) {
        raf = requestAnimationFrame(draw);
      } else {
        raf = 0;
      }
      return;
    }

    if (!dark) {
      // === 浅色：冷白雕塑圣光 + 极致纯净克莱因蓝 (#0038ff) 与纯黑极细几何 ===
      const tones = ["0, 56, 255", "14, 17, 22", "108, 118, 134"];
      const rayShift = Math.sin(t * 0.00022) * 38;
      const rayGrad = ctx.createLinearGradient(width * 0.14 + rayShift, 0, width * 0.62 + rayShift, height);
      rayGrad.addColorStop(0, "rgba(255, 255, 255, 0.72)");
      rayGrad.addColorStop(0.55, "rgba(0, 56, 255, 0.032)");
      rayGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
      ctx.fillStyle = rayGrad;
      ctx.beginPath();
      ctx.moveTo(width * 0.12 + rayShift, 0);
      ctx.lineTo(width * 0.42 + rayShift, 0);
      ctx.lineTo(width * 0.78 + rayShift, height);
      ctx.lineTo(width * 0.46 + rayShift, height);
      ctx.closePath();
      ctx.fill();

      ctx.font = '600 9px "JetBrains Mono", Consolas, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      for (const n of nodes) {
        n.x += n.vx * 0.85;
        n.y += n.vy * 0.85;
        n.rot += n.vrot;
        if (n.x < -0.03) n.x = 1.03;
        if (n.x > 1.03) n.x = -0.03;
        if (n.y < -0.03) n.y = 1.03;
        if (n.y > 1.03) n.y = -0.03;

        const px = n.x * width;
        const py = n.y * height;
        const color = tones[n.tone];
        const pulse = 0.55 + 0.45 * Math.sin(t * 0.0012 + n.phase);

        if (pointer.active) {
          const dx = pointer.x - px;
          const dy = pointer.y - py;
          const dist = Math.hypot(dx, dy);
          if (dist < 170 && dist > 1) {
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(pointer.x, pointer.y);
            ctx.strokeStyle = `rgba(0, 56, 255, ${(1 - dist / 170) * 0.22})`;
            ctx.lineWidth = 0.7;
            ctx.stroke();
          }
        }

        ctx.save();
        ctx.translate(px, py);
        if (n.kind === "diamond") {
          // 标志性克莱因蓝菱形星点
          const s = n.r * 2.1;
          ctx.beginPath();
          ctx.moveTo(0, -s);
          ctx.lineTo(s * 0.58, 0);
          ctx.lineTo(0, s);
          ctx.lineTo(-s * 0.58, 0);
          ctx.closePath();
          ctx.fillStyle = `rgba(0, 56, 255, ${0.42 * pulse})`;
          ctx.fill();
        } else if (n.kind === "glyph") {
          ctx.fillStyle = `rgba(${color}, ${0.38 * pulse})`;
          ctx.fillText(n.lightGlyph, 0, 0);
        } else if (n.kind === "crosshair") {
          const s = n.r * 2.2;
          ctx.strokeStyle = `rgba(${color}, ${0.36 * pulse})`;
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.moveTo(-s, 0); ctx.lineTo(s, 0);
          ctx.moveTo(0, -s); ctx.lineTo(0, s);
          ctx.stroke();
        } else {
          // 极细空心圆或蓝色锚点小方
          ctx.strokeStyle = `rgba(${color}, ${0.34 * pulse})`;
          ctx.lineWidth = 0.85;
          ctx.strokeRect(-n.r, -n.r, n.r * 2, n.r * 2);
        }
        ctx.restore();
      }

      // 浅色光标建筑测绘十字准线 + 旋转克莱因蓝菱形靶心（克制不挡阅读，移动极具战术手感）
      if (pointer.active) {
        const px = Math.round(pointer.x) + 0.5;
        const py = Math.round(pointer.y) + 0.5;
        ctx.save();
        ctx.strokeStyle = "rgba(0, 56, 255, 0.085)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, py); ctx.lineTo(px - 18, py);
        ctx.moveTo(px + 18, py); ctx.lineTo(width, py);
        ctx.moveTo(px, 0); ctx.lineTo(px, py - 18);
        ctx.moveTo(px, py + 18); ctx.lineTo(px, height);
        ctx.stroke();

        // 靶心微旋转克莱因蓝菱框 + 猩红象限刻度
        ctx.translate(pointer.x, pointer.y);
        ctx.save();
        ctx.rotate(t * 0.0012);
        ctx.strokeStyle = "rgba(0, 56, 255, 0.52)";
        ctx.lineWidth = 1.1;
        ctx.strokeRect(-7, -7, 14, 14);
        ctx.restore();
        ctx.fillStyle = "rgba(224, 18, 63, 0.85)";
        ctx.fillRect(-1.5, -1.5, 3, 3);
        ctx.font = '700 8.5px "JetBrains Mono", Consolas, monospace';
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillStyle = "rgba(12, 14, 19, 0.48)";
        ctx.fillText(`X:${String(Math.round(pointer.x)).padStart(4, "0")} Y:${String(Math.round(pointer.y)).padStart(4, "0")}`, 14, 10);
        ctx.restore();
      }

      // 浅色点击波纹：构成主义三层几何冲击波（圆规环 + 旋转克莱因蓝菱框 + 猩红四角标靶飞镖）
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        const age = (t - r.born) / 820;
        if (age >= 1) { ripples.splice(i, 1); continue; }
        const ease = 1 - Math.pow(1 - age, 3.2);
        const radius = 14 + ease * 116;
        const fade = 1 - age;

        ctx.beginPath();
        ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(12, 14, 19, ${fade * 0.36})`;
        ctx.lineWidth = 1;
        ctx.stroke();

        // 旋转 45° 构成主义菱形脉冲
        ctx.save();
        ctx.translate(r.x, r.y);
        ctx.rotate(Math.PI / 4 + ease * 0.42);
        const diag = radius * 0.62;
        ctx.strokeStyle = `rgba(224, 18, 63, ${fade * 0.62})`;
        ctx.lineWidth = 1.1;
        ctx.strokeRect(-diag, -diag, diag * 2, diag * 2);
        ctx.restore();

        // 外扩正交选框 + 四角克莱因蓝锚块 + 四向准星刻线
        const half = radius * 0.72;
        ctx.strokeStyle = `rgba(0, 56, 255, ${fade * 0.64})`;
        ctx.lineWidth = 1.1;
        ctx.strokeRect(r.x - half, r.y - half, half * 2, half * 2);
        ctx.fillStyle = `rgba(0, 56, 255, ${fade * 0.88})`;
        const h = 3;
        ctx.fillRect(r.x - half - h, r.y - half - h, h * 2, h * 2);
        ctx.fillRect(r.x + half - h, r.y - half - h, h * 2, h * 2);
        ctx.fillRect(r.x - half - h, r.y + half - h, h * 2, h * 2);
        ctx.fillRect(r.x + half - h, r.y + half - h, h * 2, h * 2);
        // 4 cardinal spark darts
        const d0 = radius * 0.88;
        const d1 = radius * 1.12;
        ctx.strokeStyle = `rgba(224, 18, 63, ${fade * 0.76})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(r.x - d1, r.y); ctx.lineTo(r.x - d0, r.y);
        ctx.moveTo(r.x + d0, r.y); ctx.lineTo(r.x + d1, r.y);
        ctx.moveTo(r.x, r.y - d1); ctx.lineTo(r.x, r.y - d0);
        ctx.moveTo(r.x, r.y + d0); ctx.lineTo(r.x, r.y + d1);
        ctx.stroke();
      }
    } else {
      // === 暗色 EX：过曝纯白 + 阶梯克莱因蓝像素块 + 局域品红 ===
      const tones = ["27, 92, 255", "240, 20, 90", "255, 255, 255"];
      ctx.font = '700 9.5px "JetBrains Mono", Consolas, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";

      for (const n of nodes) {
        n.x += n.vx * 1.15;
        n.y += n.vy * 1.15;
        if (n.x < -0.02) n.x = 1.02;
        if (n.x > 1.02) n.x = -0.02;
        if (n.y < -0.02) n.y = 1.02;
        if (n.y > 1.02) n.y = -0.02;

        const px = n.x * width;
        const py = n.y * height;
        const color = tones[n.tone];
        const pulse = 0.52 + 0.48 * Math.sin(t * 0.0018 + n.phase);

        if (pointer.active) {
          const dx = pointer.x - px;
          const dy = pointer.y - py;
          const dist = Math.hypot(dx, dy);
          if (dist < 185 && dist > 1) {
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(pointer.x, pointer.y);
            ctx.strokeStyle = `rgba(27, 92, 255, ${(1 - dist / 185) * 0.36})`;
            ctx.lineWidth = 0.85;
            ctx.stroke();
          }
        }

        ctx.save();
        ctx.translate(px, py);
        if (n.kind === "diamond") {
          const s = Math.round(n.r * 2.5);
          ctx.fillStyle = `rgba(${color}, ${0.42 * pulse})`;
          ctx.fillRect(-s / 2, -s / 2, s, s);
          ctx.strokeStyle = `rgba(255, 255, 255, ${0.28 * pulse})`;
          ctx.lineWidth = 0.7;
          ctx.strokeRect(s * 0.35, -s * 0.8, s * 0.6, s * 0.6);
        } else if (n.kind === "glyph") {
          ctx.fillStyle = `rgba(${color}, ${0.48 * pulse})`;
          ctx.fillText(n.darkGlyph, 0, 0);
        } else if (n.kind === "crosshair") {
          const s = n.r * 2.2;
          ctx.strokeStyle = `rgba(255, 255, 255, ${0.36 * pulse})`;
          ctx.lineWidth = 0.95;
          ctx.beginPath();
          ctx.moveTo(-s, 0); ctx.lineTo(s, 0);
          ctx.moveTo(0, -s); ctx.lineTo(0, s);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, n.r * 1.5, 0, Math.PI * 0.55);
          ctx.strokeStyle = `rgba(27, 92, 255, ${0.56 * pulse})`;
          ctx.lineWidth = 1.3;
          ctx.stroke();
        }
        ctx.restore();
      }

      // 暗色 EX 光标激光狙击十字线 + 品红锁靶微菱
      if (pointer.active) {
        const px = Math.round(pointer.x) + 0.5;
        const py = Math.round(pointer.y) + 0.5;
        ctx.save();
        ctx.strokeStyle = "rgba(27, 92, 255, 0.16)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, py); ctx.lineTo(px - 20, py);
        ctx.moveTo(px + 20, py); ctx.lineTo(width, py);
        ctx.moveTo(px, 0); ctx.lineTo(px, py - 20);
        ctx.moveTo(px, py + 20); ctx.lineTo(px, height);
        ctx.stroke();

        ctx.translate(pointer.x, pointer.y);
        ctx.save();
        ctx.rotate(-t * 0.0014);
        ctx.strokeStyle = "rgba(240, 20, 90, 0.72)";
        ctx.lineWidth = 1.2;
        ctx.strokeRect(-7.5, -7.5, 15, 15);
        ctx.restore();
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(-1.5, -1.5, 3, 3);
        ctx.font = '700 8.5px "JetBrains Mono", Consolas, monospace';
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillStyle = "rgba(168, 198, 255, 0.62)";
        ctx.fillText(`EX:${String(Math.round(pointer.x)).padStart(4, "0")}//${String(Math.round(pointer.y)).padStart(4, "0")}`, 14, 10);
        ctx.restore();
      }

      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        const age = (t - r.born) / 800;
        if (age >= 1) { ripples.splice(i, 1); continue; }
        const ease = 1 - Math.pow(1 - age, 3.2);
        const radius = 14 + ease * 124;
        const fade = 1 - age;

        ctx.beginPath();
        ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(27, 92, 255, ${fade * 0.78})`;
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.save();
        ctx.translate(r.x, r.y);
        ctx.rotate(Math.PI / 4 - ease * 0.45);
        const box = radius * 0.64;
        ctx.strokeStyle = `rgba(240, 20, 90, ${fade * 0.72})`;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(-box, -box, box * 2, box * 2);
        ctx.restore();

        const d0 = radius * 0.9;
        const d1 = radius * 1.16;
        ctx.strokeStyle = `rgba(255, 255, 255, ${fade * 0.68})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(r.x - d1, r.y); ctx.lineTo(r.x - d0, r.y);
        ctx.moveTo(r.x + d0, r.y); ctx.lineTo(r.x + d1, r.y);
        ctx.moveTo(r.x, r.y - d1); ctx.lineTo(r.x, r.y - d0);
        ctx.moveTo(r.x, r.y + d0); ctx.lineTo(r.x, r.y + d1);
        ctx.stroke();
      }
    }

    if (!reduceMotion.matches && !document.hidden && isActiveSpace()) {
      raf = requestAnimationFrame(draw);
    } else {
      raf = 0;
    }
  }

  function start() {
    cancelAnimationFrame(raf);
    raf = 0;
    if (reduceMotion.matches || document.hidden || !isActiveSpace()) {
      if (reduceMotion.matches) ctx.clearRect(0, 0, width, height);
      return;
    }
    resize();
    raf = requestAnimationFrame(draw);
  }

  surface.addEventListener("pointermove", (event) => {
    const rect = canvas.getBoundingClientRect();
    pointer = { x: event.clientX - rect.left, y: event.clientY - rect.top, active: true };
  }, { passive: true });
  surface.addEventListener("pointerleave", () => { pointer.active = false; });
  surface.addEventListener("pointerdown", (event) => {
    if (event.target.closest("article, nav, dialog, button, a, input, textarea, .outline-dock, .desk-island > *")) return;
    const rect = canvas.getBoundingClientRect();
    ripples.push({ x: event.clientX - rect.left, y: event.clientY - rect.top, born: performance.now() });
  });

  new ResizeObserver(resize).observe(canvas.parentElement);
  if (spaceEl) {
    new MutationObserver(start).observe(spaceEl, { attributes: true, attributeFilter: ["class"] });
  }
  document.addEventListener("visibilitychange", start);
  reduceMotion.addEventListener("change", start);
  resize();
  start();

  return {
    triggerScan(clientX, clientY, { wide = true } = {}) {
      if (reduceMotion.matches) return;
      const rect = canvas.getBoundingClientRect();
      const x = Number.isFinite(clientX) ? clientX - rect.left : width * 0.5;
      const y = Number.isFinite(clientY) ? clientY - rect.top : height * 0.5;
      ripples.push({ x, y, born: performance.now(), wide });
      if (!raf) start();
    },
  };
}
