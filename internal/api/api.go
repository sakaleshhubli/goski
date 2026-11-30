// Package api serves the conversion endpoint and the embedded web app.
package api

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"image"
	_ "image/gif"
	_ "image/jpeg"
	_ "image/png"
	"io"
	"io/fs"
	"net/http"
	"strings"
	"time"

	"goski/internal/ascii"
)

const (
	maxBody        = 10 << 20
	maxInputPixels = 40_000_000
	maxInputEdge   = 20_000
)

// Config holds the server's adjustable limits.
type Config struct {
	Static      fs.FS
	Timeout     time.Duration
	Concurrency int
}

type server struct {
	slots chan struct{}
}

// New builds the full handler: API routes, static files and middleware.
func New(cfg Config) http.Handler {
	if cfg.Timeout <= 0 {
		cfg.Timeout = 30 * time.Second
	}
	if cfg.Concurrency <= 0 {
		cfg.Concurrency = 2
	}
	s := &server{slots: make(chan struct{}, cfg.Concurrency)}

	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/health", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		io.WriteString(w, `{"status":"ok"}`+"\n")
	})
	mux.Handle("POST /api/convert", http.TimeoutHandler(http.HandlerFunc(s.convert), cfg.Timeout,
		`{"error":"The conversion took too long. Use fewer columns or a smaller image."}`))
	mux.HandleFunc("/api/convert", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Allow", http.MethodPost)
		writeError(w, http.StatusMethodNotAllowed, "Use POST.")
	})
	mux.HandleFunc("/api/", func(w http.ResponseWriter, _ *http.Request) {
		writeError(w, http.StatusNotFound, "There is no such endpoint.")
	})
	mux.Handle("/", spa(cfg.Static))

	return requestID(recoverer(mux))
}

func writeError(w http.ResponseWriter, status int, message string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(map[string]string{"error": message})
}

func (s *server) convert(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, maxBody)
	// The whole body fits in memory, so nothing spills to temporary files.
	if err := r.ParseMultipartForm(maxBody); err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			writeError(w, http.StatusRequestEntityTooLarge, "The upload is over 10 MB.")
			return
		}
		writeError(w, http.StatusBadRequest, "Send a multipart form with an image field.")
		return
	}
	defer r.MultipartForm.RemoveAll()

	format := r.FormValue("format")
	if format == "" {
		format = "txt"
	}
	if format != "txt" && format != "png" && format != "html" {
		writeError(w, http.StatusBadRequest, "format must be txt, png or html")
		return
	}

	opts := ascii.DefaultOptions()
	if raw := r.FormValue("params"); raw != "" {
		dec := json.NewDecoder(strings.NewReader(raw))
		dec.DisallowUnknownFields()
		if err := dec.Decode(&opts); err != nil {
			writeError(w, http.StatusBadRequest, "params must be a JSON object with known fields.")
			return
		}
	}
	if err := opts.Validate(); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	file, _, err := r.FormFile("image")
	if err != nil {
		writeError(w, http.StatusBadRequest, "The image field is missing.")
		return
	}
	defer file.Close()

	// Wait for a slot before doing any expensive work.
	select {
	case s.slots <- struct{}{}:
		defer func() { <-s.slots }()
	case <-r.Context().Done():
		writeError(w, http.StatusServiceUnavailable, "The server is busy. Try again shortly.")
		return
	}

	// Check the declared size first, to reject decompression bombs.
	header, _, err := image.DecodeConfig(file)
	if err != nil {
		writeError(w, http.StatusUnsupportedMediaType, "The server accepts PNG, JPEG and GIF images.")
		return
	}
	if header.Width < 1 || header.Height < 1 || header.Width > maxInputEdge || header.Height > maxInputEdge ||
		int64(header.Width)*int64(header.Height) > maxInputPixels {
		writeError(w, http.StatusRequestEntityTooLarge, "The image has too many pixels. The limit is 40 megapixels.")
		return
	}
	if format == "png" {
		if _, _, err := ascii.PNGSize(opts.Cols, ascii.RowsFor(opts.Cols, header.Width, header.Height), opts.Scale); err != nil {
			writeError(w, http.StatusUnprocessableEntity, err.Error())
			return
		}
	}
	if _, err := file.Seek(0, io.SeekStart); err != nil {
		writeError(w, http.StatusInternalServerError, "The upload couldn't be read.")
		return
	}
	img, _, err := image.Decode(file)
	if err != nil {
		writeError(w, http.StatusBadRequest, "The image is damaged and couldn't be decoded.")
		return
	}

	grid, err := ascii.Convert(r.Context(), img, opts)
	if err != nil {
		writeConvertError(w, err)
		return
	}
	var out bytes.Buffer
	var contentType string
	switch format {
	case "txt":
		contentType, err = "text/plain; charset=utf-8", ascii.WriteText(&out, grid)
	case "html":
		contentType, err = "text/html; charset=utf-8", ascii.WriteHTML(r.Context(), &out, grid)
	case "png":
		contentType, err = "image/png", ascii.WritePNG(r.Context(), &out, grid, opts.Scale)
	}
	if err != nil {
		writeConvertError(w, err)
		return
	}
	w.Header().Set("Content-Type", contentType)
	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="goski.%s"`, format))
	w.Write(out.Bytes())
}

func writeConvertError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, ascii.ErrTooTall), errors.Is(err, ascii.ErrPNGTooLarge):
		writeError(w, http.StatusUnprocessableEntity, err.Error())
	case errors.Is(err, context.DeadlineExceeded), errors.Is(err, context.Canceled):
		writeError(w, http.StatusServiceUnavailable, "The conversion was stopped before it finished.")
	default:
		writeError(w, http.StatusInternalServerError, "The conversion failed.")
	}
}
