.PHONY: install web build run dev test golden clean

install:
	cd web && npm install

web:
	cd web && node build.mjs

build: web
	go build -trimpath -ldflags="-s -w" -o bin/goski ./cmd/server

run: build
	./bin/goski

# Rebuilds the web app on change and serves it from disk. Reload the page to see edits.
dev: web
	(cd web && node build.mjs --watch) & trap "kill $$!" EXIT; sleep 2; go run ./cmd/server -dir internal/web/dist

test: web
	cd web && node test/run.mjs
	go test ./...

# Run only after an intended change to the conversion. Then run make test.
golden:
	cd web && node test/run.mjs --update

clean:
	rm -rf bin
