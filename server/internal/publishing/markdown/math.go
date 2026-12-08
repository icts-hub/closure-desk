package markdown

import (
	"bytes"
	"html"
	"strings"

	"github.com/yuin/goldmark"
	"github.com/yuin/goldmark/ast"
	"github.com/yuin/goldmark/parser"
	"github.com/yuin/goldmark/renderer"
	"github.com/yuin/goldmark/text"
	"github.com/yuin/goldmark/util"
)

// KindMathBlock 是块级 LaTeX 数学公式（$$...$$ 或 \[...\]）的 goldmark AST 节点类型。
var KindMathBlock = ast.NewNodeKind("MathBlock")

// KindMathInline 是行内或段落内嵌 LaTeX 数学公式（$...$、$$...$$、\(...\)、\[...\]）的 AST 节点类型。
var KindMathInline = ast.NewNodeKind("MathInline")

// MathBlock 表示独立段落的展示型 LaTeX 公式块。
type MathBlock struct {
	ast.BaseBlock
	Tex    string
	delim  string
	lines  []string
	closed bool
}

// Dump 输出调试用的 AST 节点信息。
func (n *MathBlock) Dump(source []byte, level int) {
	ast.DumpHelper(n, source, level, map[string]string{"Tex": n.Tex}, nil)
}

// Kind 返回块级公式节点类型。
func (n *MathBlock) Kind() ast.NodeKind { return KindMathBlock }

// MathInline 表示行内公式（Display=false）或嵌入段落/列表项内的展示公式（Display=true）。
type MathInline struct {
	ast.BaseInline
	Display bool
	Tex     string
}

// Dump 输出调试用的 AST 节点信息。
func (n *MathInline) Dump(source []byte, level int) {
	mode := "inline"
	if n.Display {
		mode = "display"
	}
	ast.DumpHelper(n, source, level, map[string]string{"Mode": mode, "Tex": n.Tex}, nil)
}

// Kind 返回行内公式节点类型。
func (n *MathInline) Kind() ast.NodeKind { return KindMathInline }

// mathBlockParser 解析独立成块的 $$...$$ 与 \[...\] 公式，避免内部下划线、星号、反斜杠被 Markdown 误处理。
type mathBlockParser struct{}

func (p *mathBlockParser) Trigger() []byte { return []byte{'$', '\\'} }

func (p *mathBlockParser) Open(_ ast.Node, reader text.Reader, _ parser.Context) (ast.Node, parser.State) {
	line, seg := reader.PeekLine()
	indent, pos := util.IndentWidth(line, reader.LineOffset())
	if indent > 3 || pos+1 >= len(line) {
		return nil, parser.NoChildren
	}
	var closeDelim string
	if line[pos] == '$' && line[pos+1] == '$' {
		closeDelim = "$$"
	} else if line[pos] == '\\' && line[pos+1] == '[' {
		closeDelim = `\]`
	} else {
		return nil, parser.NoChildren
	}

	rest := bytes.TrimRight(line[pos+2:], "\r\n")
	trimmedRest := bytes.TrimRight(rest, " \t")

	// 单行块级公式：$$ ... $$ 或 \[ ... \]
	if hasUnescapedSuffix(trimmedRest, closeDelim) {
		inner := trimmedRest[:len(trimmedRest)-len(closeDelim)]
		// 若单行内还存在更早的未转义闭合符（如 "$$a$$ 与 $$b$$"），交给行内解析器逐段处理。
		if indexUnescaped(inner, closeDelim) >= 0 {
			return nil, parser.NoChildren
		}
		tex := strings.TrimSpace(string(inner))
		if tex == "" {
			return nil, parser.NoChildren
		}
		reader.AdvanceToEOL()
		return &MathBlock{Tex: tex, delim: closeDelim, closed: true}, parser.NoChildren
	}

	// 多行块级公式：先确认后续存在闭合定界符，防止误输入单个 $$ 吞掉整篇文章。
	if !hasClosingBlockDelim(reader.Source()[seg.Stop:], closeDelim) {
		return nil, parser.NoChildren
	}
	var lines []string
	if len(bytes.TrimSpace(rest)) > 0 {
		lines = append(lines, string(rest))
	}
	reader.AdvanceToEOL()
	return &MathBlock{delim: closeDelim, lines: lines}, parser.NoChildren
}

