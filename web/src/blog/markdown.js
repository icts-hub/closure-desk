import katex from "katex";
import MarkdownIt from "markdown-it";
import container from "markdown-it-container";
import markdownItShiki from "@shikijs/markdown-it";
import { parse } from "yaml";
import { escapeHtml } from "./markup.js";
import { KATEX_OPTIONS } from "./math-parser.js";
import { postSlug } from "./routes.js";

const MATH_SPACE = /[ \t\r\n]/;
const ASCII_DIGIT = /[0-9]/;

function isEscaped(src, index) {
  let slashes = 0;
  for (let i = index - 1; i >= 0 && src[i] === "\\"; i -= 1) slashes += 1;
  return slashes % 2 === 1;
}

function hasUnescapedSuffix(line, delim) {
  return line.endsWith(delim) && !isEscaped(line, line.length - delim.length);
}

function findUnescaped(src, start, end, delim) {
  for (let i = start; i + delim.length <= end; i += 1) {
    if (src.startsWith(delim, i) && !isEscaped(src, i)) return i;
  }
  return -1;
}

/** 为构建期 markdown-it 挂载块级/行内/内嵌展示 LaTeX 解析与 KaTeX 渲染规则。 */
function useLatexMath(md) {
  md.block.ruler.before("fence", "math_block", (state, startLine, endLine, silent) => {
    const startPos = state.bMarks[startLine] + state.tShift[startLine];
    const maxPos = state.eMarks[startLine];
    if (state.sCount[startLine] - state.blkIndent >= 4 || startPos + 2 > maxPos) return false;

    const line = state.src.slice(startPos, maxPos);
    let closeDelim = "";
    if (line.startsWith("$$")) closeDelim = "$$";
    else if (line.startsWith("\\[")) closeDelim = "\\]";
    else return false;

    const rest = line.slice(2).trimEnd();
    if (hasUnescapedSuffix(rest, closeDelim)) {
      const inner = rest.slice(0, rest.length - closeDelim.length);
      if (findUnescaped(inner, 0, inner.length, closeDelim) >= 0) return false;
      const tex = inner.trim();
      if (!tex) return false;
      if (silent) return true;
      const token = state.push("math_block", "div", 0);
      token.block = true;
      token.content = tex;
      token.map = [startLine, startLine + 1];
      state.line = startLine + 1;
      return true;
    }

    let nextLine = startLine;
    let found = false;
    const lines = [];
    if (rest.trim()) lines.push(rest);

    while (++nextLine < endLine) {
      const pos = state.bMarks[nextLine] + state.tShift[nextLine];
      const max = state.eMarks[nextLine];
      const cur = state.src.slice(pos, max);
      const trimmed = cur.trimEnd();
      if (hasUnescapedSuffix(trimmed, closeDelim)) {
        const before = trimmed.slice(0, trimmed.length - closeDelim.length);
        if (before.trim()) lines.push(before);
        found = true;
        break;
      }
      lines.push(cur);
    }

    if (!found) return false;
    const tex = lines.join("\n").trim();
    if (!tex) return false;
    if (silent) return true;

    const token = state.push("math_block", "div", 0);
    token.block = true;
    token.content = tex;
    token.map = [startLine, nextLine + 1];
    state.line = nextLine + 1;
    return true;
  }, { alt: ["paragraph", "reference", "blockquote", "list"] });

  md.inline.ruler.before("escape", "math_inline", (state, silent) => {
    const src = state.src;
    const pos = state.pos;
    const max = state.posMax;
    if (pos + 2 > max) return false;

    // \( ... \) 或 \[ ... \]
    if (src[pos] === "\\" && (src[pos + 1] === "(" || src[pos + 1] === "[")) {
      const display = src[pos + 1] === "[";
      const closeDelim = display ? "\\]" : "\\)";
      const closeAt = findUnescaped(src, pos + 2, max, closeDelim);
      if (closeAt < 0) return false;
      const tex = src.slice(pos + 2, closeAt).trim();
      if (!tex) return false;
      if (!silent) {
        const token = state.push(display ? "math_inline_display" : "math_inline", "span", 0);
        token.content = tex;
      }
      state.pos = closeAt + 2;
      return true;
    }

    if (src[pos] !== "$") return false;

    // 段落/列表项内嵌展示公式：$$...$$
    if (src[pos + 1] === "$") {
      const closeAt = findUnescaped(src, pos + 2, max, "$$");
      if (closeAt < 0) return false;
      const tex = src.slice(pos + 2, closeAt).trim();
      if (!tex) return false;
      if (!silent) {
        const token = state.push("math_inline_display", "span", 0);
        token.content = tex;
      }
      state.pos = closeAt + 2;
      return true;
    }

    // 行内公式：$...$（避开金额如 $5 and $10、$5-$10）
    const first = src[pos + 1];
    if (!first || first === "$" || MATH_SPACE.test(first)) return false;

    let closeAt = -1;
    for (let i = pos + 1; i < max; i += 1) {
      if (src[i] === "\\" && i + 1 < max) {
        i += 1;
        continue;
      }
      if (src[i] === "$") {
        if (src[i + 1] === "$") return false;
        const prev = src[i - 1];
        const next = src[i + 1];
        if (prev && !MATH_SPACE.test(prev) && (!next || !ASCII_DIGIT.test(next))) {
          closeAt = i;
          break;
        }
      }
    }
    if (closeAt < 0) return false;
    const tex = src.slice(pos + 1, closeAt).trim();
    if (!tex) return false;
    if (!silent) {
      const token = state.push("math_inline", "span", 0);
      token.content = tex;
    }
    state.pos = closeAt + 1;
    return true;
  });

  md.renderer.rules.math_block = (tokens, index) => {
    const rendered = katex.renderToString(tokens[index].content, { ...KATEX_OPTIONS, displayMode: true });
    return `<div class="post-math-block" data-math="display" data-math-rendered="1">${rendered}</div>\n`;
  };
  md.renderer.rules.math_inline_display = (tokens, index) => {
    const rendered = katex.renderToString(tokens[index].content, { ...KATEX_OPTIONS, displayMode: true });
    return `<span class="post-math post-math-display" data-math="display" data-math-rendered="1">${rendered}</span>`;
  };
  md.renderer.rules.math_inline = (tokens, index) => {
    const rendered = katex.renderToString(tokens[index].content, { ...KATEX_OPTIONS, displayMode: false });
    return `<span class="post-math" data-math="inline" data-math-rendered="1">${rendered}</span>`;
  };
}

