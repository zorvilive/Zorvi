#!/usr/bin/env python3
"""Install Zorvi galaxy assets into an existing Zorvi website without overwriting app.js, styles.css or index.html."""
from pathlib import Path
import shutil
import sys

source=Path(__file__).resolve().parent
project=Path.cwd()
index=project/'index.html'
if not index.is_file() or not (project/'styles.css').is_file():
    print('Run this from your existing Zorvi project folder (containing index.html and styles.css).')
    sys.exit(1)
html=index.read_text(encoding='utf-8')
css_tag='<link rel="stylesheet" href="/assets/zorvi-galaxy.css?v=2">'
js_tag='<script src="/assets/zorvi-galaxy.js?v=2" defer></script>'
if css_tag not in html:
    if '</head>' not in html:
        sys.exit('Could not find </head> in index.html; no changes were made.')
    html=html.replace('</head>',f'  {css_tag}\n</head>',1)
if js_tag not in html:
    if '</head>' not in html:
        sys.exit('Could not find </head> in index.html; no changes were made.')
    html=html.replace('</head>',f'  {js_tag}\n</head>',1)
assets=project/'assets'
assets.mkdir(exist_ok=True)
for name in ['zorvi-galaxy.css','zorvi-galaxy.js']:
    shutil.copy2(source/'assets'/name,assets/name)
index.write_text(html,encoding='utf-8')
print('Galaxy animation installed. Deploy index.html and the two assets/zorvi-galaxy files.')
