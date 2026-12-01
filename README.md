# Fixtures OnSAT Local

A personal, local-first PWA for the public Fixtures OnSAT Blogger site.

## What it does

- Arabic RTL interface for today's matches and satellite channel listings.
- Reads the Blogger posts feed using JSONP, and downloads daily fixture/satellite HTML pages through the public AllOrigins CORS proxy because the browser cannot read Blogger HTML cross-origin directly.
- Includes fallback channel snapshots for Eutelsat 9°E (14 channels), Eutelsat 16°E (85), Badr 26°E (57), and Hispasat 30°W (32). These copies may be older; live Blogger pages take precedence.
- Parses the three daily match pages and eight satellite pages.
- Displays channel information as `Channel: Satellite (Frequency Polarization SymbolRate)`.
- Per-device preferences stored in IndexedDB (localStorage fallback): favorite teams, favorite satellites, hidden satellite/channel pairs, and favorites-only filtering.
- Bulk favorite-team entry, one team per line.
- Export/import settings as JSON for manual transfer between devices.
- Caches the app shell and last successfully loaded data locally.

## Diagnostics

Open **About → Test data source** to inspect which Blogger pages matched, the number of parsed fixtures, matched match-detail posts, channel totals, and whether each satellite used live data or the bundled fallback.

## External proxy dependency

The PWA uses `proxy.cors.dev` first, with `api.allorigins.win` as a fallback, to retrieve HTML pages. It is a third-party community service, not an app server or storage backend. Availability is best-effort and can be intermittent; it has no service-level guarantee. Personal preferences remain local on each device.

## No backend

There is no app server, cloud database, Telegram process, or always-on computer. GitHub Pages serves only static files. Each device stores its own preferences and cache in its browser storage. Internet access is required to refresh public Blogger data; the most recent successful data is retained for offline viewing.

## Deploy on GitHub Pages

1. In the repository, open **Settings → Pages**.
2. Under **Build and deployment**, select **Deploy from a branch**.
3. Choose branch `main` and folder `/ (root)`, then Save.
4. Wait for GitHub Pages to publish the site. The app URL should be `https://ahmedshehta1981.github.io/Fixtures-OnSAT/`.

## Install

- iPhone/iPad: open the HTTPS URL in Safari → Share → Add to Home Screen → Add.
- Huawei/Android: open the HTTPS URL in Chrome → menu → Install app / Add to Home screen.

## Validation status

Static JavaScript syntax and bundle checks can be run locally. Live Blogger JSONP access, the actual Blogger feed markup, and installation on real iOS/Huawei devices still require a browser/device test. This prototype is not yet a proven replacement for the Telegram bot.


## Stable main entry

The repository root (`/`) is kept on the verified v0.8.1 build. Experimental v0.9 UI work must be published under a separate preview path and must not replace the root application until its browser/device tests pass.
