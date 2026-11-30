package ascii

import (
	"bytes"
	"context"
	_ "embed"
	"encoding/json"
	"errors"
	"fmt"
	"image"
	"image/color"
	"image/draw"
	"image/png"
	"io"
	"math"
	"sync"
)

// The atlas holds IBM Plex Mono glyphs pre-drawn by tools/gen_assets.py, so
// PNG export needs only the standard library.
//
//go:embed assets/atlas.png
var atlasPNG []byte

//go:embed assets/atlas.json
var atlasJSON []byte

// PNG limits. Keep in step with web/src/ui/ExportDialog.tsx.
const (
	pngCellW     = 10
	pngCellH     = 20
	PNGMaxEdge   = 16000
	PNGMaxPixels = 80_000_000
)

// ErrPNGTooLarge means the requested columns and scale exceed the PNG limits.
var ErrPNGTooLarge = errors.New("that PNG would be too large; lower the scale or the columns")

type atlasData struct {
	img                  *image.Gray
	cellW, cellH, perRow int
	index                map[rune]int
}

var loadAtlas = sync.OnceValues(func() (*atlasData, error) {
	var meta struct {
		CellW, CellH, PerRow int
		Glyphs               string
	}
	if err := json.Unmarshal(atlasJSON, &meta); err != nil {
		return nil, fmt.Errorf("atlas.json: %w", err)
	}
	img, err := png.Decode(bytes.NewReader(atlasPNG))
	if err != nil {
		return nil, fmt.Errorf("atlas.png: %w", err)
	}
	gray := image.NewGray(img.Bounds())
	draw.Draw(gray, gray.Bounds(), img, img.Bounds().Min, draw.Src)
	a := &atlasData{img: gray, cellW: meta.CellW, cellH: meta.CellH, perRow: meta.PerRow, index: map[rune]int{}}
	for i, r := range []rune(meta.Glyphs) {
		a.index[r] = i
	}
	return a, nil
})

// mask area-averages one atlas cell down to w by h.
func (a *atlasData) mask(r rune, w, h int) []uint8 {
	i := a.index[r]
	ox, oy := (i%a.perRow)*a.cellW, (i/a.perRow)*a.cellH
	fx, fy := float64(a.cellW)/float64(w), float64(a.cellH)/float64(h)
	out := make([]uint8, w*h)
	for y := range h {
		y0, y1 := float64(y)*fy, float64(y+1)*fy
		for x := range w {
			x0, x1 := float64(x)*fx, float64(x+1)*fx
			var sum float64
			for sy := int(y0); float64(sy) < y1 && sy < a.cellH; sy++ {
				hy := min(y1, float64(sy+1)) - max(y0, float64(sy))
				for sx := int(x0); float64(sx) < x1 && sx < a.cellW; sx++ {
					wx := min(x1, float64(sx+1)) - max(x0, float64(sx))
					sum += float64(a.img.Pix[(oy+sy)*a.img.Stride+ox+sx]) * wx * hy
				}
			}
			out[y*w+x] = uint8(min(255, math.Round(sum/(fx*fy))))
		}
	}
	return out
}

// PNGSize is the pixel size of a rendered grid, or an error if over the limits.
func PNGSize(cols, rows, scale int) (int, int, error) {
	w, h := cols*pngCellW*scale, rows*pngCellH*scale
	if w > PNGMaxEdge || h > PNGMaxEdge || w*h > PNGMaxPixels {
		return 0, 0, ErrPNGTooLarge
	}
	return w, h, nil
}

func mix(from, to uint8, t uint8) uint8 {
	return uint8((int(from)*(255-int(t)) + int(to)*int(t) + 127) / 255)
}

// RenderImage draws the grid. One-color output is paletted (one byte per
// pixel); color output is RGBA.
func RenderImage(ctx context.Context, g *Grid, scale int) (image.Image, error) {
	width, height, err := PNGSize(g.Cols, g.Rows, scale)
	if err != nil {
		return nil, err
	}
	atlas, err := loadAtlas()
	if err != nil {
		return nil, err
	}
	cw, ch := pngCellW*scale, pngCellH*scale
	paper, ink := hexColor(contract.Themes[g.Theme].Paper), hexColor(contract.Themes[g.Theme].Ink)
	// One mask per character, built once.
	masks := make([][]uint8, len(g.Ramp))
	for i, r := range g.Ramp {
		masks[i] = atlas.mask(r, cw, ch)
	}
	bounds := image.Rect(0, 0, width, height)

	if g.RGB == nil {
		palette := make(color.Palette, 256)
		for t := range 256 {
			palette[t] = color.NRGBA{mix(paper.R, ink.R, uint8(t)), mix(paper.G, ink.G, uint8(t)), mix(paper.B, ink.B, uint8(t)), 255}
		}
		img := image.NewPaletted(bounds, palette)
		for y := range g.Rows {
			if err := ctx.Err(); err != nil {
				return nil, err
			}
			for x := range g.Cols {
				m := masks[g.Glyphs[y*g.Cols+x]]
				for my := range ch {
					copy(img.Pix[(y*ch+my)*img.Stride+x*cw:], m[my*cw:(my+1)*cw])
				}
			}
		}
		return img, nil
	}

	img := image.NewRGBA(bounds)
	for y := range g.Rows {
		if err := ctx.Err(); err != nil {
			return nil, err
		}
		for x := range g.Cols {
			cell := y*g.Cols + x
			m := masks[g.Glyphs[cell]]
			r, gr, b := g.RGB[cell*3], g.RGB[cell*3+1], g.RGB[cell*3+2]
			for my := range ch {
				o := (y*ch+my)*img.Stride + x*cw*4
				for _, t := range m[my*cw : (my+1)*cw] {
					img.Pix[o], img.Pix[o+1], img.Pix[o+2], img.Pix[o+3] = mix(paper.R, r, t), mix(paper.G, gr, t), mix(paper.B, b, t), 255
					o += 4
				}
			}
		}
	}
	return img, nil
}

// WritePNG renders the grid and encodes it.
func WritePNG(ctx context.Context, w io.Writer, g *Grid, scale int) error {
	img, err := RenderImage(ctx, g, scale)
	if err != nil {
		return err
	}
	enc := png.Encoder{CompressionLevel: png.BestSpeed}
	return enc.Encode(w, img)
}
