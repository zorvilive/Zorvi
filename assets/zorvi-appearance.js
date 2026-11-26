/* Zorvi Appearance Studio — account-scoped, contrast-safe, no player DOM changes. */
(() => {
  'use strict';
  const DEFAULT = Object.freeze({layout:'cinematic',color:'#B18AFF',density:'balanced',surface:'nebula'});
  const LAYOUTS = Object.freeze([
    {id:'cinematic',name:'Cinematic',hint:'Classic Zorvi · flowing shelves',label:'Original look'},
    {id:'showcase',name:'Showcase',hint:'Large artwork · curated spotlights',label:'Editorial'},
    {id:'gallery',name:'Gallery',hint:'Even poster grids · easy browsing',label:'Collector view'}
  ]);
  const SWATCHES = Object.freeze([
    {name:'Zorvi Violet',color:'#B18AFF'}, {name:'Ocean',color:'#64BAED'},
    {name:'Rose',color:'#F48DBB'}, {name:'Mint',color:'#65DDBB'},
    {name:'Amber',color:'#ECC078'}, {name:'Ruby',color:'#E78396'}
  ]);
  const validHex = value => typeof value === 'string' && /^#[0-9A-Fa-f]{6}$/.test(value);
  const validLayout = new Set(LAYOUTS.map(x=>x.id));
  const layoutCacheKey = id => `zorvi_layout_v1_${id}`; // Existing homepage layout key; don't break old preferences.
  const safeStorage = {get(key){try{return localStorage.getItem(key)}catch{return null}},set(key,val){try{localStorage.setItem(key,val)}catch{}},remove(key){try{localStorage.removeItem(key)}catch{}}};
  const normalize = raw => ({
    layout: validLayout.has(raw?.layout) ? raw.layout : DEFAULT.layout,
    color: validHex(raw?.color) ? raw.color.toUpperCase() : DEFAULT.color,
    density: raw?.density === 'compact' ? 'compact' : DEFAULT.density,
    surface: raw?.surface === 'midnight' ? 'midnight' : DEFAULT.surface
  });
  function sameAsDefault(x){return Object.keys(DEFAULT).every(k=>x[k]===DEFAULT[k]);}
  // Convert a chosen hue into a legible accent for dark backgrounds. This is intentionally
  // *not* user-controlled text/background colors: arbitrary colors must never hide UI.
  function safeColor(input) {
    const hex=validHex(input)?input:DEFAULT.color;
    const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
    const max=Math.max(...rgb),min=Math.min(...rgb),delta=max-min;
    let hue=270,sat=0,light=(max+min)/2;
    if(delta>0){
      sat=delta/(1-Math.abs(2*light-1));
      if(max===rgb[0])hue=60*(((rgb[1]-rgb[2])/delta)%6);
      else if(max===rgb[1])hue=60*((rgb[2]-rgb[0])/delta+2);
      else hue=60*((rgb[0]-rgb[1])/delta+4);
      hue=(hue+360)%360;
    }
    // Rich but balanced hues; near-grayscale choices stay softly silver.
    sat = sat < .10 ? 8 : Math.min(74,Math.max(48,Math.round(sat*100)));
    light = Math.min(80,Math.max(73,Math.round(light*100)));
    const h=Math.round(hue);
    return {accent:`hsl(${h} ${sat}% ${light}%)`,pale:`hsl(${h} ${Math.max(25,sat-18)}% 88%)`,
      soft:`hsla(${h}, ${sat}%, 69%, .17)`,border:`hsla(${h}, ${sat}%, 77%, .40)`,
      glow:`hsla(${h}, ${sat}%, 62%, .23)`,
      // A coordinated DARK theme, not a bright accent on Zorvi's old purple panels.
      // These low-light colors preserve accessibility and keep video canvases untouched.
      page:`hsl(${h} 24% 7%)`,pageGlow:`hsla(${h}, 48%, 24%, .34)`,
      deep:`hsl(${h} 23% 10%)`,panel:`hsl(${h} 26% 14%)`,
      panelRaised:`hsl(${h} 27% 18%)`,glass:`hsla(${h}, 26%, 16%, .86)`,
      textMuted:`hsl(${h} 12% 75%)`,hue:h,saturation:sat};
  }
  let active=normalize(DEFAULT), accountId=null, saved=false;
  function paint(prefs,{fromServer=false,force=false}={}){
    const next=normalize(prefs),root=document.documentElement;
    active=next;
    const alternate=['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())&&['netflix','prime'].includes(root.dataset.zsiteStyle||root.dataset.zstyle);
    const nativeLook=alternate||sameAsDefault(next);
    root.classList.toggle('zui-active',!nativeLook);
    root.classList.toggle('zui-density-compact',!alternate&&next.density==='compact');
    root.classList.toggle('zui-surface-midnight',!alternate&&next.surface==='midnight');
    const palette=safeColor(next.color);
    const props={
      '--zui-accent':palette.accent,'--zui-pale':palette.pale,'--zui-soft':palette.soft,
      '--zui-border':palette.border,'--zui-glow':palette.glow,
      '--zui-radius':next.density==='compact'?'15px':'20px',
      '--zui-page':palette.page,'--zui-page-glow':palette.pageGlow,
      '--zui-deep':palette.deep,'--zui-panel':palette.panel,
      '--zui-panel-raised':palette.panelRaised,'--zui-glass':palette.glass,
      '--zui-muted-theme':palette.textMuted
    };
    for(const [name,value] of Object.entries(props))root.style.setProperty(name,value);
    // Base site's CSS uses these tokens for button accents. Set only when customized.
    if(!nativeLook){root.style.setProperty('--accent',palette.accent);root.style.setProperty('--violet',palette.accent);}
    else {root.style.removeProperty('--accent');root.style.removeProperty('--violet');}
    if(accountId!==null){
      safeStorage.set(layoutCacheKey(accountId),next.layout);
      safeStorage.set(`zorvi_appearance_v1_${accountId}`,JSON.stringify(next));
    }
    root.dataset.zorviLayout=alternate?'cinematic':next.layout;
    const label=document.getElementById('layoutCurrent');
    if(label)label.textContent=LAYOUTS.find(l=>l.id===next.layout)?.name || 'Cinematic';
    if(typeof window.applyLayout==='function' && accountId!==null){
      try{window.applyLayout()}catch{} // Re-render existing homepage rails; never modify player controls.
    }
    if(!fromServer || force)window.dispatchEvent(new CustomEvent('zorvi:appearance-changed',{detail:{...next}}));
  }
  function clearForGuest(){
    accountId=null;saved=false;
    const root=document.documentElement;
    root.classList.remove('zui-active','zui-density-compact','zui-surface-midnight');
    for(const name of ['--zui-accent','--zui-pale','--zui-soft','--zui-border','--zui-glow','--zui-radius','--zui-page','--zui-page-glow','--zui-deep','--zui-panel','--zui-panel-raised','--zui-glass','--zui-muted-theme','--accent','--violet'])root.style.removeProperty(name);
    // Homepage app.js handles guest's pre-existing layout preference.
    if(typeof window.applyLayout==='function'){try{window.applyLayout()}catch{}}
  }
  async function request(method='GET',body=null){
    const response=await fetch('/api/profile/appearance',{
      method,credentials:'same-origin',cache:'no-store',
      ...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
    });
    const data=await response.json().catch(()=>({}));
    if(!response.ok){const err=new Error(data.error||`Appearance settings unavailable (${response.status})`);err.status=response.status;throw err;}
    return data;
  }
  async function sync(){
    try{
      const data=await request();
      if(!data || !Number.isSafeInteger(Number(data.user_id)))return null;
      accountId=String(data.user_id);saved=Boolean(data.saved);
      // Preserve existing homepage layout for accounts that haven't saved a new appearance yet.
      const previous=(!saved && safeStorage.get(layoutCacheKey(accountId)))||null;
      const look=normalize(data.appearance);
      if(validLayout.has(previous))look.layout=previous;
      paint(look,{fromServer:true});
      return {appearance:look,user_id:accountId,saved};
    }catch(err){
      if(err.status===401)clearForGuest();
      return null;
    }
  }
  function create(tag,className,text,parent){
    const el=document.createElement(tag);if(className)el.className=className;
    if(text!==undefined)el.textContent=text;if(parent)parent.append(el);return el;
  }
  function renderSettings(host,{userId}={}){
    if(!host)return;
    host.innerHTML=`
      <div class="zui-studio-header">
        <span class="zui-kicker">✦ PERSONALIZATION STUDIO</span>
        <div class="zui-heading-row"><div><h2>Make Zorvi yours.</h2><p>Change the mood, never the quality. Every layout and color stays polished on every screen.</p></div><span class="zui-settings-safe">● Designed to stay readable</span></div>
      </div>
      <div class="zui-studio-grid">
        <div class="zui-editor">
          <section class="zui-editor-section" aria-labelledby="zuiLayoutsHeading">
            <div class="zui-section-title"><div><span class="zui-section-index">01 / THE VIEW</span><h3 id="zuiLayoutsHeading">Choose your layout</h3></div><span class="zui-side-note">3 curated designs</span></div>
            <div class="zui-layout-choices" id="zuiLayouts"></div>
          </section>
          <section class="zui-editor-section" aria-labelledby="zuiColorsHeading">
            <div class="zui-section-title"><div><span class="zui-section-index">02 / YOUR SIGNATURE</span><h3 id="zuiColorsHeading">Set your color</h3></div></div>
            <p class="zui-helptext">Pick a signature color. Zorvi balances it automatically against its dark surfaces, so text and buttons stay legible.</p>
            <div class="zui-swatches" id="zuiSwatches" role="group" aria-label="Recommended colors"></div>
            <div class="zui-custom-row"><div class="zui-color-well"><label for="zuiColorPicker">Your own color</label><span>Any shade, intelligently balanced</span></div><input id="zuiColorPicker" type="color" aria-label="Choose your own accent color"><label for="zuiColorHex" class="zui-hex-label">HEX</label><input id="zuiColorHex" type="text" inputmode="text" spellcheck="false" maxlength="7" aria-label="Custom color hex code" placeholder="#B18AFF"></div>
          </section>
          <section class="zui-editor-section" aria-labelledby="zuiFinishHeading">
            <div class="zui-section-title"><div><span class="zui-section-index">03 / FINISHING TOUCHES</span><h3 id="zuiFinishHeading">Fine-tune the feel</h3></div></div>
            <div class="zui-finish-grid"><fieldset class="zui-setting-group"><legend>Spacing</legend><div class="zui-choice-row" id="zuiDensity"><button type="button" data-value="balanced">Balanced</button><button type="button" data-value="compact">Compact</button></div></fieldset><fieldset class="zui-setting-group"><legend>Surface style</legend><div class="zui-choice-row" id="zuiSurface"><button type="button" data-value="nebula">Nebula</button><button type="button" data-value="midnight">Midnight</button></div></fieldset></div>
          </section>
        </div>
        <aside class="zui-preview-column" aria-label="Appearance preview">
          <div class="zui-preview-heading"><span>LIVE PREVIEW</span><span class="zui-preview-indicator">● YOUR DESIGN</span></div>
          <div class="zui-preview-device" id="zuiPreviewDevice">
            <div class="zui-preview-topbar"><strong>ZORVI <i>✦</i></strong><span>Discover　 Movies　 Live TV</span><b class="zui-preview-avatar">Z</b></div>
            <div class="zui-preview-hero"><span>TONIGHT'S FEATURE</span><h3>A universe<br>of stories.</h3><p>All the entertainment you love.</p><div class="zui-preview-action">▶ Start watching</div></div>
            <div class="zui-preview-shelf"><div class="zui-preview-shelf-title"><b>Chosen for you</b><span>SEE ALL →</span></div><div class="zui-preview-posters"><i></i><i></i><i></i><i></i><i></i><i></i></div></div>
            <div class="zui-preview-footer"><span>✦ Custom look</span><span>Original Zorvi quality</span></div>
          </div>
          <div class="zui-preview-caption"><span class="zui-caption-layout" id="zuiLiveLayout">Cinematic</span> <span>·</span> <span id="zuiLiveFinish">Balanced · Nebula</span></div>
          <p class="zui-preview-notice">The preview only changes here until you save. Videos, player controls, and mobile navigation keep their intended layout.</p>
        </aside>
      </div>
      <div class="zui-studio-footer"><div><strong>Made to fit Zorvi</strong><p>Synced with your account when saved. Changes apply to website browsing, not the TV remote interface.</p></div><div class="zui-studio-actions"><button type="button" id="zuiReset" class="zui-reset">Restore original</button><button type="button" id="zuiSave" class="zui-save"><span>Save my look</span><span aria-hidden="true">↗</span></button></div></div>
      <p class="zui-feedback" id="zuiFeedback" role="status" aria-live="polite"></p>`;
    host.classList.add('zui-studio');
    const $=id=>host.querySelector('#'+id);
    const oldLayout=safeStorage.get(layoutCacheKey(String(userId)));
    const initial={...active};
    if(!saved&&validLayout.has(oldLayout))initial.layout=oldLayout;
    let draft=normalize(initial),busy=false;
    const message=(text,isError=false)=>{const el=$('zuiFeedback');el.textContent=text;el.classList.toggle('is-error',isError);};
    const layouts=$('zuiLayouts');
    for(const o of LAYOUTS){
      const button=create('button','zui-layout-card',undefined,layouts);button.type='button';button.dataset.layout=o.id;
      button.innerHTML=`<span class="zui-layout-mini zui-layout-mini-${o.id}" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></span><span class="zui-layout-info"><b>${o.name}</b><small>${o.hint}</small></span><span class="zui-layout-check" aria-hidden="true">✓</span>`;
      button.addEventListener('click',()=>{draft.layout=o.id;refresh();message('');});
    }
    const swatches=$('zuiSwatches');
    for(const o of SWATCHES){
      const button=create('button','zui-swatch',undefined,swatches);button.type='button';button.dataset.color=o.color;button.title=o.name;
      button.innerHTML=`<span class="zui-swatch-dot" style="--swatch:${o.color}"><span>✓</span></span><small>${o.name}</small>`;
      button.addEventListener('click',()=>{draft.color=o.color;refresh();message('');});
    }
    const picker=$('zuiColorPicker'),hex=$('zuiColorHex');
    picker.addEventListener('input',()=>{draft.color=picker.value.toUpperCase();refresh();message('');});
    hex.addEventListener('input',()=>{
      const value=hex.value.trim();if(!validHex(value)){hex.setAttribute('aria-invalid','true');message('Enter a six-digit color such as #84B8FA.',true);return;}
      hex.removeAttribute('aria-invalid');draft.color=value.toUpperCase();refresh({keepHex:true});message('');
    });
    function optionControl(section,field){
      for(const button of section.querySelectorAll('button[data-value]')){
        button.addEventListener('click',()=>{draft[field]=button.dataset.value;refresh();message('');});
      }
    }
    optionControl($('zuiDensity'),'density');optionControl($('zuiSurface'),'surface');
    function refresh({keepHex=false}={}){
      draft=normalize(draft);
      const palette=safeColor(draft.color);
      const preview=$('zuiPreviewDevice');
      preview.style.setProperty('--preview-accent',palette.accent);preview.style.setProperty('--preview-soft',palette.soft);
      preview.style.setProperty('--preview-deep',palette.deep);preview.style.setProperty('--preview-panel',palette.panel);
      preview.style.setProperty('--preview-surface',palette.panelRaised);preview.style.setProperty('--preview-glow',palette.pageGlow);
      preview.dataset.layout=draft.layout;preview.dataset.density=draft.density;preview.dataset.surface=draft.surface;
      $('zuiLiveLayout').textContent=LAYOUTS.find(x=>x.id===draft.layout)?.name||'Cinematic';
      $('zuiLiveFinish').textContent=(draft.density==='compact'?'Compact':'Balanced')+' · '+(draft.surface==='midnight'?'Midnight':'Nebula');
      for(const el of layouts.querySelectorAll('button')){const on=el.dataset.layout===draft.layout;el.classList.toggle('is-selected',on);el.setAttribute('aria-pressed',String(on));}
      for(const el of swatches.querySelectorAll('button')){const on=el.dataset.color.toUpperCase()===draft.color;el.classList.toggle('is-selected',on);el.setAttribute('aria-pressed',String(on));}
      for(const section of [['zuiDensity','density'],['zuiSurface','surface']]){
        for(const el of $(section[0]).querySelectorAll('button')){const on=el.dataset.value===draft[section[1]];el.classList.toggle('is-selected',on);el.setAttribute('aria-pressed',String(on));}
      }
      picker.value=draft.color;
      if(!keepHex)hex.value=draft.color;
      hex.removeAttribute('aria-invalid');
    }
    async function submit(method){
      if(busy)return;
      if(!validHex(draft.color)){message('Please choose a valid color before saving.',true);return;}
      busy=true;$('zuiSave').disabled=true;$('zuiReset').disabled=true;
      message(method==='DELETE'?'Restoring original look…':'Saving your look…');
      try{
        const data=await request(method,method==='PUT'?draft:null);
        if(data.user_id)accountId=String(data.user_id);
        saved=Boolean(data.saved);
        draft=normalize(data.appearance);
        paint(draft,{force:true});
        refresh();message(method==='DELETE'?'Original Zorvi look restored.':'Saved! Your Zorvi appearance is now synced to your account.');
      }catch(error){message(error.message||'Unable to save appearance. Try again.',true)}
      finally{busy=false;$('zuiSave').disabled=false;$('zuiReset').disabled=false;}
    }
    $('zuiSave').addEventListener('click',()=>void submit('PUT'));
    $('zuiReset').addEventListener('click',()=>{draft={...DEFAULT};refresh();void submit('DELETE');});
    refresh();
    // Initial GET often resolves before profile data. If it doesn't, sync once and
    // update controls only when the user has not already edited the draft.
    let dirty=false;
    host.addEventListener('click',event=>{if(event.target.closest('button:not(#zuiSave):not(#zuiReset)'))dirty=true;});
    host.addEventListener('input',event=>{if(event.target===picker||event.target===hex)dirty=true;});
    void sync().then(result=>{if(result&&!dirty){draft=normalize(result.appearance);refresh();}});
  }
  window.ZorviAppearance={mountSettings:renderSettings,sync,apply:paint,safeColor,normalize,defaults:DEFAULT};
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>void sync(),{once:true});
  else void sync();
  window.addEventListener('pageshow',event=>{if(event.persisted)void sync();});
  if(['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())){
    const reapply=()=>paint(active,{fromServer:true});
    window.addEventListener('zorvi:site-style-changed',reapply);
    window.addEventListener('zorvi:browse-style-changed',reapply);
    window.addEventListener('storage',event=>{if(event.key==='zorvi:browse-style:v1'||event.key===null)reapply();});
  }
  window.addEventListener('storage',event=>{
    if(accountId!==null && event.key===`zorvi_appearance_v1_${accountId}` && event.newValue){
      try{paint(JSON.parse(event.newValue),{fromServer:true})}catch{}
    }
  });
})();
