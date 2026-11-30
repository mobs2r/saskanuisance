# Saskanuisance

Saskanuisance is the YXE Field Guide: a Windows desktop app for getting around Saskatoon. It is version 1.8.12, built with Electron 45, and packaged with electron-builder as an NSIS installer for 64-bit Windows.

Alyx makes it at Illicit Interactive Corporation in Saskatoon, Saskatchewan. The copy in the app lists business mail at [biz@illicit.page](mailto:biz@illicit.page) and the office at 310 Wall Street, Saskatoon, Saskatchewan, S7K 1N7. Source and installers live at [github.com/mobs2r/saskanuisance](https://github.com/mobs2r/saskanuisance).

## Features

- **Transit.** Live Saskatoon Transit vehicles, trip updates, and alerts, plus the published GTFS schedule. Search a bus, route, or stop, follow a bus on the map, and read upcoming departures. While you follow a bus, Voice can speak the stop you are arriving at.
- **ECCC weather.** Current conditions and the short forecast for Saskatoon from Environment and Climate Change Canada (citypage item `sk-40`).
- **Map.** A Leaflet map of Saskatoon with several basemaps, City of Saskatoon neighbourhood labels, and places such as libraries, Wi-Fi, washrooms, and parks. Press M, or the Map button, for a full-screen menu: drop a waypoint and draw a route with walking, biking, and bus choices.
- **Highway cameras.** Saskatchewan Highway Hotline stills. The app polls them and marks a feed stale when the picture stops changing or the image is more than a day old. Metro cameras are on by default; the rest of the province loads from All SK.
- **Receipt printing.** A proof-of-payment ticket for a 57 mm thermal roll, 448 dots wide. The on-screen ticket is drawn in a flat bitmap font and sent to the printer as raw raster bytes.
- **Obituaries and notable events.** A guide section titled Obituaries & notable events. It reads public RSS from CBC Saskatchewan, CKOM (including the obituaries feed), Global News Saskatoon, and the City of Saskatoon. The list is refreshed in the background and saved, so opening the section uses that saved list. The receipt is left unchanged.

The Credits dialog in the app names the map, transit, weather, camera, and news sources and the terms that apply to each.

## Requirements

- **Installed app:** 64-bit Windows. The installer is an NSIS package produced by electron-builder (`--win nsis --x64`).
- **From source:** Node.js 22 or newer (`engines` in `package.json`) and npm. Electron 45 and electron-builder are installed from `devDependencies`.
- **Receipt printing:** a printer installed under the exact name `M860 USB Text Test`. `ReceiptPrint.exe` opens that queue and writes raw bytes to it.
- **Spoken stops:** Windows Speech, with an enabled English voice. The voice helper prefers Microsoft Zira Desktop, then the first enabled English voice.
- **Helper compile:** .NET Framework 4.x, which ships with Windows, and its `csc.exe`. `AnnouncementVoice` also needs `System.Speech.dll` and `System.Web.Extensions.dll` from that framework.
- **Live data:** an internet connection for transit, weather, map tiles, cameras, and notices.

## Install

Download the installer from [GitHub Releases](https://github.com/mobs2r/saskanuisance/releases).

The file for a version is `Saskanuisance-Setup-<version>.exe`. For the current version that is `Saskanuisance-Setup-1.8.12.exe`.

A release is created when a `v*` tag is pushed. The tag is `v` plus the `version` in `package.json`, so this version's tag is `v1.8.12`. The Windows build attaches `Saskanuisance-Setup-<version>.exe` to that GitHub Release. `npm run dist` writes the installer on disk and passes `--publish never`, so the upload happens only in that tag workflow.

## Develop

```bash
npm ci
npm start
npm test
npm run dist
```

| Command | What it does |
| --- | --- |
| `npm start` | Launches the app with `electron .`. |
| `npm test` | Runs the Node test suite listed in `package.json`. |
| `npm run build` | Checks JavaScript syntax, the signal catalog, terminal markup, and ring-buffer rotation (`node scripts/verify-build.js`). CI runs this after the tests. |
| `npm run dist` | Builds the unsigned Windows x64 NSIS installer with `electron-builder --win nsis --x64 --publish never`. The output is `dist/Saskanuisance-Setup-1.8.12.exe`. |

On Windows, compile both helpers before a local test or installer build that should match CI:

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
./scripts/compile-helpers.ps1
```

That writes `ReceiptPrint.exe` and `AnnouncementVoice.exe` in the repository root. CI runs the same script on `windows-latest` before `npm test` and before `npm run dist`.

## Windows helpers

Both helpers are small C# programs, and the source for both is in this repository (`ReceiptPrint.cs` and `AnnouncementVoice.cs`). CI compiles both executables from that source before tests and before the installer, replacing the copies checked into the repo. Electron spawns them from outside `app.asar`, so `package.json` lists them in `asarUnpack`.

### ReceiptPrint

`ReceiptPrint.cs` compiles to `ReceiptPrint.exe` with the .NET Framework compiler:

```text
csc /nologo /optimize+ /out:ReceiptPrint.exe ReceiptPrint.cs
```

The app sends a length-prefixed raster payload on standard input.

- `--dry-run` checks the payload and does not open the printer.
- `--print` writes the bytes to the printer named `M860 USB Text Test`.
- `--status` reports whether that USB printer is present.

### AnnouncementVoice

`AnnouncementVoice.cs` compiles to `AnnouncementVoice.exe` the same way, with the two framework assemblies the source imports:

```text
csc /nologo /optimize+ /r:System.Speech.dll /r:System.Web.Extensions.dll /out:AnnouncementVoice.exe AnnouncementVoice.cs
```

The app writes one JSON object to standard input. `mode` is `status`, `speak`, or `dry-run`. `speak` and `dry-run` also send `text`. The helper answers with JSON on standard output. Speech goes through `System.Speech`. `dry-run` renders a wave in memory and reports the byte count. `speak` talks. While Voice is on and you are following a bus, a confirmed arrival is spoken as “Arriving at” plus the stop name.

## Project ids

These are the names the installer and the package use. They stay aligned on purpose.

| | |
| --- | --- |
| Product name | `Saskanuisance` |
| npm package name | `saskanuisance` |
| App id | `ca.yxe.saskanuisance` |
| Installer | `Saskanuisance-Setup-<version>.exe` |
| Shortcut | `Saskanuisance` |
| Version | `1.8.12` |

## License

The license is TBD. Illicit Interactive Corporation has not chosen a license for Saskanuisance yet, and this repository has no `LICENSE` file.

Third-party pieces keep their own terms:

- `THIRD_PARTY_NOTICES.txt` — receipt font, from DejaVu Sans Mono and Bitstream Vera
- `assets/Questrial-OFL.txt` — Questrial, SIL Open Font License 1.1
- `vendor/leaflet/LICENSE` — Leaflet 1.9.4, BSD 2-Clause

Map, transit, weather, and news terms are also listed in the in-app Credits dialog.
