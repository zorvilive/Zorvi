'use strict';
(() => {
  const $=id=>document.getElementById(id);
  const form=$('editorForm');
  let entries=[], selected=null, busy=false;
  const el=(tag,cls,content)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(content!==undefined)n.textContent=content;return n;};
  const field=name=>form.elements.namedItem(name);
  function status(message,error=false){$('message').textContent=message;$('message').classList.toggle('error',error);}
  async function api(path,method='GET',body){
    const response=await fetch(path,{method,credentials:'same-origin',cache:'no-store',
      headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined});
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw Error(data.error || `Request failed (${response.status})`);
    return data;
  }
  const localValue=iso=>{if(!iso)return '';const date=new Date(iso);if(!Number.isFinite(date.getTime()))return '';const local=new Date(date.getTime()-date.getTimezoneOffset()*60000);return local.toISOString().slice(0,16);};
  function addSource(source={}){
    if($('sources').children.length>=6){status('Maximum six sources per listing.',true);return;}
    const wrap=el('div','source-row');
    const head=el('div','source-title',`Source ${$('sources').children.length+1}`);
    const remove=el('button','','Remove');remove.type='button';remove.addEventListener('click',()=>{wrap.remove();renumber();});
    head.append(remove);
    const type=el('select');type.setAttribute('aria-label','Source type');
    for(const [value,label] of [['iframe','Approved embed'],['hls','HLS (.m3u8)'],['mp4','MP4'],['webm','WebM'],['external','External provider link']])type.add(new Option(label,value));
    type.value=source.type||'iframe';
    const label=el('input');label.placeholder='Source label';label.maxLength=60;label.value=source.label||'';
    const provider=el('input');provider.placeholder='Provider (e.g. authorized TimStreams partner)';provider.maxLength=70;provider.value=source.provider||'';
    const url=el('input');url.type='url';url.placeholder='https://provider.example/authorized-embed';url.required=true;url.value=source.url||'';
    const fields=el('div','two');const first=el('label','', 'Source type');first.append(type);const second=el('label','', 'Server name');second.append(label);fields.append(first,second);
    const providerLabel=el('label','', 'Provider name');providerLabel.append(provider);
    const urlLabel=el('label','', 'HTTPS stream or player URL');urlLabel.append(url);
    wrap.append(head,fields,providerLabel,urlLabel);wrap._get=()=>({type:type.value,label:label.value,provider:provider.value,url:url.value});
    $('sources').append(wrap);renumber();
  }
  function renumber(){[...$('sources').children].forEach((item,i)=>{item.querySelector('.source-title').firstChild.textContent=`Source ${i+1}`;});}
  function reset(){selected=null;form.reset();$('sources').replaceChildren();$('formTitle').textContent='Add a broadcast';$('editFlag').textContent='NEW';$('save').textContent='Publish listing';$('delete').hidden=true;field('enabled').checked=true;field('rightsCleared').checked=false;}
  function edit(item){
    selected=item.id;
    for(const key of ['kind','status','title','sport','league','summary','provider','artwork'])field(key).value=item[key]||'';
    field('startsAt').value=localValue(item.startsAt);
    for(const key of ['ppv','featured','enabled','rightsCleared'])field(key).checked=item[key]===true;
    $('sources').replaceChildren();for(const source of item.sources||[])addSource(source);
    $('formTitle').textContent='Edit listing';$('editFlag').textContent='EDITING';$('save').textContent='Save changes';$('delete').hidden=false;
    document.querySelector('.editor').scrollIntoView({behavior:'smooth',block:'start'});
  }
  function render(){
    const needle=$('listSearch').value.trim().toLowerCase();
    const rows=entries.filter(x=>[x.title,x.sport,x.league,x.provider].join(' ').toLowerCase().includes(needle));
    const host=$('list');host.replaceChildren();
    if(!rows.length){host.append(el('div','empty','No listings match your search.'));return;}
    for(const item of rows){
      const row=el('article','item');const info=el('div');
      info.append(el('span',item.status==='live'?'tag live':'tag',item.status==='live'?'● LIVE':item.kind==='channel'?'24/7 CHANNEL':item.ppv?'PPV':'EVENT'));
      info.append(el('h3','',item.title));
      info.append(el('small','',[item.sport||'Other',`${item.sourceCount} source${item.sourceCount===1?'':'s'}`,item.enabled?'Published':'Hidden'].join(' · ')));
      const button=el('button','','Edit');button.type='button';button.addEventListener('click',()=>edit(item));
      row.append(info,button);host.append(row);
    }
  }
  async function load(){
    try{const data=await api('/api/admin/live/items');entries=data.entries||[];render();status(`${entries.length} administrator-managed listings loaded.`);}
    catch(error){status(error.message,true);$('list').replaceChildren(el('div','empty','Unable to load your listings.'));}
  }
  function payload(){
    const kind=field('kind').value;
    if(kind==='event'&&!field('startsAt').value)throw Error('An event needs a start date and time.');
    return {kind,status:field('status').value,title:field('title').value,
      sport:field('sport').value,league:field('league').value,summary:field('summary').value,
      provider:field('provider').value,artwork:field('artwork').value,
      startsAt:kind==='event'?new Date(field('startsAt').value).toISOString():null,
      ppv:field('ppv').checked,featured:field('featured').checked,enabled:field('enabled').checked,
      rightsCleared:field('rightsCleared').checked,
      sources:[...$('sources').children].map(x=>x._get()).filter(s=>s.url.trim())};
  }
  form.addEventListener('submit',async event=>{
    event.preventDefault();if(busy)return;busy=true;$('save').disabled=true;
    try{
      const data=payload();const path=selected?'/api/admin/live/items/'+encodeURIComponent(selected):'/api/admin/live/items';
      await api(path,selected?'PUT':'POST',data);status(selected?'Broadcast updated successfully.':'New broadcast added.');reset();await load();
    }catch(error){status(error.message,true);}finally{busy=false;$('save').disabled=false;}
  });
  $('delete').addEventListener('click',async()=>{
    if(!selected||busy)return;
    const item=entries.find(x=>x.id===selected);
    if(!confirm(`Delete “${item?.title||'this broadcast'}” from Zorvi?`))return;
    busy=true;
    try{await api('/api/admin/live/items/'+encodeURIComponent(selected),'DELETE');reset();await load();status('Broadcast deleted.');}
    catch(error){status(error.message,true);}finally{busy=false;}
  });
  $('newEntry').addEventListener('click',()=>{reset();document.querySelector('.editor').scrollIntoView({behavior:'smooth'});});
  $('reset').addEventListener('click',reset);
  $('addSource').addEventListener('click',()=>addSource());
  $('listSearch').addEventListener('input',render);
  reset();void load();
})();
