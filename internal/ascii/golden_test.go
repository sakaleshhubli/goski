package ascii

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"image/png"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

type goldenCase struct {
	Image   string
	Options Options
	Ramp    string
	Rows    int
	Glyphs  string
	RGB     string `json:"rgb"`
}

// Parity target: visually identical. At least 99% of cells must be within one
// step of the browser's glyph, and color channels within two levels.
func TestGoldenParityWithBrowserCore(t *testing.T) {
	raw, err := os.ReadFile("testdata/golden.json")
	if err != nil {
		t.Fatal(err)
	}
	var cases []goldenCase
	if err := json.Unmarshal(raw, &cases); err != nil {
		t.Fatal(err)
	}
	if len(cases) == 0 {
		t.Fatal("no golden cases")
	}
	exact := 0
	for i, c := range cases {
		f, err := os.Open(filepath.Join("testdata", c.Image))
		if err != nil {
			t.Fatal(err)
		}
		img, err := png.Decode(f)
		f.Close()
		if err != nil {
			t.Fatal(err)
		}
		c.Options.Scale = 1
		grid, err := Convert(context.Background(), img, c.Options)
		if err != nil {
			t.Fatalf("case %d: %v", i, err)
		}
		if grid.Rows != c.Rows || string(grid.Ramp) != c.Ramp {
			t.Fatalf("case %d: rows/ramp = %d %q, want %d %q", i, grid.Rows, string(grid.Ramp), c.Rows, c.Ramp)
		}
		want, _ := base64.StdEncoding.DecodeString(c.Glyphs)
		if len(want) != len(grid.Glyphs) {
			t.Fatalf("case %d: size mismatch", i)
		}
		close := 0
		for j := range want {
			if d := int(want[j]) - int(grid.Glyphs[j]); d >= -1 && d <= 1 {
				close++
			}
		}
		if float64(close) < 0.99*float64(len(want)) {
			t.Errorf("case %d (%s %+v): only %d/%d cells match", i, c.Image, c.Options, close, len(want))
		}
		wantRGB, _ := base64.StdEncoding.DecodeString(c.RGB)
		if len(wantRGB) != len(grid.RGB) {
			t.Fatalf("case %d: color size %d, want %d", i, len(grid.RGB), len(wantRGB))
		}
		for j := range wantRGB {
			if d := int(wantRGB[j]) - int(grid.RGB[j]); d < -2 || d > 2 {
				t.Fatalf("case %d: color byte %d differs by %d", i, j, d)
			}
		}
		if bytes.Equal(want, grid.Glyphs) && bytes.Equal(wantRGB, grid.RGB) {
			exact++
		}
	}
	t.Logf("%d of %d cases are byte-identical", exact, len(cases))
}

func sample(t *testing.T, o Options) *Grid {
	t.Helper()
	f, err := os.Open("testdata/shapes.png")
	if err != nil {
		t.Fatal(err)
	}
	defer f.Close()
	img, err := png.Decode(f)
	if err != nil {
		t.Fatal(err)
	}
	g, err := Convert(context.Background(), img, o)
	if err != nil {
		t.Fatal(err)
	}
	return g
}

func TestExporters(t *testing.T) {
	o := DefaultOptions()
	o.Cols, o.Color = 40, true
	g := sample(t, o)
	ctx := context.Background()

	var txt, htm bytes.Buffer
	if err := WriteText(&txt, g); err != nil {
		t.Fatal(err)
	}
	lines := strings.Split(strings.TrimSuffix(txt.String(), "\n"), "\n")
	if len(lines) != g.Rows {
		t.Fatalf("txt has %d lines, want %d", len(lines), g.Rows)
	}
	for _, l := range lines {
		if strings.HasSuffix(l, " ") {
			t.Fatalf("trailing space in %q", l)
		}
	}
	if err := WriteHTML(ctx, &htm, g); err != nil {
		t.Fatal(err)
	}
	page := htm.String()
	if strings.Count(page, "<span") != strings.Count(page, "</span>") || !strings.Contains(page, "data:font/woff2;base64,") {
		t.Fatal("html is malformed or not self-contained")
	}

	for scale := 1; scale <= MaxScale; scale++ {
		for _, color := range []bool{false, true} {
			o.Color = color
			var out bytes.Buffer
			if err := WritePNG(ctx, &out, sample(t, o), scale); err != nil {
				t.Fatal(err)
			}
			cfg, err := png.DecodeConfig(&out)
			if err != nil || cfg.Width != 400*scale || cfg.Height != g.Rows*20*scale {
				t.Fatalf("png scale %d: %v %+v", scale, err, cfg)
			}
		}
	}
}

func TestEverySupportedGlyphIsInTheAtlas(t *testing.T) {
	a, err := loadAtlas()
	if err != nil {
		t.Fatal(err)
	}
	for s := range contract.Coverage {
		if _, ok := a.index[[]rune(s)[0]]; !ok {
			t.Errorf("%q is missing from the atlas", s)
		}
	}
}

func TestLimits(t *testing.T) {
	if _, _, err := PNGSize(800, 400, 4); err != ErrPNGTooLarge {
		t.Fatalf("want ErrPNGTooLarge, got %v", err)
	}
	for _, bad := range []func(*Options){
		func(o *Options) { o.Cols = 801 },
		func(o *Options) { o.Contrast = 101 },
		func(o *Options) { o.Theme = "sepia" },
		func(o *Options) { o.Scale = 9 },
		func(o *Options) { o.Charset, o.Custom = "custom", "aaa" },
	} {
		o := DefaultOptions()
		bad(&o)
		if o.Validate() == nil {
			t.Errorf("expected %+v to be rejected", o)
		}
	}
}
