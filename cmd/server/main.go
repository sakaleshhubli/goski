// Command server runs goski.
package main

import (
	"context"
	"errors"
	"flag"
	"io/fs"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"goski/internal/api"
	"goski/internal/web"
)

func main() {
	addr := flag.String("addr", "127.0.0.1:8080", "address to listen on; use :8080 to accept outside connections")
	dir := flag.String("dir", "", "serve the web app from this folder instead of the embedded copy (for development)")
	flag.Parse()

	var static fs.FS = web.Dist()
	if *dir != "" {
		static = os.DirFS(*dir)
	}
	srv := &http.Server{
		Addr:              *addr,
		Handler:           api.New(api.Config{Static: static}),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      90 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	go func() {
		<-ctx.Done()
		shutdown, cancel := context.WithTimeout(context.Background(), 35*time.Second)
		defer cancel()
		srv.Shutdown(shutdown)
	}()

	log.Printf("goski is listening on http://%s", *addr)
	if err := srv.ListenAndServe(); !errors.Is(err, http.ErrServerClosed) {
		log.Fatal(err)
	}
}
