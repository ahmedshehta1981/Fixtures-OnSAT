# Fixtures OnSAT v0.9 Preview

This folder is an isolated experiment. It does not replace the root stable application.

- Stable app: https://ahmedshehta1981.github.io/Fixtures-OnSAT/
- Preview app: https://ahmedshehta1981.github.io/Fixtures-OnSAT/preview-v09/

The preview uses its own HTML entrypoint, JavaScript asset, manifest, and service worker scope. The stable root keeps using app-v081.js and sw-v081.js.

The preview intentionally shares the same IndexedDB preference store as the stable app so existing favorites, satellites, and hidden-channel pairs are available. The daily competition visibility property is additive and date-scoped. No existing settings are deleted or reset.
