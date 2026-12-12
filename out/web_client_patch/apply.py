"""Apply the UI layer to a COPY of the client folder (never run it on the original).
   python apply.py <client_folder>          copy ui/, add the two <link> lines to index.html, apply the JS edits to client.js
   python apply.py <client_folder> --css    CSS only (skin + phone layout, no JS edits)
   python apply.py <client_folder> --no-move      leave out the walking-response edits;  --no-account  leave out the account bar / switcher
   python apply.py <client_folder> --undo   remove the links; restore client.js from client.js.orig (made on first apply)
Safe to run twice. If an anchor in client.js is not found exactly once (a different game version) it stops and changes nothing."""
import os, shutil, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from client_edits import EDITS
from move_edits import MOVE_EDITS
from account_edits import ACCOUNT_EDITS
LINES = '<link rel="stylesheet" href="ui/layout.css?v=5"><link rel="stylesheet" href="ui/theme.css?v=5">\n'
OLD_LINES = LINES.replace('v=5', 'v=1')
OLD_LINES2 = LINES.replace('v=5', 'v=2')
OLD_LINES3 = LINES.replace('v=5', 'v=3')
OLD_LINES4 = LINES.replace('v=5', 'v=4')
here = os.path.dirname(os.path.abspath(__file__)); dst = sys.argv[1]
idx, js = os.path.join(dst, 'index.html'), os.path.join(dst, 'client.js')
rd = lambda p: open(p, encoding='utf-8', newline='').read()
def wr(p, s): open(p, 'w', encoding='utf-8', newline='').write(s)
assert os.path.isfile(idx) and os.path.isfile(js), 'index.html / client.js not in ' + dst
if '--undo' in sys.argv:
    s = rd(idx); wr(idx, s.replace(LINES, '').replace(OLD_LINES, '').replace(OLD_LINES2, '').replace(OLD_LINES3, '').replace(OLD_LINES4, ''))
    if os.path.isfile(js + '.orig'): shutil.copyfile(js + '.orig', js); print('client.js restored')
    print('removed'); sys.exit()
src = rd(js + '.orig') if os.path.isfile(js + '.orig') else rd(js)   # always edit from the untouched original
if not os.path.isfile(js + '.orig'): wr(js + '.orig', src)
out = src
if '--css' not in sys.argv:
    for name, kind, anchor, new in EDITS + ([] if '--no-move' in sys.argv else MOVE_EDITS) + ([] if '--no-account' in sys.argv else ACCOUNT_EDITS):
        assert out.count(anchor) == 1, f'anchor for "{name}" found {out.count(anchor)} times - not the game version this patch was made for'
        if kind == 'replace': out = out.replace(anchor, new)
        else:
            a = out.index(anchor); endm, text = new; b = out.index(endm, a); assert out.count(endm) >= 1
            out = out[:a] + text + out[b:]
        print('js edit:', name)
wr(js, out)
shutil.copytree(os.path.join(here, 'ui'), os.path.join(dst, 'ui'), dirs_exist_ok=True)
s = rd(idx).replace(OLD_LINES, '').replace(OLD_LINES2, '').replace(OLD_LINES3, '').replace(OLD_LINES4, '')
if 'ui/layout.css' not in s:
    assert s.count('</head>') == 1; s = s.replace('</head>', LINES + '</head>')
wr(idx, s); print('applied to', dst)
