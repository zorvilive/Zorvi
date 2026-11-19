#!/usr/bin/env python3
"""Simple portable static checks; invoke from the extracted patch directory."""
from pathlib import Path
import subprocess

base = Path(__file__).resolve().parents[1]
player = base/'assets/zorvi-player.js'
js = player.read_text(encoding='utf-8')
checks = {
    'Accessible dismiss X': 'Close content not found bar' in js,
    'Banner below player': "screen.insertAdjacentElement('afterend', strip)" in js,
    'Dismissal state': 'sourceFinderDismissed = true' in js,
    'Responsive layout': '@media(max-width:870px)' in js and '.zpv-finder-strip' in js,
    'CineSrc not a selectable provider': "id: 'cinesrc'" not in js,
}
for label, ok in checks.items():
    print(('PASS' if ok else 'FAIL'),label)
    if not ok: raise SystemExit(1)
if subprocess.run(['node','--check',str(player)],check=False).returncode: raise SystemExit(1)
print('PASS JavaScript syntax')
