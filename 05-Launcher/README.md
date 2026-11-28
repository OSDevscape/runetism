# Runetism launcher, installer and updater (0.24)

Needs only **Node.js 20+** (free, https://nodejs.org). No other tools.

## For players (Windows)
1. Unzip the game zip anywhere.
2. Double-click **05-Launcher\Install-Runetism.bat**. It installs to `%LOCALAPPDATA%\Runetism`, adds **Runetism** shortcuts (Desktop + Start menu) and opens the launcher. If Node.js is missing it offers to install it with winget.
3. Use the shortcut from now on. The launcher window has **Play**, update check, **install an update from a zip file**, **go back to the previous version**, and **open saves folder**. Quit it with **Quit launcher** (that also saves and stops the server).

Folders: `app\` = the game (replaced on update) · `data\saves` and `data\.env` = your saves and online-database key (updates **never** touch these) · `launcher\`.
To remove: run `Uninstall-Runetism.bat` in the install folder (it asks before deleting saves).

**Mac / Linux / run from the folder:** `node 05-Launcher/launcher.mjs` (window) or `node 05-Launcher/launcher.mjs play`. In a source folder the saves stay in `03-Game_Servers/proto-server/saves`.

## Updating
- **From a zip:** in the launcher, open "Install an update from a zip file", pick the new `Runetism-…zip`. Or: `node launcher.mjs update --zip Runetism-m1-v0.25.0.zip`. Only newer versions install (add `--force` to reinstall).
- **Automatic (optional):** host two files on any https web folder (GitHub Pages, a release, your own site) and set the address of `latest.json` in `<install>\launcher.config.json` → `"manifestUrl"`. The launcher then checks on start and offers **Update now**. The download is checked against a SHA-256 in `latest.json`; a mismatch installs nothing.
- If anything goes wrong while installing, the old game is put back. After a successful update the previous version stays in `app.old` and the launcher offers **Go back**.

## For the developer: publish a release
```
cd 03-Game_Servers/proto-server && npm install      # once (the ws library gets bundled)
node 05-Launcher/make_release.mjs --out release --base-url https://your-host/runetism/
```
Creates `release/Runetism-vX.Y.Z.zip` (game + ws, no saves/.env) and `release/latest.json` (version, url, sha256, notes from `FEATURES_<version>.md`). Upload both to that folder. Bump the version in `03-Game_Servers/proto-server/package.json` first.

## Commands
`launcher.mjs` · `play` · `check` · `update [--zip file] [--force]` · `--version`. Settings: `launcher.config.json` (`manifestUrl`, `port` 8080, `uiPort` 8079, `openBrowser`).

## Safety
The launcher window listens on 127.0.0.1 only, refuses requests whose Host is not localhost, and POST actions need a custom header, so other websites cannot drive it. Updates must come from https (or localhost for testing), are checksum-verified, and zip entries cannot escape the target folder.

Tests: `node --test 05-Launcher/test/launcher.test.mjs` (7 tests, including starting the real game server and stopping it cleanly). The Windows scripts (`install.ps1`, `Runetism.vbs`, shortcuts) could not be run in the Linux build environment.
