# Admin / Mod controls (build 0.4.0)

## Who is staff
- **Admin** = the account named **Bender** (change with env `ADMIN_NAMES=Name1,Name2`). Role is decided by the server from the account name, never by the client.
- **Mod** = any account an admin promotes with `/setrole <player> mod`. Stored in `saves/moderation.json`.
- The admin account can only be **created from the computer running the server** (open http://localhost:8080 there and click *Create account* as `Bender`). Remote players get "That name is reserved."  (Relies on loopback detection; behind a reverse proxy on the same host this check must be revisited.)

## How to use
Staff get an **Admin** tab (target box, reason/minutes/skill/item fields, buttons) and can type `/commands` in chat. Both go through the same server-side executor. Players typing `/x` just chat.

| Command | Role | Effect |
|---|---|---|
| `/help` `/who` `/inspect <p>` `/goto <p>` | mod | info / teleport to player |
| `/kick <p> [reason]` | mod | disconnect (can log straight back in) |
| `/timeout <p> <min> [reason]` | mod | kick + login blocked for 1-43200 min, expires itself |
| `/mute <p> <min> [reason]` `/unmute <p>` | mod | block public chat |
| `/ban <p> [reason]` `/unban <p>` | admin | permanent ban / lift ban or timeout |
| `/setrole <p> mod\|player` | admin | promote/demote mod |
| `/setxp` `/addxp <p> <skill> <xp>` · `/setlevel <p> <skill> <lvl>` · `/resetskill <p> <skill>` · `/setall <p> <lvl>` · `/resetall <p>` · `/heal <p>` | admin | stats; works on offline players (saved) |
| `/give` `/take <p> <item> [qty]` · `/clearinv <p>` · `/clearequip <p>` | admin | items (id or name) |
| `/god [player] [on\|off]` | admin | God mode for yourself or ANY named account (mods too). Nothing can hurt or kill them. Saved with the account: survives log out, kick and server restart. Shown as GOD in `/who` and `/inspect`. (Before 0.40.0 the button only toggled the admin's own god mode.) |
| `/addfame <p> <n>` `/resetjobs <p>` | admin | Adventurers' Guild Fame / fresh jobs |
| `/bring <p>` `/tele <p> x y` `/spawn <monster> [n]` `/announce <text>` `/audit [n]` | admin | world tools |

Rules: moderation actions require a higher rank than the target (mods can't touch admins/mods). Every command, including denied attempts, is appended to `saves/audit.log` (JSON lines).
