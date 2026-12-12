"""SERVER patch (optional): let a character change its look from the "Remake" button, not only next to Poppy the Stylist.
   python server_relook.py <path to 03-Game_Servers/proto-server/src/game.js>          apply (backup game.js.orig on first run)
   python server_relook.py <path to game.js> --undo                                    restore
Two exact-anchor edits in game.js; stops and changes nothing if an anchor is not found exactly once. The server must be restarted.
  1. new message {type:'relook'}: p.relookUntil = this.t + 500 (500 ticks of 600 ms = 5 minutes). Not saved to disk.
  2. setLook: the 'Walk closer to Poppy.' rule is skipped while p.relookUntil is in the future; the window closes after one save.
Everything else (palette indices only, normalizeLook validation, first-login creator) is unchanged. No save file is touched."""
import os, shutil, sys
p = sys.argv[1]; undo = '--undo' in sys.argv
def rd(f): return open(f, encoding='utf-8').read()
def wr(f, s): open(f, 'w', encoding='utf-8', newline='').write(s)
if undo:
    if os.path.isfile(p + '.orig'): shutil.copyfile(p + '.orig', p); print('restored'); sys.exit()
    print('no .orig found'); sys.exit(1)
src = rd(p + '.orig') if os.path.isfile(p + '.orig') else rd(p)
if not os.path.isfile(p + '.orig'): wr(p + '.orig', src)
EDITS = [
 ("case 'look': this.setLook(p, m.look); break;", "case 'relook': p.relookUntil = this.t + 500; break; // Remake button: allow one look change anywhere for 5 minutes\n      case 'look': this.setLook(p, m.look); break;"),
 ("if (p.look !== null && !this.nearNpc(p, 'stylist')) return this.msg(p, 'Walk closer to Poppy.');", "if (p.look !== null && !this.nearNpc(p, 'stylist') && !(p.relookUntil > this.t)) return this.msg(p, 'Walk closer to Poppy.');"),
 ("p.look = look; this.touch(p); this.msg(p, p.fresh ? 'Looking good!' : 'You look great!'); p.fresh = false;", "p.look = look; p.relookUntil = 0; this.touch(p); this.msg(p, p.fresh ? 'Looking good!' : 'You look great!'); p.fresh = false;"),
]
out = src
for a, b in EDITS:
    assert out.count(a) == 1, f'anchor found {out.count(a)} times - not the game version this patch was made for: {a[:60]}'
    out = out.replace(a, b)
wr(p, out); print('applied', p)
