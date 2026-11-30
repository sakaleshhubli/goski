package ascii

import (
	"fmt"
	"unicode/utf8"
)

// Options are the conversion and export settings, as sent in the params JSON.
type Options struct {
	Cols     int    `json:"cols"`
	Contrast int    `json:"contrast"`
	Invert   bool   `json:"invert"`
	Color    bool   `json:"color"`
	Charset  string `json:"charset"`
	Custom   string `json:"custom"`
	Theme    string `json:"theme"`
	Scale    int    `json:"scale"`
}

// DefaultOptions is what an empty params object means.
func DefaultOptions() Options {
	return Options{Cols: 120, Charset: "standard", Theme: "light", Scale: 1}
}

// MaxScale is the largest PNG scale factor.
const MaxScale = 4

// Validate returns a message that is safe to show to the caller.
func (o Options) Validate() error {
	l, c := contract.Limits, contract.Contrast
	if o.Cols < l.MinCols || o.Cols > l.ExportMaxCols {
		return fmt.Errorf("cols must be between %d and %d", l.MinCols, l.ExportMaxCols)
	}
	if o.Contrast < c.Min || o.Contrast > c.Max {
		return fmt.Errorf("contrast must be between %d and %d", c.Min, c.Max)
	}
	if _, ok := contract.Themes[o.Theme]; !ok {
		return fmt.Errorf("theme must be light or dark")
	}
	if o.Scale < 1 || o.Scale > MaxScale {
		return fmt.Errorf("scale must be between 1 and %d", MaxScale)
	}
	if utf8.RuneCountInString(o.Custom) > l.CustomMaxChars {
		return fmt.Errorf("custom may have at most %d characters", l.CustomMaxChars)
	}
	_, err := o.Ramp()
	return err
}

// Ramp is the chosen character set, ordered from least to most ink.
func (o Options) Ramp() ([]rune, error) {
	chars, ok := contract.Charsets[o.Charset]
	if o.Charset == "custom" {
		chars, ok = o.Custom, true
	}
	if !ok {
		return nil, fmt.Errorf("charset must be standard, detailed, blocks, binary or custom")
	}
	ramp := rankByCoverage(chars)
	if len(ramp) < 2 {
		return nil, fmt.Errorf("custom needs at least two different supported characters")
	}
	return ramp, nil
}
