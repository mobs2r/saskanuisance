# Changelog

Versions here are reconstructed from git history. The version in `package.json` is **1.8.12**. Pushing the tag `v1.8.12` is what attaches `Saskanuisance-Setup-1.8.12.exe` to a GitHub Release.

## v1.8.12 — 2026-11-29

Add obituaries and notable events to the guide.

The guide reads public RSS in the background and keeps a saved list, so opening the section uses that list and leaves the receipt unchanged. The new reader (`notices-provider.js`) pulls CBC Saskatchewan, CKOM, the CKOM obituaries feed, Global News Saskatoon, and City of Saskatoon news releases. Items are classed as obituaries, events, or other news, and the section can filter to each. Links stay on those sites' HTTPS hosts.

## v1.8.11 — 2026-11-29

Add a full-screen map menu with a waypoint and a route line.

Open it with M or the Map button, drop a waypoint by click or Enter, and show a gold route with walking, biking, and bus choices. Sounds are synthesized in the app. Routing stays on the cached street graph and the transit planner.

## v1.8.10 — 2026-11-29

Label the map with Saskatoon neighbourhoods.

Show City of Saskatoon neighbourhood names as spaced map labels, drop the unclickable railway-crossing dots, and keep Wi-Fi, washrooms, and off-screen stops off until they are needed.

## v1.8.9 — 2026-11-28

Fit the bitmap ticket to the 448-dot roll.

The fit check was measuring a hidden text box beside each bitmap line, and that box ran past the paper edge. The words stay inside the canvas so only the flat bitmap is measured, and the offscreen render proves the fit.

## v1.8.8 — 2026-11-28

Print the on-screen ticket in a flat bitmap font.

Send the captured ticket again, with every receipt line drawn as hard black-and-white pixels. The YXE wordmark is gone from the top-left field-guide bar.

## v1.8.7 — 2026-11-28

Refresh highway cameras and keep them off the bus path.

The frozen east webcam is gone. Highway Hotline stills are polled every 15 seconds, and a feed is marked stale when its image stops changing or its Last-Modified header is older than a day. One feed can race several views. Metro stays on by default, and the rest of Saskatchewan loads only from All SK.

## v1.8.6 — 2026-11-28

Print receipt text in the printer font.

The ticket had been a screenshot of smooth outline letters. This version sent ESC/POS text in the printer's built-in font, kept the logo as a GS v 0 raster block, and limited the helper to that command set. The on-screen time and date used the same blocky text. v1.8.8 draws those lines as a flat bitmap.

## v1.8.5 — 2026-11-27

Print the captured ticket raster.

`handlePrint` had been sending `compose()`, which included a zero-length line and a nested logo init and cut. `ReceiptPrint.exe` rejected that as an invalid block. The job sends the captured ticket raster, empty text lines are a newline only, and `sendRaster` checks chunk framing before starting the helper.

## v1.8.4 — 2026-11-27

Cut map compositing and idle the bus frame loop.

CSS filters on the tile pane, night and paper tiles, and 18px backdrop blurs were keeping a core busy. Night and paper maps use CARTO tiles, other basemaps dim with one overlay in the dark theme, and the bus loop stops while hidden or when nothing on screen is moving. The visible window uses the default background throttle.

## v1.8.3 — 2026-11-27

Fix the frozen clock and map lag.

Missing ticket-picker elements threw in `renderer.js` before the clock and print handlers started. Those lookups are guarded, internet time is marked stale across suspend until a new sync, and off-screen bus redraws are skipped. The printer is polled every 15 seconds, and a status check does not overlap itself or a print.

CI compiles `ReceiptPrint.exe` from `ReceiptPrint.cs` with `csc` before Windows tests and before the installer. The checked-in helper had still been rejecting the 448-dot framing.