func (p *mathBlockParser) Continue(node ast.Node, reader text.Reader, _ parser.Context) parser.State {
	mb := node.(*MathBlock)
	if mb.closed {
		return parser.Close
	}
	line, _ := reader.PeekLine()
	lineNoNL := bytes.TrimRight(line, "\r\n")
	trimmed := bytes.TrimRight(lineNoNL, " \t")
	if hasUnescapedSuffix(trimmed, mb.delim) {
		before := trimmed[:len(trimmed)-len(mb.delim)]
		if len(bytes.TrimSpace(before)) > 0 {
			mb.lines = append(mb.lines, string(before))
		}
		reader.AdvanceToEOL()
		mb.closed = true
		return parser.Close
	}
	mb.lines = append(mb.lines, string(lineNoNL))
	reader.AdvanceToEOL()
	return parser.Continue | parser.NoChildren
}

func (p *mathBlockParser) Close(node ast.Node, _ text.Reader, _ parser.Context) {
	mb := node.(*MathBlock)
	if mb.Tex == "" && len(mb.lines) > 0 {
		mb.Tex = strings.TrimSpace(strings.Join(mb.lines, "\n"))
	}
}

func (p *mathBlockParser) CanInterruptParagraph() bool { return true }
func (p *mathBlockParser) CanAcceptIndentedLine() bool { return true }

// mathInlineParser 解析段落、列表项、标题与表格内的 $...$、$$...$$、\(...\) 与 \[...\] 公式。
type mathInlineParser struct{}

func (p *mathInlineParser) Trigger() []byte { return []byte{'$', '\\'} }

func (p *mathInlineParser) Parse(_ ast.Node, block text.Reader, _ parser.Context) ast.Node {
	line, _ := block.PeekLine()
	if len(line) < 2 {
		return nil
	}
	savedLine, savedSeg := block.Position()

	if line[0] == '\\' {
		if line[1] != '(' && line[1] != '[' {
			return nil
		}
		display := line[1] == '['
		closeDelim := `\)`
		if display {
			closeDelim = `\]`
		}
		block.Advance(2)
		tex, ok := scanDelimitedMath(block, closeDelim, false)
		if !ok {
			block.SetPosition(savedLine, savedSeg)
			return nil
		}
		return &MathInline{Display: display, Tex: tex}
	}

	// 行内嵌入的展示公式：$$...$$（支持跨行，如列表项内的多行公式）
	if line[1] == '$' {
		block.Advance(2)
		tex, ok := scanDelimitedMath(block, "$$", false)
		if !ok {
			block.SetPosition(savedLine, savedSeg)
			return nil
		}
		return &MathInline{Display: true, Tex: tex}
	}

	// 行内公式：$...$，遵循 Pandoc/GitHub 边界规则以避免误匹配金额（如 "$5 and $10"）。
	if isMathSpace(line[1]) {
		return nil
	}
	block.Advance(1)
	tex, ok := scanDelimitedMath(block, "$", true)
	if !ok {
		block.SetPosition(savedLine, savedSeg)
		return nil
	}
	return &MathInline{Display: false, Tex: tex}
}

// scanDelimitedMath 从当前位置向后扫描直到匹配闭合定界符，完整保留内部反斜杠与尖括号。
func scanDelimitedMath(block text.Reader, closeDelim string, singleDollar bool) (string, bool) {
	var buf strings.Builder
	for {
		line, _ := block.PeekLine()
		if line == nil {
			return "", false
		}
		for i := 0; i < len(line); {
			if closeDelim == "$" {
				if line[i] == '\\' && i+1 < len(line) {
					buf.WriteByte(line[i])
					buf.WriteByte(line[i+1])
					i += 2
					continue
				}
				if line[i] == '$' {
					// 遇到 $$ 不是单 $ 闭合符；前导空白或紧跟数字（如 $5-$10）也不闭合。
					nextIsDollar := i+1 < len(line) && line[i+1] == '$'
					nextIsDigit := i+1 < len(line) && line[i+1] >= '0' && line[i+1] <= '9'
					prevByte := lastByte(&buf)
					if !nextIsDollar && !nextIsDigit && prevByte != 0 && !isMathSpace(prevByte) {
						tex := strings.TrimSpace(buf.String())
						if tex != "" {
							block.Advance(i + 1)
							return tex, true
						}
					}
					if nextIsDollar {
						return "", false
					}
				}
				buf.WriteByte(line[i])
				i++
				continue
			}

			// 双字符定界符：$$、\)、\]
			if i+1 < len(line) && line[i] == closeDelim[0] && line[i+1] == closeDelim[1] {
				if !isEscapedInSlice(line, i) {
					tex := strings.TrimSpace(buf.String())
					if tex != "" {
						block.Advance(i + 2)
						return tex, true
					}
					return "", false
				}
			}
			buf.WriteByte(line[i])
			i++
		}
		if singleDollar && buf.Len() == 0 {
			return "", false
		}
		block.AdvanceLine()
	}
}

