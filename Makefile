.DEFAULT_GOAL := help
# The integration tests rebuild build/app, which the end-to-end tests run from.
.NOTPARALLEL:

VERSION := $(shell node -p 'require("./package.json").version')
ARCH    := $(shell node -p 'process.arch')
APP     := release/RIMLIGHT-darwin-$(ARCH)/RIMLIGHT.app
DMG     := release/RIMLIGHT-$(VERSION)-$(ARCH).dmg
DEPS    := node_modules/.installed
GAME    := vendor/.fetched
SOURCES := package.json tsconfig.json tsconfig.build.json $(shell find src scripts -type f)

.PHONY: help install fetch start build dist open typecheck test test-e2e test-app check audit clean distclean

help: ## List these commands
	@awk -F ':.*## ' '/^[a-z0-9-]+:.*## / { printf "  make %-11s %s\n", $$1, $$2 }' $(MAKEFILE_LIST)

install: $(DEPS) ## Install the packages and Electron

fetch: $(GAME) ## Download the original game from its author's page

start: $(DEPS) $(GAME) ## Build and play, without packaging
	npm start

build: $(DEPS) $(GAME) ## Compile the app into build/app
	npm run build

dist: $(DMG) ## Package the app and its disk image into release/

open: $(DMG) ## Package if needed, then open the app
	open $(APP)

typecheck: $(DEPS) ## Check the types
	npm run typecheck

test: $(DEPS) $(GAME) ## Run the unit and integration tests
	npm test

test-e2e: $(DEPS) $(GAME) ## Play the built app in real windows
	npm run test:e2e

test-app: $(DMG) ## Play the packaged app in real windows
	RIMLIGHT_APP="$(CURDIR)/$(APP)/Contents/MacOS/RIMLIGHT" npm run test:e2e

check: typecheck test test-e2e ## Run every check on the built app

audit: $(DEPS) ## Look for known vulnerabilities in the packages
	npm audit

clean: ## Delete the build and release folders
	rm -rf build release

distclean: clean ## Also delete the installed packages
	rm -rf node_modules

# Install scripts stay off, so Electron's download has to be started by hand. It
# is verified against the checksums that ship with the package.
$(DEPS): package.json package-lock.json
	npm ci --ignore-scripts --no-fund
	node node_modules/electron/install.js
	touch $@

$(GAME): vendor/rimlight/SHA256SUMS scripts/fetch.ts
	node scripts/fetch.ts
	touch $@

$(DMG): $(DEPS) $(GAME) $(SOURCES)
	npm run dist
