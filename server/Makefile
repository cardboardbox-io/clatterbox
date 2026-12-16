VERSION ?= $(shell git describe --tags --always --dirty 2>/dev/null || echo dev)
LDFLAGS := -s -w -X main.version=$(VERSION)
PREFIX  ?= /usr/local

.PHONY: build mac test run install uninstall clean

build:                 ## build for this machine
	go build -trimpath -ldflags "$(LDFLAGS)" -o bin/clatterboxd ./cmd/clatterboxd

mac:                   ## universal macOS binary (Apple silicon + Intel Mac minis)
	GOOS=darwin GOARCH=arm64 go build -trimpath -ldflags "$(LDFLAGS)" -o bin/clatterboxd-darwin-arm64 ./cmd/clatterboxd
	GOOS=darwin GOARCH=amd64 go build -trimpath -ldflags "$(LDFLAGS)" -o bin/clatterboxd-darwin-amd64 ./cmd/clatterboxd
	@if command -v lipo >/dev/null; then \
		lipo -create -output bin/clatterboxd-darwin-universal bin/clatterboxd-darwin-arm64 bin/clatterboxd-darwin-amd64 && \
		echo "bin/clatterboxd-darwin-universal"; fi

test:
	go vet ./...
	go test -race ./...

run: build             ## run in the foreground with data in ./data
	./bin/clatterboxd serve --data ./data

install: build         ## copy to $(PREFIX)/bin and start at boot (asks for your password)
	sudo install -d $(PREFIX)/bin
	sudo install -m 755 bin/clatterboxd $(PREFIX)/bin/clatterboxd
	sudo $(PREFIX)/bin/clatterboxd install

uninstall:
	sudo $(PREFIX)/bin/clatterboxd uninstall
	sudo rm -f $(PREFIX)/bin/clatterboxd

clean:
	rm -rf bin data
