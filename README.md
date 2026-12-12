<p align="center"><img src="10-Marketing/logo/runetism-logo.png" width="420" alt="Runetism"></p>

# OSDevscape Games — MMORPG (game name: *Runetism*)

Original persistent fantasy MMORPG. Windows PC client (Unreal Engine 5), Linux dedicated servers,
ASP.NET Core backend, PostgreSQL + Redis, C# launcher, Steam + standalone distribution.

**Current status: Phase 0 (Pre-production). No gameplay code exists yet.**
Phase 0 exit requires your review/approval of the documents below.

## Phase 0 package
| Document | Path |
|---|---|
| Game Design Document | `01-Documentation/GDD.md` |
| Technical Design Document | `01-Documentation/TDD.md` |
| Architecture Decision Records | `01-Documentation/ADR/` |
| Project conventions | `01-Documentation/CONVENTIONS.md` |
| Implementation backlog | `00-Project_Management/BACKLOG.md` |
| Risks & open questions | `00-Project_Management/RISKS_AND_OPEN_QUESTIONS.md` |

## Repository layout
`00-Project_Management` · `01-Documentation` · `02-Game_Client` · `03-Game_Servers` · `04-Backend` ·
`05-Launcher` · `06-Game_Data` · `07-Infrastructure` · `08-Quality_Assurance` · `09-Steam_Distribution` ·
`10-Marketing` · `11-Legal_and_Compliance` · `12-Tools_and_Automation` · `13-Archive`

Git LFS rules are in `.gitattributes`; secrets and build output are excluded by `.gitignore`.

## Art (3D models)
The `.glb` art for the game lives in `out/` (hero, items, monsters, pets, NPCs, world nodes, 128px icons and cards),
with the art rules in `shared/` and the three.js loader addons in `tools/`. See [`README_ART.md`](README_ART.md).
To use the models in the web client, see `out/web_client_patch/APPLY.md` and `out/integration/`.
