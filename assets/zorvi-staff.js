'use strict';
(() => {
  if(location.hostname!=='zorvi.onrender.com') return;
  const $=id=>document.getElementById(id);
  const labels={repair:'Movie & episode repairs',support:'Member support',playback:'Playback problems',
    community:'Community moderation',homepage:'Homepage plans',playlist:'Playlist plans',
    request:'Title & feature requests',general:'General operations'};
  const symbols={repair:'◈',support:'♡',playback:'▷',community:'♧',
    homepage:'✧',playlist:'▦',request:'✦',general:'◌'};
  const roleName={owner:'Site owner',support:'Support specialist',content_manager:'Content manager',
    moderator:'Community moderator',senior_admin:'Senior admin'};
  const roles={owner:Object.keys(labels),senior_admin:Object.keys(labels),
    support:['support','playback'],content_manager:['repair','playback','homepage','playlist','request'],
    moderator:['community','support']};
  const pages={dashboard:['Action Center','Your command center','Real tasks, clear ownership, and a better experience for every member.'],
    cases:['Work Queue','Work worth doing','Every report has an owner and a clear path to resolution.'],
    requests:['Member Requests','Made for the members','Help turn member ideas into real Zorvi improvements.'],
    playback:['Playback Monitor','Keep playback healthy','Understand problems and plan fixes using observed signals.'],
    announcements:['Announcement Studio','Make every update count','Write and review announcements before public release.'],
    team:['Team & Roles','The people behind Zorvi','Give your staff clear responsibilities and trusted access.'],
    activity:['Staff Activity','Every action matters','An accountable history of the work your team does.']};
  const st={role:'',permissions:[],view:'dashboard',casesPage:1,casesPages:1,
    requestPage:1,requestPages:1,team:[],currentCase:null,lastFocus:null,searchTimer:null,busy:false};
  const name=part=>labels[part]||part;
  const make=(tag,cls,value)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(value!==undefined)e.textContent=String(value);return e};
  const notice=(value,error=false)=>{const e=$('zscAlert');e.textContent=value;e.hidden=false;e.classList.toggle('is-error',error);
    clearTimeout(notice.timeoutId);notice.timeoutId=setTimeout(()=>{e.hidden=true},6500)};
  const fmt=time=>time?new Date(Number(time)).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'—';
  const num=n=>Number(n||0).toLocaleString();
  const showEmpty=(host,value)=>{host.replaceChildren(make('p','zsc-empty',value))};
  async function api(url,method='GET',body=null){
    const res=await fetch(url,{method,credentials:'same-origin',cache:'no-store',
      headers:body?{'Content-Type':'application/json','Accept':'application/json'}:{'Accept':'application/json'},
      body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(18000)});
    const data=await res.json().catch(()=>({}));
    if(!res.ok)throw Error(data.error||('Request failed ('+res.status+')'));
    return data;
  }
  const permitted=type=>st.permissions.includes(type);
  const activeTypes=()=>st.permissions.filter(x=>labels[x]);
  function withBusy(fn){
    if(st.busy)return;
    st.busy=true;Promise.resolve().then(fn).catch(e=>notice(e.message,true)).finally(()=>{st.busy=false});
  }
  function tag(text,type){
    return make('span','zsc-tag'+(type?' '+type:''),text);
  }
  function button(label,callback){
    const b=make('button','',label);b.type='button';b.addEventListener('click',callback);return b;
  }
  function itemCard(caseItem){
    const el=make('article','zsc-item');
    el.append(make('span','zsc-item-symbol',symbols[caseItem.type]||'✦'));
    const content=make('div','zsc-item-main');
    content.append(make('h3','zsc-item-title',caseItem.title));
    const tags=make('div','zsc-item-meta');
    tags.append(tag(name(caseItem.type)),tag(caseItem.status,caseItem.status),tag(caseItem.priority,caseItem.priority));
    content.append(tags);
    if(caseItem.description)content.append(make('p','zsc-item-description',caseItem.description.slice(0,200)+(caseItem.description.length>200?'…':'')));
    content.append(make('div','zsc-item-sub',
      'Assigned: '+(caseItem.assigned_email||'Unassigned')+' · Updated '+fmt(caseItem.updated_at)));
    el.append(content,button('Open →',()=>openCase(caseItem.id)));
    return el;
  }
  function navigate(next){
    if(!pages[next] || next==='requests'&&!permitted('request') ||
      next==='playback'&&!permitted('playback') || next==='announcements'&&!permitted('announcements') ||
      next==='activity'&&!permitted('audit'))return;
    st.view=next;
    Object.keys(pages).forEach(k=>$('view'+k[0].toUpperCase()+k.slice(1)).hidden=k!==next);
    document.querySelectorAll('[data-view]').forEach(b=>{
      b.classList.toggle('active',b.dataset.view===next);
      b.setAttribute('aria-current',b.dataset.view===next?'page':'false');
    });
    const [label,title,sub]=pages[next];
    $('currentCrumb').textContent=label.toUpperCase();
    $('zscTitle').textContent=title+'.';
    $('zscSubtitle').textContent=sub;
    $('zscNewCase').hidden=false;
    $('zscTimestamp').textContent='Last opened '+new Date().toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});
    const loaders={dashboard:loadDashboard,cases:loadCases,requests:loadRequests,
      playback:loadPlayback,announcements:loadAnnouncements,team:loadTeam,activity:loadAudit};
    Promise.resolve().then(loaders[next]).catch(e=>notice(e.message,true));
  }
  async function loadDashboard(){
    const data=await api('/api/staff/dashboard');
    const all=data.summary||[];
    const open=all.filter(r=>!['resolved','closed'].includes(r.status));
    $('metricOpen').textContent=num(open.reduce((a,b)=>a+Number(b.total||0),0));
    $('metricUrgent').textContent=num(open.filter(x=>['high','urgent'].includes(x.priority))
      .reduce((a,b)=>a+Number(b.total||0),0));
    $('metricOverdue').textContent=num(data.overdue);
    $('metricRequests').textContent=data.pending_requests==null?'—':num(data.pending_requests);
    const count=open.reduce((sum,c)=>sum+Number(c.total||0),0);
    $('navCases').textContent=num(count);
    const list=$('dashboardCases');list.replaceChildren();
    if(!data.recent?.length)return showEmpty(list,'Nothing awaiting your team yet. Create a task or ask members to report a problem.');
    data.recent.forEach(r=>list.append(itemCard(r)));
  }
  function fillCaseTypeOptions(){
    const types=activeTypes();for(const field of [$('caseType'),$('createCaseType')]){
      field.replaceChildren();
      if(field.id==='caseType')field.append(new Option('All permitted queues','all'));
      types.forEach(type=>field.append(new Option(name(type),type)));
    }
  }
  async function loadCases(){
    const query=new URLSearchParams({type:$('caseType').value||'all',status:$('caseStatus').value||'all',
      assigned:$('caseAssigned').value||'all',q:$('caseSearch').value.trim(),page:String(st.casesPage)});
    const data=await api('/api/staff/cases?'+query.toString());
    st.casesPage=data.page;st.casesPages=data.pages;
    $('casePage').textContent='Page '+data.page+' of '+data.pages+' · '+data.total+' task(s)';
    $('casePrev').disabled=data.page<=1;$('caseNext').disabled=data.page>=data.pages;
    const target=$('caseList');target.replaceChildren();
    if(!data.cases?.length)return showEmpty(target,'No work matches these filters.');
    data.cases.forEach(r=>target.append(itemCard(r)));
  }
  async function loadRequests(){
    const query=new URLSearchParams({status:$('requestStatus').value,page:String(st.requestPage)});
    const data=await api('/api/staff/requests?'+query);
    st.requestPage=data.page;st.requestPages=data.pages;
    $('requestPage').textContent='Page '+data.page+' of '+data.pages+' · '+data.total+' request(s)';
    $('requestPrev').disabled=data.page<=1;$('requestNext').disabled=data.page>=data.pages;
    const target=$('requestList');target.replaceChildren();
    if(!data.requests?.length)return showEmpty(target,'No requests in this category.');
    for(const r of data.requests){
      const card=make('article','zsc-item');card.append(make('span','zsc-item-symbol','✧'));
      const body=make('div','zsc-item-main');
      body.append(make('h3','zsc-item-title',r.title+(r.release_year?' ('+r.release_year+')':'')));
      const meta=make('div','zsc-item-meta');meta.append(tag(r.media_type==='tv'?'Series':r.media_type==='feature'?'Feature':'Movie'),tag(r.status,r.status));body.append(meta);
      if(r.note)body.append(make('p','zsc-item-description',r.note));
      body.append(make('div','zsc-item-sub','From '+(r.requester_email||'Former member')+' · '+fmt(r.created_at)));
      card.append(body);
      card.append(button(r.case_id?'View task →':'Track this request →',async()=>{
        try{
          const id=r.case_id||(await api('/api/staff/requests/'+r.id+'/track','POST',{})).id;
          await openCase(id);notice('Request is tracked in the staff queue.');
        }catch(e){notice(e.message,true)}
      }));
      target.append(card);
    }
  }
  async function loadPlayback(){
    const data=await api('/api/staff/playback?days='+$('playbackDays').value);
    const host=$('playbackRows');host.replaceChildren();
    if(!data.providers?.length){
      const row=make('tr'),cell=make('td','','No playback diagnostic events in this period.');
      cell.colSpan=8;row.append(cell);host.append(row);return;
    }
    for(const row of data.providers){
      const tr=make('tr');
      for(const key of ['provider','device','attempts','confirmed_starts','provider_errors','reported_failures','retries']){
        tr.append(make('td','',key==='provider'||key==='device'?row[key]:num(row[key])));
      }
      const td=make('td');
      td.append(button('Investigate',()=>openCreate('playback','Playback: '+row.provider+' ('+row.device+')',
        'Review provider errors and reported failures. Confirm the affected titles and reproduction steps before marking resolved.')));
      tr.append(td);host.append(tr);
    }
  }
  async function loadTeam(){
    const data=await api('/api/staff/team');
    st.team=data.team||[];
    const host=$('teamList');host.replaceChildren();
    if(!st.team.length)return showEmpty(host,'No staff accounts assigned yet.');
    for(const person of st.team){
      const card=make('article','zsc-item');
      card.append(make('span','zsc-item-symbol','♧'));
      const main=make('div','zsc-item-main');
      main.append(make('h3','zsc-item-title',person.email));
      main.append(make('div','zsc-item-meta'));
      main.lastChild.append(tag(roleName[person.role]||person.role));
      main.append(make('div','zsc-item-sub',num(person.open_cases)+' open assigned tasks'));
      card.append(main);
      if(data.owner && person.role!=='owner'){
        const field=make('label','zsc-role-control');
        const select=make('select');
        for(const option of data.roles)select.append(new Option(roleName[option]||option,option));
        select.value=person.role;
        select.addEventListener('change',async()=>{
          const previous=person.role;
          if(!confirm('Set '+person.email+' to '+(roleName[select.value]||select.value)+' in the Staff Center?')){
            select.value=previous;return;
          }
          select.disabled=true;
          try{await api('/api/staff/team/'+person.id+'/role','PUT',{role:select.value});
            notice('Staff Center role updated.');await loadTeam();}
          catch(e){select.value=previous;notice(e.message,true)}
          finally{select.disabled=false}
        });
        field.append(select);card.append(field);
      }
      host.append(card);
    }
  }
  async function loadAudit(){
    const data=await api('/api/staff/audit');
    const host=$('auditList');host.replaceChildren();
    if(!data.events?.length)return showEmpty(host,'No staff actions have been recorded yet.');
    for(const event of data.events){
      const card=make('article','zsc-item');
      card.append(make('span','zsc-item-symbol','◷'));
      const b=make('div','zsc-item-main');b.append(make('h3','zsc-item-title',event.action.replaceAll('_',' ')));
      b.append(make('div','zsc-item-sub',event.actor_email+' · '+fmt(event.at_ms)+' · #'+event.target_id));
      if(event.detail)b.append(make('p','zsc-item-description',event.detail));
      card.append(b);host.append(card);
    }
  }
  async function loadAnnouncements(){
    const data=await api('/api/staff/announcements');
    const host=$('draftList');host.replaceChildren();
    if(!data.drafts?.length)return showEmpty(host,'No drafts yet. Write the first update for your team.');
    for(const item of data.drafts){
      const card=make('article','zsc-message');
      const top=make('div','zsc-item-meta');top.append(tag(item.status,item.status),tag('Edited '+fmt(item.updated_at)));
      const title=make('input');title.value=item.title;title.maxLength=100;title.setAttribute('aria-label','Announcement headline');
      const desc=make('textarea');desc.value=item.body;desc.maxLength=360;desc.rows=4;desc.setAttribute('aria-label','Announcement message');
      const status=make('select');status.setAttribute('aria-label','Review status');
      for(const v of ['draft','review','approved','archived']){
        if(v==='approved'&&st.role!=='owner'&&item.status!=='approved')continue;
        status.append(new Option(v[0].toUpperCase()+v.slice(1),v));
      }
      status.value=item.status;
      if(st.role!=='owner'&&item.status==='approved')status.disabled=true;
      const save=button('Save draft',async()=>{
        save.disabled=true;
        try{await api('/api/staff/announcements/'+item.id,'PATCH',
          {title:title.value,body:desc.value,status:status.value});
          notice('Draft saved in staging. Nothing published publicly.');await loadAnnouncements();}
        catch(e){notice(e.message,true)}finally{save.disabled=false}
      });
      const wrap=make('div','zsc-form');wrap.append(top,title,desc,status,save);
      card.append(wrap);host.append(card);
    }
  }
  function openDialog(mode){
    st.lastFocus=document.activeElement;
    $('caseDialog').hidden=false;document.body.style.overflow='hidden';
    $('newCasePanel').hidden=mode!=='new';$('editCasePanel').hidden=mode!=='edit';
    $('dialogTitle').textContent=mode==='new'?'Create a staff task':'Staff case details';
    $('closeCase').focus({preventScroll:true});
  }
  function closeDialog(){
    $('caseDialog').hidden=true;document.body.style.overflow='';
    $('createCaseForm').reset();st.currentCase=null;
    if(st.lastFocus?.isConnected)st.lastFocus.focus({preventScroll:true});
  }
  function openCreate(type='',title='',description=''){
    openDialog('new');
    const f=$('createCaseForm');
    if(type&&[...$('createCaseType').options].some(o=>o.value===type))$('createCaseType').value=type;
    f.elements.title.value=title;f.elements.description.value=description;
    if(title)f.elements.description.focus({preventScroll:true});
    else f.elements.title.focus({preventScroll:true});
  }
  function thread(host,messages){
    host.replaceChildren();
    if(!messages?.length)return showEmpty(host,'No messages yet.');
    for(const m of messages){
      const el=make('article','zsc-message'+(m.sender_kind==='member'?' member':''));
      const line=make('div');line.append(make('strong','',m.author||m.sender||m.sender_kind||'Staff'),make('small','',fmt(m.created_at)));
      el.append(line,make('p','',m.body));host.append(el);
    }
  }
  async function openCase(id){
    openDialog('edit');
    $('caseDetails').textContent='Loading case details…';
    try{
      const [data,team]=await Promise.all([api('/api/staff/cases/'+id),api('/api/staff/team')]);
      st.currentCase=data.case;st.team=team.team||[];
      const c=data.case;
      $('dialogTitle').textContent='#'+c.id+' · '+c.title;
      $('caseDetails').replaceChildren();
      $('caseDetails').append(make('div','zsc-item-meta'));
      $('caseDetails').lastChild.append(tag(name(c.type)),tag(c.status,c.status),tag(c.priority,c.priority));
      $('caseDetails').append(make('p','',c.description||'No details added.'));
      $('caseDetails').append(make('div','zsc-item-sub','Created '+fmt(c.created_at)+' · '+(c.reporter_email?'Reported by '+c.reporter_email:'Staff-created task')));
      $('editStatus').value=c.status;$('editPriority').value=c.priority;$('editResolution').value=c.resolution||'';
      $('editDue').value=c.due_at?new Date(c.due_at).toISOString().slice(0,10):'';
      const sel=$('editAssignee');sel.replaceChildren(new Option('Unassigned',''));
      for(const person of st.team){
        const allowed=(roles[person.role]||[]).includes(c.type);
        if(allowed)sel.append(new Option(person.email,person.id));
      }
      sel.value=c.assigned_to||'';
      thread($('caseNotes'),data.notes||[]);
      const memberConversation=c.source_type==='member_report'&&Boolean(c.reporter_email);
      $('memberThread').hidden=!memberConversation;
      if(memberConversation)thread($('caseMessages'),data.messages||[]);
    }catch(e){notice(e.message,true);closeDialog()}
  }
  function onSubmit(form,fn){
    form.addEventListener('submit',async e=>{
      e.preventDefault();
      if(!form.reportValidity())return;
      const btn=e.submitter||form.querySelector('button[type="submit"]');
      if(btn)btn.disabled=true;
      try{await fn(form);notice('Saved successfully.');}
      catch(err){notice(err.message,true)}
      finally{if(btn)btn.disabled=false}
    });
  }
  onSubmit($('createCaseForm'),async form=>{
    const values=Object.fromEntries(new FormData(form));
    const r=await api('/api/staff/cases','POST',values);
    closeDialog();await loadDashboard();
    if(st.view==='cases')await loadCases();
    await openCase(r.id);
    notice('New case created and added to the work queue.');
  });
  onSubmit($('editCaseForm'),async form=>{
    const c=st.currentCase;if(!c)throw Error('No open case');
    const due=$('editDue').value;
    const ms=due?new Date(due+'T12:00:00').getTime():null;
    await api('/api/staff/cases/'+c.id,'PATCH',{
      status:$('editStatus').value,priority:$('editPriority').value,
      assigned_to:$('editAssignee').value||null,resolution:$('editResolution').value,due_at:ms
    });
    await openCase(c.id);if(st.view==='cases')await loadCases();await loadDashboard();
  });
  onSubmit($('noteForm'),async form=>{
    const c=st.currentCase;if(!c)throw Error('No open case');
    await api('/api/staff/cases/'+c.id+'/notes','POST',{body:form.elements.body.value});
    form.reset();await openCase(c.id);
  });
  onSubmit($('replyForm'),async form=>{
    const c=st.currentCase;if(!c)throw Error('No open case');
    await api('/api/staff/cases/'+c.id+'/reply','POST',{body:form.elements.body.value});
    form.reset();await openCase(c.id);notice('Reply sent to the member in the staging support inbox.');
  });
  onSubmit($('draftForm'),async form=>{
    const values=Object.fromEntries(new FormData(form));
    await api('/api/staff/announcements','POST',values);
    form.reset();await loadAnnouncements();
  });
  function wire(){
    document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>navigate(b.dataset.view)));
    document.querySelectorAll('[data-queue]').forEach(b=>b.addEventListener('click',()=>{
      if(!permitted(b.dataset.queue))return;
      $('caseType').value=b.dataset.queue;
      st.casesPage=1;
      navigate('cases');
      $('zscTitle').textContent=b.textContent.trim()+'.';
      $('zscSubtitle').textContent='Prioritize and resolve '+name(b.dataset.queue).toLowerCase()+' with clear assignments and history.';
    }));
    document.querySelectorAll('[data-go]').forEach(b=>b.addEventListener('click',()=>navigate(b.dataset.go)));
    $('refreshView').addEventListener('click',()=>navigate(st.view));
    $('zscNewCase').addEventListener('click',()=>openCreate());
    $('closeCase').addEventListener('click',closeDialog);
    $('caseDialog').addEventListener('click',e=>{if(e.target===$('caseDialog'))closeDialog()});
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('caseDialog').hidden){e.preventDefault();closeDialog()}});
    const filters=['caseType','caseStatus','caseAssigned'];
    filters.forEach(k=>$(k).addEventListener('change',()=>{st.casesPage=1;loadCases().catch(e=>notice(e.message,true))}));
    $('caseSearchBtn').addEventListener('click',()=>{st.casesPage=1;loadCases().catch(e=>notice(e.message,true))});
    $('caseSearch').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();st.casesPage=1;loadCases().catch(er=>notice(er.message,true))}});
    $('casePrev').addEventListener('click',()=>{if(st.casesPage>1){st.casesPage--;loadCases().catch(e=>notice(e.message,true))}});
    $('caseNext').addEventListener('click',()=>{if(st.casesPage<st.casesPages){st.casesPage++;loadCases().catch(e=>notice(e.message,true))}});
    $('requestStatus').addEventListener('change',()=>{st.requestPage=1;loadRequests().catch(e=>notice(e.message,true))});
    $('requestPrev').addEventListener('click',()=>{if(st.requestPage>1){st.requestPage--;loadRequests().catch(e=>notice(e.message,true))}});
    $('requestNext').addEventListener('click',()=>{if(st.requestPage<st.requestPages){st.requestPage++;loadRequests().catch(e=>notice(e.message,true))}});
    $('playbackDays').addEventListener('change',()=>loadPlayback().catch(e=>notice(e.message,true)));
  }
  async function boot(){
    wire();
    try{
      const info=await api('/api/staff/me');
      st.role=info.role;st.permissions=info.permissions||[];
      $('staffRole').textContent=roleName[info.role]||info.role;
      $('staffName').textContent=info.owner?'Site owner · complete control':'Authorized Zorvi staff';
      document.querySelectorAll('[data-permission]').forEach(el=>el.hidden=!permitted(el.dataset.permission));
      fillCaseTypeOptions();
      if(!activeTypes().length){$('zscNewCase').disabled=true}
      navigate('dashboard');
    }catch(e){
      notice('Unable to open Staff Center: '+e.message,true);
      $('zscNewCase').disabled=true;
      document.querySelectorAll('[data-view]').forEach(b=>b.disabled=true);
    }
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
