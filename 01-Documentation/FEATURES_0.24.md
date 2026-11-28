# Runetism 0.24 – Installer, updater and launcher

See `05-Launcher/README.md`. Windows installer (`Install-Runetism.bat`) with Desktop/Start shortcuts; a launcher window (Play, update check, install-from-zip, rollback, saves folder); safe updates that never touch saves or `.env`; release builder (`make_release.mjs`) that writes the zip and `latest.json`. The game server now also shuts down cleanly when the launcher asks (works on Windows).
