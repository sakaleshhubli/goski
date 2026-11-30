# goski (Go ASCII)

An image to ASCII converter, built in Go. The preview is made in your browser. Exports (TXT, HTML, PNG) are made by a Go server that also serves the web app from a single binary.

## Run it

You need Go 1.24 or newer. The built web app is included, so this works straight away:

    go run ./cmd/server

Then open http://127.0.0.1:8080. To accept connections from other machines, add `-addr :8080`.

To change the front end you also need Node 22 or newer:

    make install   # React, esbuild, Tailwind
    make test      # web build, TypeScript checks against the golden file, Go tests
    make build     # one binary at bin/goski
    make dev       # rebuild on change; reload the page to see edits

`make build` rebuilds `internal/web/dist`, which `go build` embeds. `go build` alone embeds whatever is already there. `make install` creates the `package-lock.json`; commit it.

## Use the API

    curl -F image=@photo.jpg -F 'params={"cols":160}' http://127.0.0.1:8080/api/convert
    curl -F image=@logo.png -F 'params={"cols":200,"theme":"dark","color":true,"scale":2}' \
      'http://127.0.0.1:8080/api/convert?format=png' -o logo-ascii.png

`format` is `txt` (default), `html` or `png`. `GET /api/health` is the health check.

| Param | Values | Default |
|---|---|---|
| `cols` | 20 to 800 | 120 |
| `contrast` | -100 to 100 | 0 |
| `charset` | `standard`, `detailed`, `blocks`, `binary`, `custom` | `standard` |
| `custom` | up to 64 characters: printable ASCII and `░▒▓█▀▄▌▐` | |
| `theme` | `light`, `dark` | `light` |
| `invert`, `color` | `true`, `false` | `false` |
| `scale` | 1 to 4 (PNG only) | 1 |

Limits: 10 MB upload, 40 megapixels input, 16,000 px per PNG edge, 80 megapixels PNG output, 30 s per request, 2 conversions at a time.

The server accepts PNG, JPEG and GIF (first frame). It ignores EXIF orientation on direct API uploads, so rotate phone photos first. The web app handles orientation itself. There is no rate limiting or authentication, so add a proxy before putting it on the public internet.

## How it fits together

| Path | What it holds |
|---|---|
| `internal/ascii/contract.json` | Charsets, luminance weights, contrast formula, cell shape, theme colors. Both sides read it. |
| `web/src/core/convert.ts`, `internal/ascii/convert.go` | The same conversion, written twice. Change them together. |
| `internal/ascii/testdata` | Golden cases that fail if the two drift apart. |
| `internal/api` | Routes, upload checks, middleware. |
| `tools/gen_textures.py` | Draws the grunge backgrounds and grain (needs Pillow and numpy). |
| `web/src/ui/About.tsx` | The text sections on the start page. |
| `tools/gen_assets.py` | Rebuilds fonts, the PNG glyph atlas and glyph ink coverage (needs Pillow and fontTools). |

An export differs slightly from the preview: it starts from a source up to 2048 px (the preview uses 1024 px) and usually has more columns. Opaque images upload as JPEG; images with transparency upload as PNG so empty areas stay empty.

Fonts are under the SIL Open Font License; see `web/src/assets/fonts/NOTICE.txt`.