const markdown = new MarkdownIt({ html: true });
markdown.use(useLatexMath);
markdown.use(await markdownItShiki({
  themes: {
    light: "github-light",
    dark: "github-dark",
  },
  defaultColor: false,
  langs: ["javascript", "typescript", "json", "bash", "shellscript", "go", "rust", "python", "java", "c", "cpp", "csharp", "css", "html", "xml", "yaml", "toml", "sql", "diff", "dockerfile", "markdown"],
  fallbackLanguage: "text",
  trimEndingNewline: false,
}));

for (const [kind, label] of Object.entries({ note: "提示", tip: "小贴士", warning: "注意", danger: "警告" })) {
  markdown.use(container, kind, {
    render(tokens, index) {
      if (tokens[index].nesting === -1) return "</div>\n";
      const title = tokens[index].info.trim().slice(kind.length).trim() || label;
      return `<div class="post-callout post-callout-${kind}"><div class="post-callout-title">${escapeHtml(title)}</div>\n`;
    },
  });
}

const renderFence = markdown.renderer.rules.fence;
markdown.renderer.rules.fence = (tokens, index, options, env, renderer) => {
  const language = tokens[index].info.trim().split(/\s+/)[0] || "text";
  if (language === "math") {
    const tex = tokens[index].content.trim();
    const rendered = katex.renderToString(tex, { ...KATEX_OPTIONS, displayMode: true });
    return `<div class="post-math-block" data-math="display" data-math-rendered="1">${rendered}</div>\n`;
  }
  const highlighted = renderFence(tokens, index, options, env, renderer);
  return `<div class="post-code"><div class="post-code-bar"><span>${escapeHtml(language)}</span><button type="button" class="post-code-copy" hidden>复制</button></div>${highlighted}</div>\n`;
};
markdown.renderer.rules.table_open = () => '<div class="post-table-wrap" tabindex="0" role="region" aria-label="表格，可横向滚动"><table>\n';
markdown.renderer.rules.table_close = () => '</table></div>\n';

function rewriteImages(tokens, slug) {
  for (const token of tokens) {
    if (token.type === "image") {
      const src = token.attrGet("src");
      if (src && !/^(?:[a-z][a-z\d+.-]*:|\/|#)/i.test(src)) {
        const base = new URL(`https://local.invalid/post-assets/${slug}/`);
        const url = new URL(src, base);
        if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) {
          throw new Error(`${slug}.md 的图片路径必须位于对应的文章图片目录`);
        }
        token.attrSet("src", `__POST_SITE_ROOT__${url.pathname.slice(1)}${url.search}${url.hash}`);
      }
      token.attrSet("loading", "lazy");
    }
    if (token.children) rewriteImages(token.children, slug);
  }
}

export function compilePost(slug, source) {
  const frontMatter = source.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!postSlug.test(slug) || !frontMatter) throw new Error(`${slug}.md 需要使用英文文件名和 YAML front matter`);
  const { title, date, description, tags = [] } = parse(frontMatter[1]) ?? {};
  if (typeof title !== "string" || !title.trim() || typeof description !== "string" || !description.trim()
      || typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)
      || !Array.isArray(tags) || tags.some((tag) => typeof tag !== "string" || !tag.trim())) {
    throw new Error(`${slug}.md 的 title、date、description 或 tags 格式不正确`);
  }
  const env = {};
  const tokens = markdown.parse(source.slice(frontMatter[0].length), env);
  const headings = [];
  const usedIds = new Set();
  for (const [index, token] of tokens.entries()) {
    if (token.type !== "heading_open" || token.level !== 0) continue;
    const label = tokens[index + 1].children.map((child) => {
      if (child.type === "math_inline") return `$${child.content}$`;
      if (child.type === "math_inline_display") return `$$${child.content}$$`;
      return child.content;
    }).join("").trim();
    if (!label) continue;
    const base = label.toLowerCase().trim().replace(/[^\p{L}\p{N}_\-\s]/gu, "").replace(/\s+/g, "-") || "section";
    let id = base;
    for (let suffix = 2; usedIds.has(id); suffix++) id = `${base}-${suffix}`;
    usedIds.add(id);
    token.attrSet("id", id);
    headings.push({ id, label, level: Number(token.tag.slice(1)) });
  }
  rewriteImages(tokens, slug);
  const html = markdown.renderer.render(tokens, markdown.options, env);
  if (!html.trim()) throw new Error(`${slug}.md 缺少正文`);
  return { slug, title: title.trim(), date, description: description.trim(), tags, html, headings, source };
}
