"""Run static + Chromium checks against the exact packaged UI CSS."""
from pathlib import Path
import re
import subprocess
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[1]
js = (ROOT / 'assets/zorvi-player.js').read_text(encoding='utf8')
assert 'sourceFinderDismissed = true' in js
assert "screen.append(strip);" in js
assert "screen.insertAdjacentElement('afterend', strip)" not in js
assert "id: 'cinesrc'" not in js
assert 'position:absolute;z-index:6' in js
assert '.zpv-finder-close' in js
subprocess.run(['node', '--check', str(ROOT / 'assets/zorvi-player.js')],check=True)
css = re.search(r'const css = `(.*?)`;\s*const style =', js, re.S).group(1)
html = '''<!doctype html><meta charset="utf-8"/><style>html,body{margin:0;background:#0e0a1c}*{box-sizing:border-box}</style>
<style>'''+css+'''</style>
<div class="zpv-overlay" style="position:static;min-height:100vh;padding:24px 0">
<div class="zpv-shell" style="padding:0"><section class="zpv-theater"><div class="zpv-frame">
<div class="zpv-screen" id="screen">
<iframe id="movie" src="about:blank" title="Test playback frame" style="background:linear-gradient(45deg,#22274b,#35254d,#62405b)"></iframe>
<div class="zpv-finder-strip" id="bar" role="group" aria-label="Playback source recovery">
<span class="zpv-finder-text">Movie not playing or showing “content not found”?</span>
<div class="zpv-finder-actions"><button class="zpv-btn primary" type="button">Find working source for me</button></div>
<button class="zpv-btn zpv-finder-close" title="Dismiss this message" aria-label="Close content not found bar" type="button">×</button>
</div></div><div class="zpv-controls">Player toolbar outside media</div></div></section></div></div>
<script>document.querySelector('.zpv-finder-close').onclick=()=>document.querySelector('#bar').remove()</script>
'''
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'],headless=True)
    for width in [320,390,430,768,1024,1366,1920]:
        page=browser.new_page(viewport={'width':width,'height':max(680,int(width*0.6))}, device_scale_factor=1)
        page.set_content(html)
        result=page.evaluate('''() => {
            const box = s => document.querySelector(s).getBoundingClientRect();
            const strip=box('#bar'), screen=box('#screen'), player=box('#movie'), close=box('.zpv-finder-close');
            return { strip:{left:strip.left,right:strip.right,top:strip.top,bottom:strip.bottom,height:strip.height},
            screen:{left:screen.left,right:screen.right,top:screen.top,bottom:screen.bottom},
            position:getComputedStyle(document.querySelector('#bar')).position,
            parent:document.querySelector('#bar').parentElement.id, close:{left:close.left,right:close.right},
            overflow:document.documentElement.scrollWidth - innerWidth,
            source:document.querySelector('iframe')?.isConnected }
        }''')
        s,media = result['strip'],result['screen']
        assert result['position']=='absolute', (width,result)
        assert result['parent']=='screen', (width,result)
        assert s['left'] >= media['left']-1 and s['right'] <= media['right']+1, (width,result)
        assert s['top'] >= media['top']-1 and s['bottom'] <= media['bottom']+1, (width,result)
        assert result['overflow'] <= 1, (width,result)
        assert result['source'], (width,result)
        page.locator('.zpv-finder-close').click()
        assert page.locator('#bar').count()==0
        assert page.locator('#movie').count()==1
        print('PASS viewport',width, 'banner height',round(s['height']), 'floating, contained, dismissible')
        if width==1366:
            page.set_content(html)
            page.screenshot(path=str(ROOT/'preview-floating-bar.png'),full_page=False)
        page.close()
    browser.close()
print('PASS syntax, source removal, responsive overlay and playback preservation')
