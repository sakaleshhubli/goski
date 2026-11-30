package api

import (
	"bytes"
	"encoding/binary"
	"hash/crc32"
	"image"
	"image/png"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"
)

func handler() http.Handler {
	return New(Config{Static: fstest.MapFS{
		"index.html":       {Data: []byte("<!doctype html>app")},
		"assets/app-1.js":  {Data: []byte("js")},
		"assets/a-1.woff2": {Data: []byte("font")},
	}})
}

func do(req *http.Request) *httptest.ResponseRecorder {
	rec := httptest.NewRecorder()
	handler().ServeHTTP(rec, req)
	return rec
}

func upload(query, params string, img []byte) *http.Request {
	var body bytes.Buffer
	w := multipart.NewWriter(&body)
	if params != "" {
		w.WriteField("params", params)
	}
	if img != nil {
		part, _ := w.CreateFormFile("image", "a.png")
		part.Write(img)
	}
	w.Close()
	req := httptest.NewRequest(http.MethodPost, "/api/convert"+query, &body)
	req.Header.Set("Content-Type", w.FormDataContentType())
	return req
}

func pngBytes(w, h int) []byte {
	var b bytes.Buffer
	png.Encode(&b, image.NewGray(image.Rect(0, 0, w, h)))
	return b.Bytes()
}

// bomb is a tiny PNG header that declares a huge image.
func bomb() []byte {
	b := pngBytes(1, 1)
	binary.BigEndian.PutUint32(b[16:], 15000)
	binary.BigEndian.PutUint32(b[20:], 15000)
	binary.BigEndian.PutUint32(b[29:], crc32.ChecksumIEEE(b[12:29]))
	return b
}

func TestConvert(t *testing.T) {
	good := pngBytes(80, 60)
	cases := []struct {
		name   string
		req    *http.Request
		status int
		ctype  string
	}{
		{"default txt", upload("", "", good), 200, "text/plain"},
		{"html", upload("?format=html", `{"cols":40,"theme":"dark"}`, good), 200, "text/html"},
		{"png", upload("?format=png", `{"cols":40,"scale":2,"color":true}`, good), 200, "image/png"},
		{"bad format", upload("?format=svg", "", good), 400, "application/json"},
		{"bad params", upload("", `{"cols":5}`, good), 400, "application/json"},
		{"unknown field", upload("", `{"colums":50}`, good), 400, "application/json"},
		{"no image", upload("", "", nil), 400, "application/json"},
		{"not an image", upload("", "", []byte("hello")), 415, "application/json"},
		{"truncated", upload("", "", good[:50]), 400, "application/json"},
		{"bomb", upload("", "", bomb()), 413, "application/json"},
		{"over 10 MB", upload("", "", make([]byte, 11<<20)), 413, "application/json"},
		{"png too big", upload("?format=png", `{"cols":800,"scale":4}`, good), 422, "application/json"},
		{"too tall", upload("", `{"cols":800}`, pngBytes(2, 4000)), 422, "application/json"},
	}
	for _, c := range cases {
		rec := do(c.req)
		if rec.Code != c.status || !strings.HasPrefix(rec.Header().Get("Content-Type"), c.ctype) {
			t.Errorf("%s: got %d %q %.200s", c.name, rec.Code, rec.Header().Get("Content-Type"), rec.Body.String())
		}
		if rec.Header().Get("X-Request-ID") == "" {
			t.Errorf("%s: no request ID", c.name)
		}
	}
}

func TestRoutes(t *testing.T) {
	get := func(p string) *httptest.ResponseRecorder { return do(httptest.NewRequest(http.MethodGet, p, nil)) }
	if r := get("/api/health"); r.Code != 200 || !strings.Contains(r.Body.String(), "ok") {
		t.Error("health", r.Code)
	}
	for _, p := range []string{"/", "/anything/else", "/index.html"} {
		if r := get(p); r.Code != 200 || r.Body.String() != "<!doctype html>app" {
			t.Error(p, r.Code, r.Body.String())
		}
	}
	if r := get("/assets/app-1.js"); !strings.Contains(r.Header().Get("Cache-Control"), "immutable") {
		t.Error("assets should be immutable")
	}
	if r := get("/assets/gone.js"); r.Code != 404 {
		t.Error("missing asset", r.Code)
	}
	if r := get("/api/nope"); r.Code != 404 {
		t.Error("unknown api", r.Code)
	}
	if r := get("/api/convert"); r.Code != 405 {
		t.Error("GET convert", r.Code)
	}
}

func TestRecoverer(t *testing.T) {
	rec := httptest.NewRecorder()
	recoverer(http.HandlerFunc(func(http.ResponseWriter, *http.Request) { panic("boom") })).
		ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/", nil))
	if rec.Code != 500 {
		t.Fatal(rec.Code)
	}
}
