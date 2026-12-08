/**
 * 纯文本 LaTeX 定界符扫描器（零 DOM 依赖，供浏览器端 KaTeX 渲染器、构建期校验与单元测试共用）。
 * 支持：
 * - 展示公式：$$...$$、\[...\]（允许跨行与嵌入列表项/段落中）
 * - 行内公式：$...$、\(...\)（$...$ 遵循 Pandoc/GitHub 边界规则，避免误伤金额与代码）
 */

export const KATEX_OPTIONS = {
  throwOnError: false,
  strict: false,
  trust: false,
};

const MATH_SPACE = /[ \t\r\n]/;
const ASCII_DIGIT = /[0-9]/;

function isEscaped(text, index) {
  let slashes = 0;
  for (let i = index - 1; i >= 0 && text[i] === "\\"; i -= 1) {
    slashes += 1;
  }
  return slashes % 2 === 1;
}

/** 快速判断纯文本是否可能包含 LaTeX 定界符，无公式时跳过后续扫描与 KaTeX 懒加载。 */
export function hasMathDelimiters(text) {
  if (!text) return false;
  return text.includes("$") || text.includes("\\(") || text.includes("\\[");
}

function findDoubleClosing(text, start, delim) {
  for (let i = start; i + 1 < text.length; i += 1) {
    if (text[i] === delim[0] && text[i + 1] === delim[1] && !isEscaped(text, i)) {
      return i;
    }
  }
  return -1;
}

function findSingleDollarClosing(text, start) {
  for (let i = start; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === "\\" && i + 1 < text.length) {
      i += 1;
      continue;
    }
    // 行内 $...$ 不跨越空行，防止正文某处孤立美元符号吞掉大段内容。
    if (ch === "\n") {
      let j = i + 1;
      while (j < text.length && (text[j] === " " || text[j] === "\t" || text[j] === "\r")) j += 1;
      if (j < text.length && text[j] === "\n") return -1;
      continue;
    }
    if (ch === "$") {
      if (text[i + 1] === "$") return -1;
      const prev = text[i - 1];
      const next = text[i + 1];
      if (prev && !MATH_SPACE.test(prev) && (!next || !ASCII_DIGIT.test(next))) {
        return i;
      }
    }
  }
  return -1;
}

/**
 * 将纯文本切分为普通文本、行内公式与展示公式片段序列。
 * 返回值始终保持字符完整无丢失；未闭合或不符合边界条件的定界符原样保留为 text。
 */
export function splitMathSegments(text) {
  if (!text || !hasMathDelimiters(text)) {
    return text ? [{ type: "text", value: text }] : [];
  }

  const segments = [];
  let cursor = 0;
  let plainStart = 0;

  const pushPlain = (end) => {
    if (end > plainStart) {
      const chunk = text.slice(plainStart, end);
      const last = segments[segments.length - 1];
      if (last && last.type === "text") last.value += chunk;
      else segments.push({ type: "text", value: chunk });
    }
  };

  while (cursor < text.length) {
    const ch = text[cursor];

    // 转义 \$ 不开启公式，按原样跳过。
    if (ch === "\\" && text[cursor + 1] === "$") {
      cursor += 2;
      continue;
    }

    // \( ... \) 或 \[ ... \]
    if (ch === "\\" && (text[cursor + 1] === "(" || text[cursor + 1] === "[") && !isEscaped(text, cursor)) {
      const display = text[cursor + 1] === "[";
      const closeDelim = display ? "\\]" : "\\)";
      const closeAt = findDoubleClosing(text, cursor + 2, closeDelim);
      if (closeAt >= 0) {
        const tex = text.slice(cursor + 2, closeAt).trim();
        if (tex) {
          pushPlain(cursor);
          segments.push({ type: display ? "display" : "inline", value: tex });
          cursor = closeAt + 2;
          plainStart = cursor;
          continue;
        }
      }
      cursor += 2;
      continue;
    }

    // $$ ... $$ 展示公式（允许嵌入段落、列表项并跨行）
    if (ch === "$" && text[cursor + 1] === "$" && !isEscaped(text, cursor)) {
      const closeAt = findDoubleClosing(text, cursor + 2, "$$");
      if (closeAt >= 0) {
        const tex = text.slice(cursor + 2, closeAt).trim();
        if (tex) {
          pushPlain(cursor);
          segments.push({ type: "display", value: tex });
          cursor = closeAt + 2;
          plainStart = cursor;
          continue;
        }
      }
      cursor += 2;
      continue;
    }

    // $ ... $ 行内公式
    if (ch === "$" && !isEscaped(text, cursor)) {
      const next = text[cursor + 1];
      if (next && next !== "$" && !MATH_SPACE.test(next)) {
        const closeAt = findSingleDollarClosing(text, cursor + 1);
        if (closeAt >= 0) {
          const tex = text.slice(cursor + 1, closeAt).trim();
          if (tex) {
            pushPlain(cursor);
            segments.push({ type: "inline", value: tex });
            cursor = closeAt + 1;
            plainStart = cursor;
            continue;
          }
        }
      }
      cursor += 1;
      continue;
    }

    cursor += 1;
  }

  pushPlain(text.length);
  return segments;
}
