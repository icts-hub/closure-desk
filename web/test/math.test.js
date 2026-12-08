import assert from "node:assert/strict";
import test from "node:test";
import { compilePost } from "../src/blog/markdown.js";
import { hasMathDelimiters, splitMathSegments } from "../src/blog/math-parser.js";

test("splitMathSegments 正确切分机械设计笔记中的行内、内嵌展示、含不等号与中文顿号公式", () => {
  const bullet =
    "将式 $(3\\text{-}19)$ 分母提取为等效对称循环应力幅 $\\sigma_{ae}$——放大 $K_\\sigma$ 倍，"
    + "叠加按 $\\psi_\\sigma$ 折算的平均应力： $$\\sigma_{ae} = K_\\sigma\n"
    + "\\sigma_a + \\psi_\\sigma \\sigma_m, \\qquad S_{ca} = \\frac{\\sigma_{-1}}{\\sigma_{ae}}\n"
    + "\\tag{3-28, 3-29}$$";

  const segments = splitMathSegments(bullet);
  const mathParts = segments.filter((seg) => seg.type !== "text");
  assert.deepEqual(mathParts, [
    { type: "inline", value: "(3\\text{-}19)" },
    { type: "inline", value: "\\sigma_{ae}" },
    { type: "inline", value: "K_\\sigma" },
    { type: "inline", value: "\\psi_\\sigma" },
    {
      type: "display",
      value: "\\sigma_{ae} = K_\\sigma\n\\sigma_a + \\psi_\\sigma \\sigma_m, \\qquad S_{ca} = \\frac{\\sigma_{-1}}{\\sigma_{ae}}\n\\tag{3-28, 3-29}",
    },
  ]);

  assert.deepEqual(splitMathSegments("有限寿命校核（$10^4 < N < N_0$）"), [
    { type: "text", value: "有限寿命校核（" },
    { type: "inline", value: "10^4 < N < N_0" },
    { type: "text", value: "）" },
  ]);

  assert.deepEqual(splitMathSegments("持久疲劳极限 $\\sigma_{-1}、\\sigma_0$ 与 $G$"), [
    { type: "text", value: "持久疲劳极限 " },
    { type: "inline", value: "\\sigma_{-1}、\\sigma_0" },
    { type: "text", value: " 与 " },
    { type: "inline", value: "G" },
  ]);
});

test("splitMathSegments 支持 \\(...\\) 与 \\[...\\]，且不误匹配金额与转义美元符", () => {
  assert.equal(hasMathDelimiters("纯中文段落"), false);
  assert.equal(hasMathDelimiters("行内 \\(x^2\\)"), true);
  assert.deepEqual(splitMathSegments("价格 $5 and $10、区间 $5-$10、转义 \\$100。"), [
    { type: "text", value: "价格 $5 and $10、区间 $5-$10、转义 \\$100。" },
  ]);
  assert.deepEqual(splitMathSegments("行内 \\(E=mc^2\\) 与块级 \\[a^2 + b^2 = c^2\\]"), [
    { type: "text", value: "行内 " },
    { type: "inline", value: "E=mc^2" },
    { type: "text", value: " 与块级 " },
    { type: "display", value: "a^2 + b^2 = c^2" },
  ]);
});

test("compilePost 构建期完整渲染 LaTeX 公式并保护代码块、金额与标题锚点", () => {
  const source = [
    "---",
    "title: 机械设计疲劳校核",
    "date: 2026-12-09",
    "description: 等效转化与有限寿命扩展",
    "tags: [机械设计]",
    "---",
    "",
    "## 4. 等效转化与有限寿命扩展",
    "",
    "- **等效对称循环变应力**：将式 $(3\\text{-}19)$ 提取为 $\\sigma_{ae}$，放大 $K_\\sigma$ 倍，问题： $$\\sigma_{ae} = K_\\sigma",
    "\\sigma_a + \\psi_\\sigma \\sigma_m, \\qquad S_{ca} = \\frac{\\sigma_{-1}}{\\sigma_{ae}}",
    "\\tag{3-28, 3-29}$$",
    "- **有限寿命校核（$10^4 < N < N_0$）**：将 $\\sigma_{-1}、\\sigma_0$ 替换为 $\\sigma_{-1N}、\\sigma_{0N}$。",
    "",
    "## 5. 拐点 $G$ 坐标与判区速查表",
    "",
    "$$",
    "\\begin{aligned}",
    "a*b + c*d &= \\{x \\mid x < y\\} \\\\",
    "\\|v\\|_2 &= \\sqrt{x^2 + y^2}",
    "\\end{aligned}",
    "$$",
    "",
    "```math",
    "\\int_0^\\infty e^{-x^2} dx = \\frac{\\sqrt{\\pi}}{2}",
    "```",
    "",
    "代码 `$x$` 与价格 $5 and $10、区间 $5-$10 不应误解析。",
  ].join("\n");

  const post = compilePost("fatigue-check", source);
  assert.equal(post.headings.length, 2);
  assert.deepEqual(post.headings[1], {
    id: "5-拐点-g-坐标与判区速查表",
    label: "5. 拐点 $G$ 坐标与判区速查表",
    level: 2,
  });

  assert.match(post.html, /class="post-math" data-math="inline" data-math-rendered="1"><span class="katex">/);
  assert.match(post.html, /class="post-math post-math-display" data-math="display" data-math-rendered="1"><span class="katex-display">/);
  assert.match(post.html, /class="post-math-block" data-math="display" data-math-rendered="1"><span class="katex-display">/);
  assert.match(post.html, /3-28, 3-29/);
  assert.match(post.html, /<strong>有限寿命校核（<span class="post-math"/);
  assert.match(post.html, /<code>\$x\$<\/code>/);
  assert.match(post.html, /价格 \$5 and \$10、区间 \$5-\$10/);
  assert.doesNotMatch(post.html, /<em>b \+ c<\/em>/);
  assert.doesNotMatch(post.html, /katex-error/);
});