// mathHTMLRenderer 将公式 AST 渲染为带专用 language-math* 类名的 code/pre 标记，
// 通过现有 bluemonday 白名单后由 decorate() 转换为安全且仅含纯文本的 .post-math 容器。
type mathHTMLRenderer struct{}

func (r *mathHTMLRenderer) RegisterFuncs(reg renderer.NodeRendererFuncRegisterer) {
	reg.Register(KindMathBlock, r.renderBlock)
	reg.Register(KindMathInline, r.renderInline)
}

func (r *mathHTMLRenderer) renderBlock(w util.BufWriter, _ []byte, node ast.Node, entering bool) (ast.WalkStatus, error) {
	if !entering {
		return ast.WalkContinue, nil
	}
	mb := node.(*MathBlock)
	_, _ = w.WriteString(`<pre><code class="language-math">`)
	_, _ = w.WriteString(html.EscapeString(mb.Tex))
	_, _ = w.WriteString("</code></pre>\n")
	return ast.WalkSkipChildren, nil
}

func (r *mathHTMLRenderer) renderInline(w util.BufWriter, _ []byte, node ast.Node, entering bool) (ast.WalkStatus, error) {
	if !entering {
		return ast.WalkContinue, nil
	}
	mi := node.(*MathInline)
	cls := "language-math-inline"
	if mi.Display {
		cls = "language-math-display"
	}
	_, _ = w.WriteString(`<code class="` + cls + `">`)
	_, _ = w.WriteString(html.EscapeString(mi.Tex))
	_, _ = w.WriteString("</code>")
	return ast.WalkSkipChildren, nil
}

// mathExtension 将块级与行内 LaTeX 解析器及渲染器挂载到 goldmark。
type mathExtension struct{}

func (mathExtension) Extend(m goldmark.Markdown) {
	m.Parser().AddOptions(
		parser.WithBlockParsers(util.Prioritized(&mathBlockParser{}, 90)),
		parser.WithInlineParsers(util.Prioritized(&mathInlineParser{}, 50)),
	)
	m.Renderer().AddOptions(
		renderer.WithNodeRenderers(util.Prioritized(&mathHTMLRenderer{}, 100)),
	)
}

func isMathSpace(b byte) bool {
	return b == ' ' || b == '\t' || b == '\r' || b == '\n'
}

func lastByte(buf *strings.Builder) byte {
	s := buf.String()
	if len(s) == 0 {
		return 0
	}
	return s[len(s)-1]
}

func isEscapedInSlice(b []byte, idx int) bool {
	slashes := 0
	for j := idx - 1; j >= 0 && b[j] == '\\'; j-- {
		slashes++
	}
	return slashes%2 == 1
}

func hasUnescapedSuffix(b []byte, delim string) bool {
	if len(b) < len(delim) || string(b[len(b)-len(delim):]) != delim {
		return false
	}
	return !isEscapedInSlice(b, len(b)-len(delim))
}

func indexUnescaped(b []byte, delim string) int {
	for i := 0; i+len(delim) <= len(b); i++ {
		if string(b[i:i+len(delim)]) == delim && !isEscapedInSlice(b, i) {
			return i
		}
	}
	return -1
}

func hasClosingBlockDelim(rest []byte, delim string) bool {
	for len(rest) > 0 {
		var line []byte
		if nl := bytes.IndexByte(rest, '\n'); nl >= 0 {
			line = rest[:nl]
			rest = rest[nl+1:]
		} else {
			line = rest
			rest = nil
		}
		trimmed := bytes.TrimRight(line, " \t\r")
		if hasUnescapedSuffix(trimmed, delim) {
			return true
		}
	}
	return false
}
