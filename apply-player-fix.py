#!/usr/bin/env python3
"""Small, idempotent Zorvi player UI patch. No server/database changes."""
from pathlib import Path
import re
import sys


def fix_player(text):
    old = text
    # Remove from the provider registry (which also controls iframe allowlists,
    # available menu options, automatic fallback and Premium listing).
    text, count = re.subn(
        r"(?m)^\s*\{ id: 'cinesrc', name: 'CineSrc', group: 'Premium', host: 'cinesrc\.st',\n"
        r"\s*path: \(kind,id,s,e\) =>[^\n]*\n", "", text,
    )
    if count > 1:
        raise RuntimeError('Unexpected multiple CineSrc provider entries')
    if 'zpv-finder-strip' not in text:
        # Older player versions have no recovery bar to dismiss. Still remove CineSrc.
        return text, bool(count), False
    if 'zpv-finder-close' in text and 'sourceFinderDismissed' in text:
        return text, text != old, False
    assert 'let sourceFinderActive = false;' in text, 'Unknown player structure (source finder state)'
    text = text.replace('let sourceFinderActive = false;',
                        'let sourceFinderActive = false;\n  let sourceFinderDismissed = false;  // Remember the viewer dismissal until this player is reopened.', 1)
    assert 'function startSourceFinder() {' in text
    text = text.replace('function startSourceFinder() {\n    if (!overlay) return;',
                        'function startSourceFinder() {\n    if (!overlay) return;\n    sourceFinderDismissed = false; // Explicit request from the toolbar reopens the helper.', 1)

    start = text.index('  function showFinderControls(source, frame) {')
    end = text.index('  function scheduleIframeHelp(source, frame) {', start)
    block = '''  function showFinderControls(source, frame) {
    if (!overlay || !frame.isConnected || currentSource !== source || sourceFinderDismissed) return;
    const screen = overlay.querySelector('.zpv-screen');
    overlay.querySelector('.zpv-finder-strip')?.remove();
    if (!screen) return;
    const strip = make('div', 'zpv-finder-strip');
    strip.setAttribute('role', 'group');
    strip.setAttribute('aria-label', 'Playback source recovery');
    const label = make('span', 'zpv-finder-text',
      sourceFinderActive ? `Trying ${source.name || source.provider}. Is the film playing?` : 'Movie not playing or showing “content not found”?');
    const actions = make('div', 'zpv-finder-actions');
    const find = button(sourceFinderActive ? 'Try next source' : 'Find working source for me', () => {
      if (sourceFinderActive) sourceFinderNext('Trying'); else startSourceFinder();
    });
    find.classList.add('primary');
    actions.append(find);
    if (sourceFinderActive) actions.append(button('This one works', () => {
      sourceFinderActive = false;
      rememberSource(source, true);
      hideUnconfirmedHelp();
      status(`${source.name || source.provider} saved as working for this title.`);
    }));
    const dismiss = button('×', () => {
      sourceFinderDismissed = true;
      strip.remove(); // Only hides this message; playback is untouched.
      overlay?.querySelector('#zpv-change')?.focus({ preventScroll: true });
    });
    dismiss.classList.add('zpv-finder-close');
    dismiss.setAttribute('aria-label', 'Close content not found bar');
    dismiss.title = 'Dismiss this message';
    strip.append(label, actions, dismiss);
    // Insert a normal-flow row BELOW the video. Never cover provider playback controls.
    screen.insertAdjacentElement('afterend', strip);
  }
'''
    text = text[:start] + block + text[end:]

    css_start = text.index('  .zpv-finder-strip{')
    css_end = text.index('  .zpv-frame{overflow:visible}', css_start)
    css = '''  /* Responsive non-overlay helper: stays inside the player's frame on laptops and phones. */
  .zpv-finder-strip{position:relative;box-sizing:border-box;width:100%;min-width:0;max-width:100%;display:grid;grid-template-columns:minmax(0,1fr) auto 40px;align-items:center;gap:10px;margin:0;padding:10px 12px;background:rgba(16,10,31,.97);border-top:1px solid rgba(215,170,255,.4);color:#f6edff;box-shadow:0 5px 18px rgba(0,0,0,.22)}
  .zpv-finder-text{min-width:0;overflow-wrap:anywhere;font-size:12px;line-height:1.45;color:#f6edff}
  .zpv-finder-actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;min-width:0}
  .zpv-finder-strip .zpv-btn{min-height:38px;white-space:normal;padding:8px 12px;font-size:12px;line-height:1.25}
  .zpv-finder-strip .zpv-finder-close{width:40px;min-width:40px;height:40px;min-height:40px;padding:0;border-radius:10px;background:rgba(224,185,255,.11);font-size:24px;line-height:1;flex:none}
  .zpv-finder-close:hover{background:rgba(205,127,255,.28)}
  @media(max-width:870px){
    .zpv-finder-strip{grid-template-columns:minmax(0,1fr) 40px;gap:8px;padding:9px 10px}
    .zpv-finder-text{grid-column:1;grid-row:1}
    .zpv-finder-actions{grid-column:1 / -1;grid-row:2;justify-content:flex-start}
    .zpv-finder-close{grid-column:2;grid-row:1}
  }
  @media(max-width:440px){
    .zpv-finder-strip{gap:7px;padding:8px}
    .zpv-finder-text{font-size:11px}
    .zpv-finder-actions .zpv-btn{flex:1 1 auto;padding:8px 9px;font-size:11px}
  }
'''
    text = text[:css_start] + css + text[css_end:]
    open_index = text.index('  function open() {')
    open_end = text.index('    const detail =', open_index)
    between = text[open_index:open_end]
    assert '    automaticRecoveryTried = new Set();' in between
    between = between.replace('    automaticRecoveryTried = new Set();',
                              '    automaticRecoveryTried = new Set();\n    sourceFinderDismissed = false;')
    text = text[:open_index] + between + text[open_end:]
    return text, text != old, True


