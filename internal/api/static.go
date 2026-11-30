package api

import (
	"io/fs"
	"net/http"
	"path"
	"strings"
)

// spa serves built files, and index.html for any other path.
func spa(static fs.FS) http.Handler {
	files := http.FileServerFS(static)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet && r.Method != http.MethodHead {
			w.Header().Set("Allow", "GET, HEAD")
			http.Error(w, "method not allowed", http.StatusMethodNotAllowed)
			return
		}
		name := strings.TrimPrefix(path.Clean(r.URL.Path), "/")
		info, err := fs.Stat(static, name)
		isFile := err == nil && !info.IsDir() && name != "index.html"
		switch {
		case isFile:
			if strings.HasPrefix(name, "assets/") && !strings.HasSuffix(name, ".txt") {
				w.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
			}
			if strings.HasSuffix(name, ".woff2") {
				w.Header().Set("Content-Type", "font/woff2")
			}
			if strings.HasSuffix(name, ".webp") {
				w.Header().Set("Content-Type", "image/webp")
			}
			files.ServeHTTP(w, r)
		case strings.HasPrefix(name, "assets/"):
			// A missing asset must not come back as HTML.
			http.NotFound(w, r)
		default:
			index, err := fs.ReadFile(static, "index.html")
			if err != nil {
				http.Error(w, "The web app isn't built. Run: make web", http.StatusServiceUnavailable)
				return
			}
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.Header().Set("Cache-Control", "no-cache")
			w.Write(index)
		}
	})
}
