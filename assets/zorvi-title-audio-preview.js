/* Read-only detail-page audio metadata — staging only. TMDB spoken languages are NOT guaranteed selectable dub tracks. */
(() => {
  'use strict';
  if (location.hostname !== 'zorvi.onrender.com') return;

  const langPattern = /^[a-z]{2,3}$/i;
  const fallbackNames = {
    en:'English',es:'Spanish',fr:'French',de:'German',it:'Italian',pt:'Portuguese',ja:'Japanese',
    ko:'Korean',zh:'Chinese',hi:'Hindi',ar:'Arabic',tr:'Turkish',ru:'Russian',pl:'Polish',nl:'Dutch',
    sv:'Swedish',da:'Danish',no:'Norwegian',fi:'Finnish',th:'Thai',vi:'Vietnamese',
    id:'Indonesian',ms:'Malay',ta:'Tamil',te:'Telugu',bn:'Bengali',ur:'Urdu',he:'Hebrew',fa:'Persian'
  };
  function nameFromCode(code) {
    const key = String(code || '').toLowerCase();
    if (!langPattern.test(key)) return null;
    if (fallbackNames[key]) return fallbackNames[key];
    try {
      const displayNames = new Intl.DisplayNames(['en'], { type:'language' });
      const result = displayNames.of(key);
      if (result && result !== key && result.length <= 45) return result;
    } catch (_) {}
    return key.toUpperCase();
  }
  function languagesFrom(detail) {
    const originalCode = langPattern.test(String(detail?.original_language || '')) ?
      String(detail.original_language).toLowerCase() : '';
    const spoken = Array.isArray(detail?.spoken_languages) ? detail.spoken_languages : [];
    const result = [], seen = new Set();
    for (const raw of spoken) {
      const code = String(raw?.iso_639_1 || '').toLowerCase();
      if (!langPattern.test(code) || seen.has(code)) continue;
      const proposed = String(raw.english_name || '').trim();
      const name = proposed && proposed.length <= 45 && !/[<>]/.test(proposed) ? proposed : nameFromCode(code);
      if (!name) continue;
      seen.add(code);
      result.push({code, name, original: code === originalCode});
    }
    result.sort((a,b) => Number(b.original)-Number(a.original) || a.name.localeCompare(b.name));
    if (!result.length && originalCode) {
      const name = nameFromCode(originalCode);
      if (name) return { items:[{code:originalCode,name,original:true}],source:'production' };
    }
    return { items:result,source:'spoken' };
  }

  const host = document.getElementById('featurePanel');
  const tabs = document.getElementById('detailTabs');
  if (!host || !tabs) return;
  const section = document.createElement('section');
  section.id = 'zorviTitleAudioGuide';
  section.className = 'zal-guide';
  section.setAttribute('aria-labelledby', 'zalTitle');
  const heading = document.createElement('div');
  heading.className = 'zal-heading';
  const symbol = document.createElement('span');
  symbol.className = 'zal-symbol';
  symbol.setAttribute('aria-hidden','true');
  symbol.textContent = '♫';
  const titleWrap = document.createElement('div');
  titleWrap.className = 'zal-heading-copy';
  const eyebrow = document.createElement('span');
  eyebrow.className = 'zal-eyebrow';
  eyebrow.textContent = 'LANGUAGE GUIDE';
  const title = document.createElement('h3');
  title.id = 'zalTitle';
  title.textContent = 'Audio & spoken languages';
  titleWrap.append(eyebrow,title);
  const status = document.createElement('span');
  status.className = 'zal-status';
  status.textContent = 'TITLE INFORMATION';
  heading.append(symbol,titleWrap,status);
  const label = document.createElement('p');
  label.className = 'zal-label';
  label.textContent = 'Languages spoken in this title';
  const list = document.createElement('div');
  list.className = 'zal-list';
  list.setAttribute('aria-live','polite');
  const availability = document.createElement('div');
  availability.className = 'zal-availability';
  const availabilityTitle = document.createElement('strong');
  availabilityTitle.textContent = 'Selectable audio / dubs';
  const availabilityBody = document.createElement('p');
  availabilityBody.textContent = 'Not verified for this playback server. Open the player and check its audio settings for available language tracks.';
  availability.append(availabilityTitle, availabilityBody);
  const fineprint = document.createElement('p');
  fineprint.className = 'zal-footnote';
  fineprint.textContent = 'Title languages come from TMDB. Spoken languages may include brief dialogue, and do not prove a dubbed audio track exists. TV series may vary by episode.';
  section.append(heading,label,list,availability,fineprint);
  host.insertBefore(section,tabs);

  const style = document.createElement('style');
  style.textContent = [
    '.zal-guide{margin:0 0 10px;padding:clamp(16px,2.4vw,23px);border-radius:17px;',
    'border:1px solid rgba(196,156,240,.27);',
    'background:linear-gradient(113deg,rgba(45,31,68,.94),rgba(23,17,39,.96));',
    'color:#f5effd;box-shadow:0 15px 34px rgba(7,3,20,.14)}',
    '.zal-heading{display:flex;align-items:center;gap:12px;min-width:0;margin-bottom:17px}',
    '.zal-symbol{flex:0 0 42px;width:42px;height:42px;border:1px solid rgba(220,187,255,.28);',
    'border-radius:13px;background:rgba(178,122,247,.16);display:grid;place-items:center;',
    'color:#dcb9ff;font-size:25px}',
    '.zal-heading-copy{min-width:0;flex:1}',
    '.zal-eyebrow{display:block;font-size:10px;letter-spacing:.15em;font-weight:800;color:#b99cdb}',
    '.zal-heading h3{font-size:clamp(17px,1.8vw,21px);line-height:1.2;font-weight:790;',
    'letter-spacing:-.025em;margin:3px 0 0}',
    '.zal-status{font-size:9px;color:#cdb9e5;white-space:nowrap;',
    'padding:6px 9px;border-radius:99px;border:1px solid rgba(190,149,228,.27);',
    'background:rgba(84,56,115,.28);letter-spacing:.09em;font-weight:730}',
    '.zal-label{font-size:12px;font-weight:720;color:#ddd1e8;margin:0 0 9px}',
    '.zal-list{display:flex;flex-wrap:wrap;align-items:center;gap:7px;min-height:32px}',
    '.zal-chip{font-size:12px;padding:6px 11px;border-radius:9px;border:1px solid rgba(186,155,230,.34);',
    'background:rgba(110,77,149,.27);color:#f7eeff;font-weight:700}',
    '.zal-chip-primary{border-color:rgba(224,195,255,.62);background:rgba(146,95,203,.35)}',
    '.zal-chip small{margin-left:6px;color:#dfc9f4;font-weight:550;font-size:10px}',
    '.zal-empty{color:#c4b4d4;font-size:12px}',
    '.zal-toggle{border:0;background:none;color:#d9b5ff;text-decoration:underline;',
    'font-size:11.5px;cursor:pointer;padding:6px}',
    '.zal-availability{margin-top:15px;padding:12px 13px;border-radius:10px;',
    'border:1px solid rgba(186,161,209,.19);background:rgba(12,9,23,.3)}',
    '.zal-availability strong{display:block;font-size:12px;color:#efe4fa;margin-bottom:3px}',
    '.zal-availability p{font-size:11.5px;line-height:1.6;margin:0;color:#c4b8d3}',
    '.zal-footnote{margin:12px 0 0;color:#9f90b2;font-size:10.5px;line-height:1.5}',
    '@media(max-width:560px){.zal-guide{margin-bottom:9px;padding:15px}',
    '.zal-heading{gap:9px;flex-wrap:wrap}.zal-symbol{width:37px;height:37px;flex-basis:37px}',
    '.zal-status{margin-left:45px}.zal-chip{font-size:11.5px}}',
    '@media(prefers-reduced-motion:reduce){.zal-guide,.zal-guide *{animation:none!important;transition:none!important}}'
  ].join('');
  document.head.appendChild(style);

  let currentId = '';
  function render(metadata, loading, failed) {
    list.replaceChildren();
    if (loading) {
      const msg=document.createElement('span');msg.className='zal-empty';msg.textContent='Loading language information…';list.append(msg);
      label.textContent='Languages spoken in this title';
      return;
    }
    if (failed || !metadata) {
      const msg=document.createElement('span');msg.className='zal-empty';
      msg.textContent='Language information is temporarily unavailable.';list.append(msg);return;
    }
    const result = languagesFrom(metadata);
    const entries = result.items;
    label.textContent = result.source === 'production'
      ? 'Original production language (spoken languages not listed)'
      : 'Languages spoken in this title';
    if (!entries.length) {
      const msg=document.createElement('span');msg.className='zal-empty';
      msg.textContent='No spoken languages are listed for this title.';list.append(msg);return;
    }
    let expanded = false;
    function fill() {
      list.replaceChildren();
      const shown = expanded ? entries : entries.slice(0,8);
      for(const lang of shown){
        const chip=document.createElement('span');
        chip.className='zal-chip'+(lang.original?' zal-chip-primary':'');
        chip.textContent=lang.name;
        if(lang.original){
          const small=document.createElement('small');
          small.textContent='original';
          chip.append(small);
        }
        list.append(chip);
      }
      if (entries.length>8){
        const toggle=document.createElement('button');
        toggle.type='button';toggle.className='zal-toggle';
        toggle.textContent=expanded?'Show fewer': 'Show all '+entries.length+' languages';
        toggle.addEventListener('click',()=>{expanded=!expanded;fill()});
        list.append(toggle);
      }
    }
    fill();
  }
  document.addEventListener('zorvi:audio-detail', event => {
    const payload=event.detail || {};
    if(!/^((?:movie|tv)-[1-9]\d{0,9})$/.test(String(payload.id || '')))return;
    if(payload.loading) {
      currentId=payload.id;render(null,true,false);
    } else if(payload.id===currentId) render(payload.metadata||null,false,!!payload.failed);
  });
})();