def fix_tv(text):
    old = text
    # TV is using a separate ranking and supported origin list. Remove CineSrc
    # from these too, but leave unrelated legacy remote-control code alone.
    text = text.replace("'https://cinesrc.st', 'https://vidlink.pro'", "'https://vidlink.pro'")
    text = text.replace("['cinesrc', 'vidlink'", "['vidlink'")
    needle = "    supports(source) {\n      if (source.kind !== 'iframe') return true;"
    if needle in text:
        text = text.replace(needle, "    supports(source) {\n      if (source.provider === 'cinesrc') return false;\n      if (source.kind !== 'iframe') return true;", 1)
    return text, text != old


def patch(root):
    root = root.resolve()
    targets = [root/'assets/zorvi-player.js', root/'assets/zorvi-tv.js', root/'zorvi-tv.js']
    # Some exported Zorvi archives have a nested Zorvi-main directory.
    if not targets[0].exists() and (root/'Zorvi-main/assets/zorvi-player.js').exists():
        root = root/'Zorvi-main'
        targets = [root/'assets/zorvi-player.js', root/'assets/zorvi-tv.js', root/'zorvi-tv.js']
    if not targets[0].exists():
        raise SystemExit(f'Could not locate {targets[0]} — run from your Zorvi project root.')
    for p in targets:
        if not p.exists():
            print('SKIP missing:', p.relative_to(root))
            continue
        original = p.read_text(encoding='utf-8')
        if p.name == 'zorvi-player.js':
            modified, changed, responsive = fix_player(original)
            if not responsive and 'zpv-finder-close' not in modified:
                print('NOTE: your player version does not have the V7 source finder banner; CineSrc removal applied.')
        else:
            modified, changed = fix_tv(original)
        if changed:
            p.write_text(modified, encoding='utf-8')
            print('UPDATED', p.relative_to(root))
        else:
            print('UNCHANGED', p.relative_to(root))
    print('Done. Review, commit, and deploy the changed files.')

if __name__ == '__main__':
    patch(Path(sys.argv[1]) if len(sys.argv)>1 else Path.cwd())
