/**
 * 浏览器端 KaTeX 懒加载渲染器：
 * 1. 无公式文章零开销：仅在检测到 .post-math/.post-math-block 或原始定界符时才动态加载 katex JS；
 * 2. 同时兼容新服务端产出的 [data-math] 结构化节点，以及线上既有文章残留的原始 $...$/$$...$$/\(...\)/\[...\]；
 * 3. 自动跳过 code/pre/script/style/textarea/svg/math/.katex/.post-code，杜绝误伤代码块。
 */
import { hasMathDelimiters, KATEX_OPTIONS, splitMathSegments } from "./math-parser.js";

const SKIP_TAGS = new Set([
  "CODE",
  "PRE",
  "SCRIPT",
  "STYLE",
  "TEXTAREA",
  "NOSCRIPT",
  "SVG",
  "MATH",
  "KBD",
]);

const BR_MERGE_CONTAINERS = "p, li, blockquote, td, th, dd";

let katexLoader = null;

function loadKatex() {
  if (!katexLoader) {
    katexLoader = import("katex").then((mod) => mod.default ?? mod);
  }
  return katexLoader;
}

function isSkippedAncestor(node, stopRoot) {
  let el = node.parentElement;
  while (el && el !== stopRoot) {
    if (
      SKIP_TAGS.has(el.tagName)
      || el.classList.contains("katex")
      || el.classList.contains("post-code")
      || el.hasAttribute("data-math")
      || el.dataset.mathRendered === "1"
    ) {
      return true;
    }
    el = el.parentElement;
  }
  return false;
}

function countUnescapedDoubleDollar(str) {
  let count = 0;
  for (let i = 0; i + 1 < str.length; i += 1) {
    if (str[i] === "$" && str[i + 1] === "$") {
      let slashes = 0;
      for (let j = i - 1; j >= 0 && str[j] === "\\"; j -= 1) slashes += 1;
      if (slashes % 2 === 0) {
        count += 1;
        i += 1;
      }
    }
  }
  return count;
}

/**
 * 兼容旧已发布文章里被 <br> 拆成多个文本节点的块级 $$...$$ 公式：
 * 仅在检测到未闭合 $$ 且后续兄弟节点中仅经由文本与 <br> 可配对闭合 $$ 时合并为单个文本节点。
 */
function mergeBrSplitDisplayMath(root) {
  const containers = root.matches?.(BR_MERGE_CONTAINERS)
    ? [root, ...root.querySelectorAll(BR_MERGE_CONTAINERS)]
    : [...root.querySelectorAll(BR_MERGE_CONTAINERS)];

  for (const container of containers) {
    if (isSkippedAncestor(container, root)) continue;
    let node = container.firstChild;
    while (node) {
      if (node.nodeType === Node.TEXT_NODE && countUnescapedDoubleDollar(node.data) % 2 === 1) {
        const run = [node];
        let totalPairs = countUnescapedDoubleDollar(node.data);
        let probe = node.nextSibling;
        let matched = false;
        while (probe) {
          if (probe.nodeType === Node.TEXT_NODE) {
            run.push(probe);
            totalPairs += countUnescapedDoubleDollar(probe.data);
            if (totalPairs % 2 === 0) {
              matched = true;
              break;
            }
          } else if (probe.nodeType === Node.ELEMENT_NODE && probe.tagName === "BR") {
            run.push(probe);
          } else {
            break;
          }
          probe = probe.nextSibling;
        }
        if (matched && run.length > 1) {
          const merged = run
            .map((item) => (item.nodeType === Node.TEXT_NODE ? item.data : "\n"))
            .join("");
          const nextAfter = run[run.length - 1].nextSibling;
          const textNode = document.createTextNode(merged);
          container.insertBefore(textNode, run[0]);
          for (const item of run) item.remove();
          node = nextAfter;
          continue;
        }
      }
      node = node.nextSibling;
    }
  }
}

/** 快速判断容器内是否存在待渲染的 LaTeX 节点或原始公式定界符。 */
export function hasPendingMath(root) {
  if (!root) return false;
  if (root.querySelector?.('[data-math]:not([data-math-rendered="1"])')) return true;
  return hasMathDelimiters(root.textContent || "");
}

/**
 * 渲染指定容器内的全部 LaTeX 公式（包含服务端结构化公式与旧文原始定界符）。
 * 返回是否执行了实际公式渲染。
 */
export async function renderMathInElement(root) {
  if (!root || !hasPendingMath(root)) return false;

  const katex = await loadKatex();
  if (!root.isConnected) return false;

  let rendered = false;

  // 1. 优先渲染服务端/构建期标记的结构化公式容器
  const structured = root.querySelectorAll('[data-math]:not([data-math-rendered="1"])');
  for (const el of structured) {
    if (el.querySelector(".katex")) {
      el.dataset.mathRendered = "1";
      continue;
    }
    const tex = (el.textContent || "").trim();
    if (!tex) {
      el.dataset.mathRendered = "1";
      continue;
    }
    const displayMode = el.dataset.math === "display";
    katex.render(tex, el, { ...KATEX_OPTIONS, displayMode });
    el.dataset.mathRendered = "1";
    rendered = true;
  }

  // 2. 扫描普通文本节点中残留的原始 LaTeX 定界符（兼容已有线上文章与目录标题）
  mergeBrSplitDisplayMath(root);

  const textNodes = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let current = walker.nextNode();
  while (current) {
    if (hasMathDelimiters(current.data) && !isSkippedAncestor(current, root)) {
      textNodes.push(current);
    }
    current = walker.nextNode();
  }

  for (const textNode of textNodes) {
    const segments = splitMathSegments(textNode.data);
    if (!segments.some((seg) => seg.type !== "text")) continue;

    const fragment = document.createDocumentFragment();
    for (const seg of segments) {
      if (seg.type === "text") {
        fragment.appendChild(document.createTextNode(seg.value));
        continue;
      }
      const displayMode = seg.type === "display";
      const span = document.createElement("span");
      span.className = displayMode ? "post-math post-math-display" : "post-math";
      span.dataset.math = displayMode ? "display" : "inline";
      span.dataset.mathRendered = "1";
      katex.render(seg.value, span, { ...KATEX_OPTIONS, displayMode });
      fragment.appendChild(span);
      rendered = true;
    }
    textNode.replaceWith(fragment);
  }

  return rendered;
}
