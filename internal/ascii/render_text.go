package ascii

import (
	"bufio"
	"io"
	"strings"
)

// WriteText writes plain text with trailing spaces trimmed.
func WriteText(w io.Writer, g *Grid) error {
	bw := bufio.NewWriter(w)
	var line strings.Builder
	for y := range g.Rows {
		line.Reset()
		for x := range g.Cols {
			line.WriteRune(g.Rune(x, y))
		}
		bw.WriteString(strings.TrimRight(line.String(), " "))
		bw.WriteByte('\n')
	}
	return bw.Flush()
}
