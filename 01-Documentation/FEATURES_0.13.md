# Build 0.13.0 - Plugin system
RuneLite-style sidebar with three plugins (Player Lookup, Lootbag, Skills XP) plus a plugin manager. Lootbag is a real server-side storage (24 slots, `bag` message, saved with the character). Player profiles are served by the server (`lookup`), including offline players and a privacy switch. Full guide: `PLUGINS.md`.
Tests: 95 server tests (5 new in `plugins_server.test.js`), browser test `08-Quality_Assurance/plugins_ui_test.py`.
