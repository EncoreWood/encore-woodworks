# Browser-only HEIC import smoke check

This is not the Node codec/pixel test. It uses the same `loadDecoder()` called by
onsite thumbnails, the full-size viewer, and batch HEIC preparation.

## Vite preview

Open `/tests/onsiteHeic.browser.html` in Chrome on the running Vite origin.
It must report PASS. `window.__onsiteHeicSmoke.status` must be `passed`.

## Production bundle

1. Run `npm run test:heic:browser:build`.
2. Run `npm run preview`.
3. Open `/tests/onsiteHeic.browser.html` on that preview origin in Chrome.
4. Require PASS and `window.__onsiteHeicSmoke.production === true`.

This opt-in mode uses the real Vite configuration and emits the actual production
loader plus a content-hashed native `.mjs` asset. Ordinary app builds do not
include the smoke page. The smoke build replaces local `dist`, so run the ordinary
app build again before deployment.

The smoke check verifies native browser module import, initialized WASM memory,
`HeifDecoder` construction, concurrent-load caching, and same-origin asset loading
outside Vite's dependency optimizer. It does not load a photo, authenticate,
contact an app service, use storage, upload, or mutate records.

For the actual private-photo flow, use the Testing Agent on Shop Production:
open an existing room's Onsite Images in Chrome and confirm that both its HEIC
thumbnail and full-size viewer paint successfully. Close and reopen it. Do not
upload, delete, edit, or link photos, or change any pickup/missing records. This
end-to-end check is separate from an import/initialization PASS.
