 'use strict';
/* Zorvi Homepage Editor: independent of player and account management screens. */
(() => {
  const $=id=>document.getElementById(id);
  if(!$('zheList'))return;
  let sections=[],busy=false,loaded=false;
  const types={movie:'Movie',tv:'Series'};
  const builtinTitles={christmas:'CHRISTMAS UNDER THE STARS',space:'BEYOND THE STARS',thrillers:'ONE MORE TWIST',comedy:'A REASON TO LAUGH',family:'FAMILY MOVIE NIGHT',action:'FULL THROTTLE',acclaimed:'THE CRITICS’ CHOICE',fantasy:'WORLDS OF WONDER',drama:'STORIES TO GET LOST IN',classics:'TIMELESS CINEMA'};
  const make=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=String(text);return el;};
  const status=(msg,error=false)=>{const el=$('zheStatus');el.textContent=msg;el.classList.toggle('zhe-error',error);};
  async function request(url,method,body){
    const r=await fetch(url,{method:method||'GET',credentials:'same-origin',cache:'no-store',
      headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined,
      signal:AbortSignal.timeout(18000)});
    const data=await r.json().catch(()=>({}));
    if(!r.ok)throw new Error(data.error||`Request failed (${r.status})`);
    return data;
  }
  const label=(text,input)=>{const l=make('label','zhe-field');l.append(make('span','',text),input);return l;};
  const input=(value,max,placeholder)=>{const el=make('input');el.type='text';el.maxLength=max;el.value=value||'';el.placeholder=placeholder||'';return el;};
  async function searchTitles(row,query,results,button){
    button.disabled=true;results.replaceChildren(make('p','zhe-note','Searching…'));
    try{
      const data=await request('/api/search?q='+encodeURIComponent(query));
      const found=(data.results||[]).filter(item=>['movie','tv'].includes(item.media_type)&&Number.isSafeInteger(item.id)&&item.id>0).slice(0,12);
      results.replaceChildren();
      if(!found.length)results.append(make('p','zhe-note','No matching titles found.'));
      for(const item of found){
        const id=`${item.media_type}-${item.id}`,b=make('button','zhe-title-option',`${item.title||item.name} (${String(item.release_date||item.first_air_date||'').slice(0,4)||'—'}) · ${types[item.media_type]}`);
        b.type='button';b.disabled=row.media_ids.includes(id);
        b.addEventListener('click',()=>{if(row.media_ids.length>=12){status('Limit: 12 titles per custom collection.',true);return;}
          row.media_ids.push(id);render();status('Title added. Save homepage to publish changes.');});
        results.append(b);
      }
    }catch(e){results.replaceChildren(make('p','zhe-error',`Search unavailable: ${e.message}`));}
    finally{button.disabled=false;}
  }
  function render(){
    const host=$('zheList');host.replaceChildren();
    if(!sections.length)host.append(make('p','','No collections to edit.'));
    sections.forEach((row,index)=>{
      const card=make('section','zhe-card');
      const top=make('div','zhe-card-top');
      const name=make('strong','',`${index+1}. ${row.type==='custom'?'Custom collection':(builtinTitles[row.id]||row.id.replaceAll('-',' ').toUpperCase())}`);
      const controls=make('div','zhe-card-actions');
      for(const [text,step] of [['↑',-1],['↓',1]]){
        const b=make('button','refresh',text);b.type='button';b.title=step===-1?'Move up':'Move down';b.setAttribute('aria-label',`${step===-1?'Move up':'Move down'} ${row.title||row.id}`);
        b.disabled=index+step<0||index+step>=sections.length;
        b.addEventListener('click',()=>{const dest=index+step;[sections[index],sections[dest]]=[sections[dest],sections[index]];render();});controls.append(b);
      }
      const toggle=make('label','zhe-toggle');const checked=make('input');checked.type='checkbox';checked.checked=row.enabled!==false;
      checked.addEventListener('change',()=>{row.enabled=checked.checked;});toggle.append(checked,make('span','', 'Visible'));controls.append(toggle);
      if(row.type==='custom'){
        const remove=make('button','refresh','Delete');remove.type='button';remove.addEventListener('click',()=>{
          sections=sections.filter(s=>s!==row);render();status('Collection removed from draft. Save to apply.');});controls.append(remove);
      }
      top.append(name,controls);card.append(top);
      const fields=make('div','zhe-fields'),title=input(row.title,70,builtinTitles[row.id]||'Collection title'),desc=input(row.description,130,'Use original description');
      title.addEventListener('input',()=>{row.title=title.value;});desc.addEventListener('input',()=>{row.description=desc.value;});
      fields.append(label('Title (optional override for built-in rows)',title),label('Description',desc));card.append(fields);
      if(row.type==='custom'){
        const selected=make('div','zhe-tags');
        for(const id of row.media_ids){const pill=make('span','zhe-tag',id+' ');const remove=make('button','', '×');remove.type='button';remove.title=`Remove ${id}`;
          remove.addEventListener('click',()=>{row.media_ids=row.media_ids.filter(x=>x!==id);render();});pill.append(remove);selected.append(pill);}
        const count=make('p','zhe-note',`${row.media_ids.length}/12 titles selected — add movies or series using search below.`);
        const searchLine=make('div','zhe-search');const q=input('',80,'Search for a movie or series');const search=make('button','refresh','Find titles');search.type='button';const results=make('div','zhe-search-results');
        search.addEventListener('click',()=>{if(q.value.trim().length>=2)void searchTitles(row,q.value.trim(),results,search);else status('Enter at least two characters to search.',true);});
        q.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();search.click();}});
        searchLine.append(q,search);card.append(selected,count,searchLine,results);
      }
      host.append(card);
    });
    $('zheAdd').disabled=sections.filter(row=>row.type==='custom').length>=3;
  }
  async function load(){
    if(busy)return;busy=true;
    status('Loading your collections…');
    try{const r=await request('/api/admin/homepage');sections=(r.sections||[]).map(row=>({...row,media_ids:[...(row.media_ids||[])]}));loaded=true;render();status('Changes are saved only when you press Save homepage.');}
    catch(e){status(`Could not load homepage editor: ${e.message}`,true);}
    finally{busy=false;}
  }
  $('zheAdd').addEventListener('click',()=>{
    if(sections.filter(row=>row.type==='custom').length>=3)return;
    // Local ID is generated only for editorial configuration; no external provider ID.
    const id='custom-'+Math.random().toString(36).slice(2,11);
    sections.unshift({id,type:'custom',title:'Weekend picks',description:'Handpicked for your next movie night',enabled:true,media_ids:[]});
    render();status('Search and add at least one title, then save.');
  });
  $('zheSave').addEventListener('click',async()=>{
    if(!loaded||busy)return;
    const invalid=sections.find(row=>row.type==='custom'&&(!row.title.trim()||!row.description.trim()||!row.media_ids.length));
    if(invalid){status('Every custom collection needs a title, description and at least one title.',true);return;}
    busy=true;$('zheSave').disabled=true;status('Saving homepage…');
    try{const data=await request('/api/admin/homepage','PUT',{sections});sections=data.sections;render();status('Homepage saved. Visitors will see the updated collections when they refresh.');}
    catch(e){status(`Could not save: ${e.message}`,true);}
    finally{busy=false;$('zheSave').disabled=false;}
  });
  window.zorviLoadHomepage=load;
})();
