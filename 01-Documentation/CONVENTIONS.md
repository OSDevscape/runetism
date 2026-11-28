# Project Conventions

- **Git:** `main` (releasable), `develop`, feature branches `feat/<area>-<slug>`. Conventional commits (`feat:`, `fix:`, `docs:`, `test:`). Tags `vMAJOR.MINOR.PATCH`, milestone tags `m1-*`.
- **C++ (UE):** Epic coding standard; modules `OSDCore`, `OSDGameplay`, `OSDNet`, `OSDUI`; prefix types `OSD`. Pure-logic code (XP, combat math) in engine-independent headers for fast unit tests.
- **C#:** .NET analyzers on, nullable enabled, `Osd.<Area>` namespaces, xUnit tests, EF Core migrations checked in.
- **Data:** snake_case IDs (`item.iron_bar`), stable forever once released; JSON schema in `06-Game_Data/schema/`.
- **Assets:** `<Type>_<Name>_<Variant>` (e.g. `SM_Rock_Copper_01`), original or licensed only; license recorded in `11-Legal_and_Compliance/asset-licenses.csv`.
- **Secrets:** never committed; `.env.example` only.
- **Definition of done per system:** purpose → responsibilities → dependencies → data → server/client boundary → acceptance criteria → implement → test → document → verified.
