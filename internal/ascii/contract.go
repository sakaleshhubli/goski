// Package ascii converts images to ASCII grids and renders them. The browser
// preview mirrors this package, and both read contract.json.
package ascii

import (
	_ "embed"
	"encoding/json"
	"fmt"
	"image/color"
	"slices"
	"strconv"
)

//go:embed contract.json
var contractJSON []byte

type themeColors struct {
	Paper string `json:"paper"`
	Ink   string `json:"ink"`
}

type contractFile struct {
	Charsets  map[string]string `json:"charsets"`
	Luminance struct {
		R float64 `json:"r"`
		G float64 `json:"g"`
		B float64 `json:"b"`
	} `json:"luminance"`
	Contrast struct {
		Numerator float64 `json:"numerator"`
		Range     float64 `json:"range"`
		Pivot     float64 `json:"pivot"`
		Min       int     `json:"min"`
		Max       int     `json:"max"`
	} `json:"contrast"`
	CellAspect   float64                `json:"cellAspect"`
	AdvanceEm    float64                `json:"advanceEm"`
	LineHeightEm float64                `json:"lineHeightEm"`
	Themes       map[string]themeColors `json:"themes"`
	Limits       struct {
		MinCols        int `json:"minCols"`
		ExportMaxCols  int `json:"exportMaxCols"`
		CustomMaxChars int `json:"customMaxChars"`
	} `json:"limits"`
	Coverage map[string]float64 `json:"coverage"`
}

var contract = func() contractFile {
	var c contractFile
	if err := json.Unmarshal(contractJSON, &c); err != nil {
		panic(fmt.Sprintf("contract.json: %v", err))
	}
	return c
}()

// rankByCoverage returns the unique supported glyphs, least ink first.
func rankByCoverage(chars string) []rune {
	var out []rune
	seen := map[rune]bool{}
	for _, r := range chars {
		if _, ok := contract.Coverage[string(r)]; ok && !seen[r] {
			seen[r] = true
			out = append(out, r)
		}
	}
	slices.SortFunc(out, func(a, b rune) int {
		ca, cb := contract.Coverage[string(a)], contract.Coverage[string(b)]
		switch {
		case ca < cb:
			return -1
		case ca > cb:
			return 1
		}
		return int(a - b)
	})
	return out
}

func hexColor(s string) color.NRGBA {
	n, err := strconv.ParseUint(s[1:], 16, 32)
	if err != nil {
		panic("contract.json: bad color " + s)
	}
	return color.NRGBA{R: uint8(n >> 16), G: uint8(n >> 8), B: uint8(n), A: 255}
}
