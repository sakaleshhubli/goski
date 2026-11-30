package ascii

// This file mirrors web/src/core/convert.ts. The golden tests fail if the two
// drift apart. The float64() conversions stop the compiler fusing multiply and
// add on some CPUs, which would change rounding compared with the browser.

import (
	"context"
	"errors"
	"image"
	"image/draw"
	"math"
)

// MaxCells bounds the output grid, which matters for very tall images.
const MaxCells = 800 * 1600

// ErrTooTall means the image would need more rows than the grid allows.
var ErrTooTall = errors.New("this image is too tall for that width; use fewer columns")

// Grid is a converted picture.
type Grid struct {
	Cols, Rows int
	Ramp       []rune
	Glyphs     []uint8 // index into Ramp, row by row
	RGB        []uint8 // three bytes per cell; nil unless color is on
	Theme      string
}

// Rune returns the character at column x, row y.
func (g *Grid) Rune(x, y int) rune { return g.Ramp[g.Glyphs[y*g.Cols+x]] }

// RowsFor is the number of text rows for an image at the given width.
func RowsFor(cols, width, height int) int {
	return max(1, int(math.Floor(float64(cols)*float64(height)/float64(width)*contract.CellAspect+0.5)))
}

func span(i, cells, size int) (int, int) {
	start := i * size / cells
	return start, max(start+1, (i+1)*size/cells)
}

// toNRGBA returns straight-alpha pixels with the origin at zero.
func toNRGBA(img image.Image) *image.NRGBA {
	b := img.Bounds()
	if n, ok := img.(*image.NRGBA); ok && b.Min == (image.Point{}) {
		return n
	}
	if o, ok := img.(interface{ Opaque() bool }); ok && o.Opaque() {
		// Premultiplied and straight alpha are identical for opaque pixels,
		// and drawing into RGBA has fast paths (notably for JPEG).
		rgba := image.NewRGBA(image.Rect(0, 0, b.Dx(), b.Dy()))
		draw.Draw(rgba, rgba.Bounds(), img, b.Min, draw.Src)
		return &image.NRGBA{Pix: rgba.Pix, Stride: rgba.Stride, Rect: rgba.Rect}
	}
	out := image.NewNRGBA(image.Rect(0, 0, b.Dx(), b.Dy()))
	draw.Draw(out, out.Bounds(), img, b.Min, draw.Src)
	return out
}

// Convert turns an image into a grid. Options must already be valid.
func Convert(ctx context.Context, img image.Image, o Options) (*Grid, error) {
	ramp, err := o.Ramp()
	if err != nil {
		return nil, err
	}
	b := img.Bounds()
	width, height := b.Dx(), b.Dy()
	if width < 1 || height < 1 {
		return nil, errors.New("the image is empty")
	}
	cols := o.Cols
	rows := RowsFor(cols, width, height)
	if rows > MaxCells/cols {
		return nil, ErrTooTall
	}
	src := toNRGBA(img)
	paper := hexColor(contract.Themes[o.Theme].Paper)
	pr, pg, pb := int(paper.R), int(paper.G), int(paper.B)
	lum, k := contract.Luminance, contract.Contrast
	c := float64(o.Contrast)
	factor := (k.Numerator * (c + k.Range)) / (k.Range * (k.Numerator - c))

	grid := &Grid{Cols: cols, Rows: rows, Ramp: ramp, Theme: o.Theme, Glyphs: make([]uint8, cols*rows)}
	if o.Color {
		grid.RGB = make([]uint8, cols*rows*3)
	}
	levels := len(ramp)

	for y := range rows {
		if err := ctx.Err(); err != nil {
			return nil, err
		}
		y0, y1 := span(y, rows, height)
		for x := range cols {
			x0, x1 := span(x, cols, width)
			var r, g, bl, alpha int
			for sy := y0; sy < y1; sy++ {
				row := src.Pix[sy*src.Stride+x0*4 : sy*src.Stride+x1*4]
				for i := 0; i < len(row); i += 4 {
					a := int(row[i+3])
					inv := 255 - a
					r += (int(row[i])*a + pr*inv + 127) / 255
					g += (int(row[i+1])*a + pg*inv + 127) / 255
					bl += (int(row[i+2])*a + pb*inv + 127) / 255
					alpha += a
				}
			}
			n := (x1 - x0) * (y1 - y0)
			r, g, bl = (r+n/2)/n, (g+n/2)/n, (bl+n/2)/n

			cell := y*cols + x
			if grid.RGB != nil {
				grid.RGB[cell*3], grid.RGB[cell*3+1], grid.RGB[cell*3+2] = uint8(r), uint8(g), uint8(bl)
			}
			if alpha == 0 {
				continue // bare paper stays blank in both themes
			}
			l := float64(lum.R*float64(r)) + float64(lum.G*float64(g)) + float64(lum.B*float64(bl))
			v := min(1, max(0, (float64(factor*(l-k.Pivot))+k.Pivot)/255))
			density := v
			if o.Theme != "dark" {
				density = 1 - v
			}
			if o.Invert {
				density = 1 - density
			}
			grid.Glyphs[cell] = uint8(min(levels-1, int(math.Floor(density*float64(levels)))))
		}
	}
	return grid, nil
}
