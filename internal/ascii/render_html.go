package ascii

import (
	"bufio"
	"context"
	_ "embed"
	"encoding/base64"
	"fmt"
	"html"
	"io"
)

//go:embed assets/plex-mono.woff2
var plexWOFF2 []byte

// quantize keeps five bits per channel, which looks the same and lets far more
// neighboring cells share one span.
func quantize(v uint8) uint8 { return v&0xF8 | v>>5 }

// WriteHTML writes one self-contained page with the theme and font baked in.
func WriteHTML(ctx context.Context, w io.Writer, g *Grid) error {
	theme := contract.Themes[g.Theme]
	bw := bufio.NewWriter(w)
	fmt.Fprintf(bw, `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ASCII art made with goski</title>
<style>
@font-face{font-family:"goski mono";src:url(data:font/woff2;base64,%s) format("woff2")}
body{margin:0;padding:24px;background:%s;color:%s}
pre{display:table;margin:0 auto;font:10px/%g "goski mono",monospace;font-variant-ligatures:none}
</style>
</head>
<body>
<pre role="img" aria-label="ASCII art, %d by %d characters">`,
		base64.StdEncoding.EncodeToString(plexWOFF2), theme.Paper, theme.Ink, contract.LineHeightEm, g.Cols, g.Rows)

	for y := range g.Rows {
		if err := ctx.Err(); err != nil {
			return err
		}
		open := false
		var current [3]uint8
		for x := range g.Cols {
			ch := g.Rune(x, y)
			// A space has no color, so it never needs to break a run.
			if g.RGB != nil && ch != ' ' {
				i := (y*g.Cols + x) * 3
				c := [3]uint8{quantize(g.RGB[i]), quantize(g.RGB[i+1]), quantize(g.RGB[i+2])}
				if !open || c != current {
					if open {
						bw.WriteString("</span>")
					}
					fmt.Fprintf(bw, `<span style="color:#%02x%02x%02x">`, c[0], c[1], c[2])
					open, current = true, c
				}
			}
			bw.WriteString(html.EscapeString(string(ch)))
		}
		if open {
			bw.WriteString("</span>")
		}
		bw.WriteByte('\n')
	}
	bw.WriteString("</pre>\n</body>\n</html>\n")
	return bw.Flush()
}
