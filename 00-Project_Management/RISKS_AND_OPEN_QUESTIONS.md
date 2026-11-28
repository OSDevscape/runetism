# Risks & Open Questions

## Honest scope note
The full prompt describes a multi-year, multi-person commercial effort (art, animation, audio, UE5 netcode, backend, launcher, Steam). In this chat I can author code, data, tests and documentation, and run .NET/Python tooling in a Linux sandbox. I **cannot** run Unreal Engine, produce 3D art/animation/audio, access Steam, or deploy infrastructure. Every milestone will therefore state exactly what was verified here (e.g. unit tests passing) vs. what you must build/test locally in UE.

## Open questions (need your decision)
1. **Team & assets:** solo, or with artists? Plan for placeholder/marketplace/licensed art in M1?
2. **Unreal setup:** do you have UE installed (and source access for Linux server builds)? Which version?
3. **Where to start first:** recommended — pure-logic libraries + backend (fully testable here) before UE work. OK?
4. **Naming:** keep working title "Runetism" and in-world terms (Marks, Vault, Concourse)?
5. **Skill names:** approve the renamed skill set in GDD §3?
6. **Budget/accounts:** Steamworks fee, code-signing cert, hosting — none assumed to exist.

## Risks
- Scope vs. resources (high). Mitigation: M1 gate; no world expansion before it.
- UE dedicated Linux server needs source-built engine (medium).
- Name/trademark conflicts (medium) — verify before branding spend.
- Combat/XP balance unproven — simulate and playtest.
- Legal: privacy policy/ToS/EULA need qualified legal review before release.
