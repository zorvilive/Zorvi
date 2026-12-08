'use strict';
(() => {
  if(!['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())) return;
  const $=id=>document.getElementById(id);
  const unified=location.hostname.toLowerCase()==='zorvi.onrender.com';
  let workNav=null,workTabs=null,caseLoadVersion=0,ticketVersion=0,ticketSaving=false;
  const labels={repair:'Movie & episode repairs',support:'Member support',playback:'Playback problems',
    community:'Community moderation',homepage:'Homepage plans',playlist:'Playlist plans',
    request:'Title & feature requests',general:'General operations'};
  const symbols={repair:'◈',support:'♡',playback:'▷',community:'♧',
    homepage:'✧',playlist:'▦',request:'✦',general:'◌'};
  const roleName={owner:'Site owner',support:'Support specialist',content_manager:'Content manager',
    moderator:'Community moderator',senior_admin:'Senior admin'};
  const roles={owner:Object.keys(labels),senior_admin:Object.keys(labels),
    support:['support','playback','repair'],content_manager:['repair','playback','homepage','playlist','request'],
    moderator:['community','support']};
  const pages={dashboard:['Home','Your staff home','See new reports and tasks that need your attention.'],
    cases:['Tasks','Your task list','Open a task, assign an admin, and track the result.'],
    requests:['Movie & TV Requests','Member requests','Check suggestions from Zorvi members and track the ones your team will handle.'],
    playback:['Playback Problems','Playback issues','See the affected films and episodes, then fix their default server.'],
    team:['Team & Roles','Your staff team','See who is doing what and assign the right responsibilities.'],
    activity:['Activity History','Completed actions','A record of tasks, replies, role changes, and other staff actions.']};
  const st={role:'',permissions:[],view:'dashboard',casesPage:1,casesPages:1,
    requestPage:1,requestPages:1,team:[],currentCase:null,lastFocus:null,searchTimer:null,policyTarget:null,linkCaseId:null,busy:false};
  const name=part=>labels[part]||part;
  const progressName={new:'New',assigned:'Assigned',investigating:'In progress',
    waiting:'Waiting for reply',resolved:'Done',closed:'Closed'};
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
    const source={member_report:'Viewer report',manual:'Team task',title_request:'Member request'}[caseItem.source_type]||'Task';
    tags.append(tag(source),tag(name(caseItem.type)),tag(progressName[caseItem.status]||caseItem.status,caseItem.status),tag(caseItem.priority,caseItem.priority));
    content.append(tags);
    if(caseItem.description)content.append(make('p','zsc-item-description',caseItem.description.slice(0,200)+(caseItem.description.length>200?'…':'')));
    if(unified&&caseItem.media_type==='tv'&&Number(caseItem.season_number)>0&&Number(caseItem.episode_number)>0)content.append(make('div','zsc-item-sub','Season '+caseItem.season_number+' · Episode '+caseItem.episode_number));
    if(unified&&caseItem.owner_escalated_at){content.append(tag('Passed to owner','urgent'));if(caseItem.owner_escalation_reason)content.append(make('p','zsc-item-description',caseItem.owner_escalation_reason));}
    if(unified&&(caseItem.reported_provider||['repair','playback'].includes(caseItem.type)))content.append(make('div','zsc-item-sub','Reported server: '+(caseItem.reported_provider?namedProvider(caseItem.reported_provider):'Not identified')));
    content.append(make('div','zsc-item-sub',(unified?'':'Assigned: '+(caseItem.assigned_email||'Unassigned')+' · ')+'Updated '+fmt(caseItem.updated_at)));
    el.append(content,button('Open →',()=>openCase(caseItem.id)));
    return el;
  }
  // Keep the original permission-gated pages and handlers, but give staff one work entry.
  function setupWorkQueue(){
    if(!unified)return;
    const sidebar=document.querySelector('.zsc-nav');
    workNav=sidebar?.querySelector('[data-view="cases"]');
    if(!workNav)return;
    const reports=sidebar.querySelector('[data-source="member_report"]'),requests=sidebar.querySelector('[data-view="requests"]'),playback=sidebar.querySelector('[data-view="playback"]');
    workNav.id='workQueueNav';
    workNav.innerHTML='<span>▤</span> Work queue <b id="navCases">—</b>';
    workTabs=make('nav','zsc-work-tabs');workTabs.id='workQueueTabs';workTabs.hidden=true;workTabs.setAttribute('aria-label','Work queue categories');
    const all=make('button','','Tickets');all.type='button';all.dataset.view='cases';all.id='workQueueTasks';workTabs.append(all);
    // Reports are tickets, not another list of the same records.
    reports?.remove();playback?.remove();
    if(requests){requests.textContent='Requests';workTabs.append(requests);}
    // Keep non-ticket telemetry and existing maintenance tools available on demand,
    // without displaying viewer reports twice or navigating to another workspace.
    const diagnostics=make('details','zsc-ticket-diagnostics');diagnostics.id='ticketDiagnostics';diagnostics.hidden=true;
    diagnostics.append(make('summary','','Advanced playback diagnostics'));
    const body=make('div','zsc-diagnostics-body');
    const range=$('playbackDays').closest('label');body.append(range,$('playbackSignals'),$('sourcePolicyManager'));
    diagnostics.append(body);$('viewCases').append(diagnostics);
    diagnostics.addEventListener('toggle',()=>{if(diagnostics.open&&!diagnostics.hidden)void loadPlayback().catch(e=>notice(e.message,true));});
    $('playbackReports').closest('.zsc-panel').hidden=true;
    const ownerTab=make('button','','Owner inbox');ownerTab.type='button';ownerTab.id='ownerQueueTab';ownerTab.hidden=true;ownerTab.append(make('b','',''));ownerTab.addEventListener('click',()=>{if(st.role!=='owner')return;resetCaseFilters('all');st.ownerQueue=true;navigate('cases');});workTabs.append(ownerTab);
    $('viewCases').before(workTabs);
    const filters=document.querySelector('#viewCases .zsc-filters');
    if(filters){
      const detail=make('details','zsc-work-filters'),summary=make('summary','','More filters');
      const extra=make('div','zsc-work-extra');
      detail.append(summary,extra);
      // Keep search and progress visible; type, assignment and origin remain available on demand.
      $('caseAssigned').closest('label').hidden=true;
      for(const id of ['caseOrigin']){const label=$(id).closest('label');if(label)extra.append(label);}
      filters.after(detail);
      const option=new Option('Open work','open');$('caseStatus').prepend(option);$('caseStatus').value='open';
      $('caseStatus').querySelector('option[value="all"]').textContent='All work (including done)';
      const reset=make('button','zsc-outline','Reset filters');reset.type='button';
      reset.addEventListener('click',()=>{const ownerQueue=st.ownerQueue;resetCaseFilters($('caseOrigin').value==='member_report'?'member_report':'all');st.ownerQueue=ownerQueue;syncWorkNavigation();void loadCases().catch(e=>notice(e.message,true));});extra.append(reset);
    }
    const heading=$('viewCases').querySelector('h2');if(heading)heading.textContent='All tickets';
    $('caseType').closest('label').classList.add('zsc-ticket-type');
    const guide=$('viewCases').querySelector('.zsc-panel-top p');if(guide)guide.textContent='Every report and task is here. Open a ticket to handle it; use the type filter to narrow the list.';
    const dashboardGuide=$('viewDashboard').querySelector('.zsc-panel-top p');if(dashboardGuide)dashboardGuide.textContent='Open a ticket, fix it or pass it to the owner.';
    const requestMetric=$('metricRequests').closest('article');if(requestMetric)requestMetric.dataset.permission='request';
    const navLabel=document.querySelector('.zsc-side-label');if(navLabel)navLabel.textContent='WORKSPACE';
  }
  function resetCaseFilters(origin='all'){
    st.ownerQueue=false;
    $('caseOrigin').value=origin;$('caseType').value='all';$('caseStatus').value=unified?'open':'all';$('caseAssigned').value='all';
    if(unified)$('caseSearch').value='';
    st.casesPage=1;
  }
  function syncWorkNavigation(){
    if(!workTabs)return;
    const working=['cases','requests','playback'].includes(st.view);
    workTabs.hidden=!working;
    workNav.classList.toggle('active',working);
    if(working)workNav.setAttribute('aria-current','page');else workNav.removeAttribute('aria-current');
    workTabs.querySelectorAll('button').forEach(b=>{
      const selected=b.id==='ownerQueueTab'?st.view==='cases'&&st.ownerQueue:b.dataset.view==='cases'?st.view==='cases'&&!st.ownerQueue:b.dataset.view===st.view;
      b.classList.toggle('active',selected);b.setAttribute('aria-pressed',String(selected));b.removeAttribute('aria-current');
    });
    const header=$('zscTitle');if(working){header.textContent='Work queue';$('currentCrumb').textContent='WORK QUEUE';$('zscSubtitle').textContent='Manage tasks, reports and requests in one place.';}
    $('zscNewCase').hidden=!(st.view==='dashboard'||(st.view==='cases'&&!st.ownerQueue));
    const heading=$('viewCases').querySelector('h2');
    if(heading)heading.textContent=st.ownerQueue?'Owner inbox':'All tickets';
    const diagnostics=$('ticketDiagnostics');if(diagnostics){diagnostics.hidden=st.ownerQueue||!(permitted('playback')||permitted('repair'));if(diagnostics.hidden)diagnostics.open=false;}
    if(st.ownerQueue&&st.view==='cases')$('zscSubtitle').textContent='Reports escalated to you for further attention.';
  }
  function navigate(next){
    if(unified&&next==='playback'){resetCaseFilters('all');next='cases';}
    if(!pages[next] || next==='requests'&&!permitted('request') ||
      next==='playback'&&!permitted('playback') ||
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
    syncWorkNavigation();
    $('zscTimestamp').textContent='Last opened '+new Date().toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'});
    const loaders={dashboard:loadDashboard,cases:loadCases,requests:loadRequests,
      playback:loadPlayback,team:loadTeam,activity:loadAudit};
    Promise.resolve().then(loaders[next]).catch(e=>notice(e.message,true));
  }
  async function loadDashboard(){
    const data=await api('/api/staff/dashboard');
    const all=data.summary||[];
    const open=all.filter(r=>!['resolved','closed'].includes(r.status));
    $('metricOpen').textContent=num(open.reduce((a,b)=>a+Number(b.total||0),0));
    $('metricUrgent').textContent=num(open.filter(x=>['high','urgent'].includes(x.priority))
      .reduce((a,b)=>a+Number(b.total||0),0));
    $('metricOverdue').textContent=num(data.new_reports);
    $('metricRequests').textContent=data.pending_requests==null?'—':num(data.pending_requests);
    const count=open.reduce((sum,c)=>sum+Number(c.total||0),0);
    $('navCases').textContent=num(count);
    if(unified&&st.role==='owner')void refreshOwnerCount();
    const list=$('dashboardCases');list.replaceChildren();
    if(!data.recent?.length)return showEmpty(list,'Nothing awaiting your team yet. Create a task or ask members to report a problem.');
    data.recent.forEach(r=>list.append(itemCard(r)));
  }
  function fillCaseTypeOptions(){
    const types=activeTypes();for(const field of [$('caseType'),$('createCaseType')]){
      field.replaceChildren();
      if(field.id==='caseType')field.append(new Option('All types of work','all'));
      types.forEach(type=>field.append(new Option(name(type),type)));
    }
  }
  async function refreshOwnerCount(){
    try{const data=await api('/api/staff/cases?owner_queue=1&summary=1');const tab=$('ownerQueueTab');if(tab)tab.querySelector('b').textContent=data.total?String(data.total):'';}catch{/* Inbox itself surfaces errors. */}
  }
  async function loadCases(){
    const version=++caseLoadVersion;
    const query=new URLSearchParams({type:$('caseType').value||'all',status:$('caseStatus').value||'all',
      assigned:$('caseAssigned').value||'all',origin:$('caseOrigin').value||'all',
      q:$('caseSearch').value.trim(),page:String(st.casesPage)});
    if(unified&&st.ownerQueue)query.set('owner_queue','1');
    const data=await api('/api/staff/cases?'+query.toString());
    if(version!==caseLoadVersion)return;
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
      const actions=make('div','zsc-request-actions');
      actions.append(button(r.case_id?'View task →':'Track this request →',async()=>{
        try{
          const id=r.case_id||(await api('/api/staff/requests/'+r.id+'/track','POST',{})).id;
          await openCase(id);notice('Request is tracked in the staff queue.');
        }catch(e){notice(e.message,true)}
      }));
      const statusSelect=make('select');statusSelect.setAttribute('aria-label','Status for '+r.title);
      for(const option of ['pending','planned','added','declined'])
        statusSelect.append(new Option({pending:'Pending',planned:'Planned',added:'Added',declined:'Declined'}[option],option));
      statusSelect.value=r.status;
      const save=button('Save status',async()=>{
        if(statusSelect.value==='added'&&!confirm('Only mark Added if this movie or series really is available. This may notify the member. Continue?'))return;
        save.disabled=true;
        try{
          await api('/api/staff/requests/'+r.id+'/status','PATCH',{status:statusSelect.value});
          notice('Member request updated.');await loadRequests();
        }catch(e){notice(e.message,true)}finally{save.disabled=false}
      });
      actions.append(statusSelect,save);card.append(actions);target.append(card);
    }
  }
  const episodeLabel=item=>Number(item.season)>0&&Number(item.episode)>0
    ? 'Season '+item.season+' · Episode '+item.episode:'Entire title';
  const namedProvider=id=>providerNames[id]||id||'Server not specified';
  function choosePlaybackTitle(item,{fromReport=false}={}){
    const valid=['movie','tv'].includes(item.media_type)&&/^[1-9]\d{0,9}$/.test(String(item.media_id||''))&&
      Number(item.media_id)<=2147483647;
    const panel=$('sourcePolicyManager');
    panel.hidden=false;
    if(!valid){
      st.linkCaseId=fromReport?String(item.id):null;
      $('policySelection').textContent='Find the film or series from the report below, then choose a working server.';
      $('policySearch').value='';
      $('policySearch').focus({preventScroll:true});
      panel.scrollIntoView?.({behavior:'smooth',block:'start'});
      return;
    }
    st.linkCaseId=null;
    st.policyTarget={media_type:item.media_type,media_id:String(item.media_id),
      season:Number(item.season)||0,episode:Number(item.episode)||0,
      title:item.media_title||item.title||'Selected title',provider:item.reported_provider||item.provider||null};
    $('policyType').value=item.media_type;
    $('policyType').dispatchEvent(new Event('change'));
    $('policyId').value=String(item.media_id);
    $('policySeason').value=String(st.policyTarget.season);
    $('policyEpisode').value=String(st.policyTarget.episode);
    $('policyProvider').value=''; // Never assume an untested provider works.
    $('sourcePolicyForm').elements.reason.value='';
    $('policyScopeBox').hidden=item.media_type!=='tv'||!st.policyTarget.season;
    $('policyScope').value=st.policyTarget.season?'episode':'series';
    $('policySearch').value='';
    $('policySearchResults').replaceChildren();
    updateSelectionLabel();
    panel.scrollIntoView?.({behavior:'smooth',block:'start'});
    void readPolicy().catch(e=>notice(e.message,true));
  }
  function updateSelectionLabel(){
    const target=st.policyTarget;
    if(!target){
      $('policySelection').textContent='Choose a film or episode above, or search for a title.';
      return;
    }
    const scope=target.media_type==='tv'&&Number($('policySeason').value)>0
      ?' · Season '+$('policySeason').value+', episode '+$('policyEpisode').value
      :target.media_type==='tv'?' · Whole series':' · Film';
    const broken=target.provider?' · Reported problem on '+namedProvider(target.provider):'';
    $('policySelection').textContent=target.title+scope+broken;
  }
  function playbackCard(item,kind){
    const linked=Boolean(item.media_type&&item.media_id);
    const heading=linked?item.media_title:(item.title||'Title not identified');
    const card=make('article','zsc-playback-card');
    const top=make('div','zsc-playback-top');
    const content=make('div','zsc-playback-content');
    const line=make('div','zsc-item-meta');
    line.append(tag(item.media_kind|| (item.media_type==='movie'?'Movie':item.media_type==='tv'?'Series':'Title unknown')));
    if(linked&&Number(item.season)>0)line.append(tag(episodeLabel(item)));
    if(kind==='report'){
      line.append(tag(progressName[item.status]||item.status,item.status));
      if(item.reporter_guest)line.append(tag('Guest viewer'));
    }
    else line.append(tag('Viewer signal'));
    content.append(line,make('h3','zsc-playback-title',heading));
    if(kind==='report'){
      content.append(make('p','zsc-playback-detail',
        'Reported server: '+namedProvider(item.reported_provider)+
        ' · '+fmt(item.created_at)));
      if(item.description)content.append(make('p','zsc-playback-description',item.description));
      if(!linked)content.append(make('p','zsc-playback-hint',
        'This report was not linked to a title. Search for the film or series to attach it.'));
    }else{
      content.append(make('p','zsc-playback-detail',
        'Problem server: '+namedProvider(item.provider)+' · Device: '+String(item.device||'Unknown').replaceAll('_',' ')));
      const failures=Number(item.viewer_reports||0)+Number(item.provider_errors||0);
      content.append(make('p','zsc-playback-description',
        num(failures)+' reported problem'+(failures===1?'':'s')+
        ' ('+num(item.viewer_reports)+' viewer reports, '+num(item.provider_errors)+' player errors)'));
    }
    const actions=make('div','zsc-playback-actions');
    actions.append(button(linked?'Change default server':'Find this title',()=>{
      if(unified&&kind==='report')void openCase(item.id);else choosePlaybackTitle(item,{fromReport:kind==='report'});
    }));
    if(kind==='report')actions.append(button(unified?'Open ticket':'Read full report',()=>openCase(item.id)));
    top.append(content,actions);card.append(top);return card;
  }
  async function loadPlayback(){
    const data=await api('/api/staff/playback?days='+$('playbackDays').value);
    const reports=$('playbackReports'),signals=$('playbackRows');
    reports.replaceChildren();signals.replaceChildren();
    const reportRows=!unified&&Array.isArray(data.reports)?data.reports:[];
    const issueRows=Array.isArray(data.issues)?data.issues:[];
    $('playbackReportCount').textContent=reportRows.length+' report'+(reportRows.length===1?'':'s');
    $('playbackSignalCount').textContent=issueRows.length?'('+issueRows.length+')':'';
    if(unified){$('playbackSignals').open=true;}
    else if(!reportRows.length)showEmpty(reports,'No viewer playback reports for this period.');
    else reportRows.forEach(item=>reports.append(playbackCard(item,'report')));
    if(!issueRows.length)showEmpty(signals,'No reported player errors in this period.');
    else issueRows.forEach(item=>signals.append(playbackCard(item,'signal')));
  }
  async function searchPlaybackTitles(){
    const term=$('policySearch').value.trim();
    const host=$('policySearchResults');host.replaceChildren();
    if(term.length<3)return;
    const id=++st.searchTimer;
    const data=await api('/api/search?q='+encodeURIComponent(term));
    if(id!==st.searchTimer||$('policySearch').value.trim()!==term)return;
    const results=(Array.isArray(data.results)?data.results:[])
      .filter(item=>['movie','tv'].includes(item.media_type)&&Number.isInteger(Number(item.id))&&Number(item.id)>0)
      .slice(0,8);
    if(!results.length)return showEmpty(host,'No matching films or series. Try another title.');
    for(const item of results){
      const type=item.media_type,title=String(item.title||item.name||'Untitled').slice(0,180);
      const year=String(item.release_date||item.first_air_date||'').slice(0,4);
      const choice=button((type==='movie'?'Film':'Series')+' · '+title+(year?' ('+year+')':''),async()=>{
        const pending=st.linkCaseId;
        choosePlaybackTitle({media_type:type,media_id:String(item.id),media_title:title,
          season:0,episode:0});
        if(pending){
          try{
            await api('/api/staff/cases/'+pending+'/media','PATCH',{media_type:type,
              media_id:String(item.id),season:0,episode:0,media_title:title});
            notice('Film or series linked to the member report. You can now change its default server.');
            await loadPlayback();
          }catch(error){notice('Title selected, but linking the report failed: '+error.message,true)}
        }
      });
      host.append(choice);
    }
  }
  async function loadCandidates(){
    const search=$('memberLookup').value.trim().toLowerCase();
    if(search.length<3){showEmpty($('memberCandidates'),'Enter at least 3 characters to find existing accounts.');return}
    const result=await api('/api/staff/team/candidates?q='+encodeURIComponent(search));
    const host=$('memberCandidates');host.replaceChildren();
    if(!result.members?.length)return showEmpty(host,'No matching members without staff access.');
    for(const person of result.members){
      const card=make('article','zsc-item');
      card.append(make('span','zsc-item-symbol','＋'));
      const body=make('div','zsc-item-main');
      body.append(make('h3','zsc-item-title',person.email));
      body.append(make('div','zsc-item-sub','Registered Zorvi account · not currently an admin'));
      card.append(body);
      card.append(button('Make Support Admin',async()=>{
        if(!confirm('Give '+person.email+' access to the Zorvi Staff Center? They will not receive site source code.'))return;
        try{await api('/api/staff/team/'+person.id+'/access','PUT',{access:'admin',role:'support'});
          notice('Staff account created. You can adjust their role below.');
          $('memberLookup').value='';$('memberCandidates').replaceChildren();await loadTeam()}
        catch(e){notice(e.message,true)}
      }));
      host.append(card);
    }
  }
  async function loadTeam(){
    const data=await api('/api/staff/team');
    st.team=data.team||[];
    $('teamOwnerTools').hidden=!data.owner;
    const host=$('teamList');host.replaceChildren();
    if(!st.team.length)return showEmpty(host,'No staff accounts assigned yet.');
    for(const person of st.team){
      const card=make('article','zsc-item');
      card.append(make('span','zsc-item-symbol','♧'));
      const main=make('div','zsc-item-main');
      main.append(make('h3','zsc-item-title',person.email));
      const tags=make('div','zsc-item-meta');tags.append(tag(roleName[person.role]||person.role));
      main.append(tags,make('div','zsc-item-sub',num(person.open_cases)+' open assigned tasks'));
      card.append(main);
      if(data.owner&&person.role!=='owner'){
        const actions=make('div','zsc-team-actions');
        const select=make('select');select.setAttribute('aria-label','Staff role for '+person.email);
        for(const role of data.roles)select.append(new Option(roleName[role]||role,role));
        select.value=person.role;
        select.addEventListener('change',async()=>{
          const old=person.role;
          if(!confirm('Change '+person.email+' to '+(roleName[select.value]||select.value)+'?')){select.value=old;return}
          select.disabled=true;
          try{await api('/api/staff/team/'+person.id+'/role','PUT',{role:select.value});
            notice('Staff responsibilities updated.');await loadTeam()}
          catch(e){select.value=old;notice(e.message,true)}
          finally{select.disabled=false}
        });
        const remove=button('Remove admin access',async()=>{
          if(!confirm('Remove ALL Zorvi admin access from '+person.email+'? Their active sessions will be revoked and their tasks unassigned.'))return;
          remove.disabled=true;
          try{await api('/api/staff/team/'+person.id+'/access','PUT',{access:'member'});
            notice('Admin access removed. Their unfinished tasks are now unassigned.');await loadTeam()}
          catch(e){notice(e.message,true);remove.disabled=false}
        });
        actions.append(select,remove);card.append(actions);
      }
      host.append(card);
    }
  }
  const providerNames={stellar:'Stellar',cinesrc:'CineSrc',vidlink:'VidLink',
    embedwave:'EmbedWave',vidcore:'VidCore',vidsrc:'VidSrc',vidfast:'VidFast',
    vixsrc:'VixSrc',nontongo:'NontonGo',vidnest:'VidNest',superembed:'SuperEmbed','my-server':'My Media Server'};
  function policyInput(){
    const media_type=$('policyType').value,media_id=$('policyId').value.trim();
    if(!/^[1-9]\d{0,9}$/.test(media_id)||Number(media_id)>2147483647)
      throw Error('Enter the TMDB numeric movie or TV series ID.');
    const season=media_type==='movie'?0:Number($('policySeason').value);
    const episode=media_type==='movie'?0:Number($('policyEpisode').value);
    if(!Number.isInteger(season)||!Number.isInteger(episode)||season<0||season>999||
       episode<0||episode>999||(media_type==='tv'&&((season===0)!==(episode===0))))
      throw Error('For a series choose season and episode, or set both to 0 for the whole series.');
    return {media_type,media_id,season,episode,provider:$('policyProvider').value,
      reason:$('sourcePolicyForm').elements.reason.value};
  }
  async function readPolicy(){
    const input=policyInput();
    const data=await api('/api/staff/source-policy?'+new URLSearchParams({
      media_type:input.media_type,media_id:input.media_id}));
    const host=$('policyList');host.replaceChildren();
    if(!data.blocks?.length&&!data.defaults?.length)
      return showEmpty(host,'No title-specific settings. Zorvi uses its normal default and all configured providers remain selectable.');
    for(const setting of data.defaults||[]){
      const row=make('article','zsc-item');row.append(make('span','zsc-item-symbol','✦'));
      const body=make('div','zsc-item-main');
      body.append(make('h3','zsc-item-title','Default: '+(providerNames[setting.provider]||setting.provider)+' · '+
        (setting.season?'Season '+setting.season+', episode '+setting.episode:
          input.media_type==='movie'?'This movie':'Whole series')));
      body.append(make('p','zsc-item-description',setting.reason));
      body.append(make('div','zsc-item-sub','Updated '+fmt(setting.updated_at)));
      row.append(body);
      row.append(button('Reset default →',async()=>{
        if(!confirm('Remove this custom default? Zorvi will choose its normal source for this title.'))return;
        try{
          await api('/api/staff/source-default','PUT',{...setting,enabled:false});
          notice('Title-specific default removed.');await readPolicy();
        }catch(e){notice(e.message,true)}
      }));
      host.append(row);
    }
    for(const block of data.blocks||[]){
      const row=make('article','zsc-item');row.append(make('span','zsc-item-symbol','⊘'));
      const body=make('div','zsc-item-main');
      body.append(make('h3','zsc-item-title',(providerNames[block.provider]||block.provider)+' · '+
        (block.season?'Season '+block.season+', episode '+block.episode:'All episodes / movie')));
      body.append(make('p','zsc-item-description',block.reason));
      body.append(make('div','zsc-item-sub','Updated '+fmt(block.updated_at)));
      row.append(body);
      row.append(button('Restore →',async()=>{
        if(!confirm('Restore '+block.provider+' to the player for this title?'))return;
        try{await api('/api/staff/source-policy','PUT',{...block,disabled:false});notice('Server restored.');await readPolicy()}
        catch(e){notice(e.message,true)}
      }));
      host.append(row);
    }
  }
  async function savePolicy(disabled){
    const item=policyInput();
    if(!item.provider)throw Error('Choose the server you want to pause or restore.');
    if(disabled&&item.reason.trim().length<8)
      throw Error('Explain the confirmed playback problem in at least 8 characters.');
    if(disabled&&!confirm('Pause '+(providerNames[item.provider]||item.provider)+' for this title? Users will no longer see it as an available choice on new playback selections.'))return;
    if(!disabled&&!confirm('Restore this server for this movie or episode?'))return;
    await api('/api/staff/source-policy','PUT',{...item,disabled});
    notice(disabled?'The broken server has been paused for this title.':'Server restored.');
    await readPolicy();
  }
  async function saveDefault(enabled){
    const item=policyInput();
    if(enabled&&!item.provider)throw Error('Choose a server you have checked for this title.');
    if(enabled&&item.reason.trim().length<8)
      throw Error('Add a short reason (at least 8 characters) describing the playback issue or test.');
    const destination=item.media_type==='movie'?'this film':
      item.season?'season '+item.season+' episode '+item.episode:'this whole series';
    if(enabled&&!confirm('Set '+(providerNames[item.provider]||item.provider)+' as the first server for '+destination+'? Other sources remain available.'))return;
    if(!enabled&&!confirm('Remove the custom default for '+destination+'?'))return;
    await api('/api/staff/source-default','PUT',{...item,enabled});
    notice(enabled?'Default playback server saved for '+destination+'.':'Default reset to the normal Zorvi selection.');
    await readPolicy();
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
  function setupTicketPanel(){
    if(!unified)return;
    const parent=$('editCasePanel'),form=$('editCaseForm');
    const guide=$('viewDashboard').querySelectorAll('.zsc-guide p');if(guide[1])guide[1].textContent='Select Add a task to describe what needs fixing.';const routine=$('viewDashboard').querySelector('.zsc-notice');if(routine)routine.textContent='Open a ticket, test the issue, resolve it or pass it to the owner.';
    const actions=make('div','zsc-ticket-actions');actions.id='ticketActions';actions.hidden=true;
    form.before(actions);
    const fold=(label,nodes)=>{
      const detail=make('details','zsc-ticket-fold');detail.append(make('summary','',label));
      nodes[0].before(detail);nodes.forEach(node=>detail.append(node));return detail;
    };
    const notesHeading=$('caseNotes').previousElementSibling;
    // Preserve legacy DOM for existing handlers, but remove assignment and internal notes from the staged workflow.
    for(const node of [form,notesHeading,$('caseNotes'),$('noteForm')]){node.hidden=true;node.classList.add('zsc-ticket-retired');}
    const member=$('memberThread');const conversation=fold('Member conversation',[member]);
    const sync=()=>{conversation.hidden=member.hidden;};
    new MutationObserver(sync).observe(member,{attributes:true,attributeFilter:['hidden']});sync();
    parent.classList.add('zsc-ticket-compact');
  }
  function ticketTitlePicker(c,version){
    const panel=make('div','zsc-ticket-picker');panel.id='ticketTitlePicker';
    const valid=()=>version===ticketVersion&&st.currentCase?.id===c.id&&!$('caseDialog').hidden;
    const heading=make('h4','','Identify the affected title');panel.append(heading);
    const linked=['movie','tv'].includes(c.media_type)&&/^[1-9]\d{0,9}$/.test(String(c.media_id||''));
    let selected=linked?{media_type:c.media_type,media_id:String(c.media_id),media_title:c.media_title||c.title}:null;
    let searchVersion=0;
    const search=make('input');search.type='search';search.id='ticketTitleSearch';search.maxLength=100;search.placeholder='Search movie or series';
    search.value=(c.media_title||c.title||'').replace(/^Playback issue:\s*/i,'').slice(0,100);
    const results=make('div','zsc-ticket-results');results.id='ticketTitleResults';
    const message=make('p','zsc-ticket-status');message.setAttribute('role','status');
    const chosen=make('p','zsc-ticket-title');
    const episodes=make('div','zsc-two-fields');const season=make('input'),episode=make('input');
    for(const [label,input,id] of [['Season',season,'ticketSeason'],['Episode',episode,'ticketEpisode']]){
      input.type='number';input.min='1';input.max='999';input.step='1';input.id=id;const field=make('label','',label);field.append(input);episodes.append(field);
    }
    const link=button('Confirm affected title',async()=>{
      if(!valid()||ticketSaving||!selected)return;
      const s=selected.media_type==='tv'?Number(season.value):0,e=selected.media_type==='tv'?Number(episode.value):0;
      if(selected.media_type==='tv'&&(!Number.isInteger(s)||!Number.isInteger(e)||s<1||s>999||e<1||e>999)){message.textContent='Enter the exact reported season and episode.';return;}
      ticketSaving=true;link.disabled=true;$('closeCase').disabled=true;
      try{
        await api('/api/staff/cases/'+c.id+'/media','PATCH',{...selected,season:s,episode:e,...(c.type==='support'?{link_support_playback:true}:{})});
        ticketSaving=false;$('closeCase').disabled=false;
        if(valid())await openCase(c.id);
      }catch(e){if(valid())message.textContent=e.message;}
      finally{ticketSaving=false;$('closeCase').disabled=false;link.disabled=!selected;}
    });link.className='zsc-primary';link.id='ticketLinkTitle';
    const sync=()=>{chosen.textContent=selected?'Selected: '+selected.media_title:'Select the correct search result.';episodes.hidden=selected?.media_type!=='tv';link.disabled=!selected||ticketSaving;};
    const lookup=async()=>{
      const term=search.value.trim(),request=++searchVersion;
      results.replaceChildren();if(term.length<3){message.textContent='Enter at least 3 characters.';return;}
      message.textContent='Searching catalog…';
      try{
        const data=await api('/api/search?q='+encodeURIComponent(term));
        if(!valid()||request!==searchVersion||search.value.trim()!==term)return;
        const matches=(data.results||[]).filter(x=>['movie','tv'].includes(x.media_type)&&Number.isInteger(Number(x.id))&&Number(x.id)>0&&Number(x.id)<=2147483647).slice(0,8);
        message.textContent=matches.length?'Choose the correct title.':'No matching titles. Try another search.';
        for(const x of matches){
          const title=String(x.title||x.name||'Untitled').slice(0,180),year=String(x.release_date||x.first_air_date||'').slice(0,4);
          const choice=button((x.media_type==='movie'?'Film':'Series')+' · '+title+(year?' ('+year+')':''),()=>{
            if(ticketSaving||!valid())return;selected={media_type:x.media_type,media_id:String(x.id),media_title:title};season.value='';episode.value='';results.replaceChildren();message.textContent='';sync();
          });results.append(choice);
        }
      }catch(e){if(valid()&&request===searchVersion)message.textContent=e.message;}
    };
    const searchButton=button('Search',()=>void lookup());searchButton.id='ticketSearchButton';
    search.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();void lookup();}});
    const searchRow=make('div','zsc-ticket-search');searchRow.append(search,searchButton);
    const label=make('label','','Film or series');label.htmlFor=search.id;panel.append(label,searchRow,results,chosen,episodes,link,message);sync();
    return panel;
  }
  async function renderTicketActions(c,version){
    if(!unified)return;
    const host=$('ticketActions');host.replaceChildren();host.hidden=false;
    const closed=['resolved','closed'].includes(c.status),handedOff=Boolean(c.owner_escalated_at)&&st.role!=='owner';
    if(c.owner_escalated_at)host.append(make('p','zsc-ticket-status','Passed to owner'+(c.owner_escalation_reason?' · '+c.owner_escalation_reason:'')));
    if(handedOff)return;
    const type=c.media_type,id=String(c.media_id||''),season=Number(c.season_number||0),episode=Number(c.episode_number||0);
    const playbackAccess=permitted('repair')||permitted('playback');
    const supportReport=c.type==='support'&&c.source_type==='member_report';
    const playbackReport=playbackAccess&&(['repair','playback'].includes(c.type)||(supportReport&&Boolean(c.media_type&&c.media_id)));
    const linked=playbackReport&&
      ['movie','tv'].includes(type)&&/^[1-9]\d{0,9}$/.test(id)&&Number(id)<=2147483647;
    const exact=linked&&(type==='movie'||(Number.isInteger(season)&&Number.isInteger(episode)&&season>0&&episode>0&&season<=999&&episode<=999));
    let select,verified,change,pass,frame,previewHint,policyReady=false,testOpened=false,inlineFailed=false;
    const testProviders=new Set(['cinesrc','stellar','vidlink','embedwave','vidcore','vidsrc','vidfast','vixsrc','nontongo','vidnest','superembed']);
    const separateTestProviders=new Set(['stellar','vidlink']);
    const inlineProviders=new Set([...testProviders].filter(p=>!separateTestProviders.has(p)));
    const canVerify=()=>testProviders.has(select?.value)&&((inlineProviders.has(select.value)&&!inlineFailed)||testOpened);
    const status=make('p','zsc-ticket-status');status.setAttribute('role','status');
    const note=make('textarea','');note.id='ticketResolution';note.rows=2;note.maxLength=1200;note.placeholder='Briefly describe the fix or why owner help is needed';
    note.value=c.resolution||'';
    const valid=()=>version===ticketVersion&&st.currentCase?.id===c.id&&!$('caseDialog').hidden;
    const sync=()=>{
      if(!valid())return;
      resolve.disabled=closed||ticketSaving||note.value.trim().length<8;
      if(pass)pass.disabled=closed||ticketSaving;
      if(verified)verified.disabled=!canVerify()||ticketSaving;
      if(change)change.disabled=closed||ticketSaving||!policyReady||!canVerify()||!verified.checked||note.value.trim().length<8||note.value.trim().length>350;
    };
    const perform=async(saveDefault)=>{
      if(!valid()||ticketSaving||closed)return;
      const reason=note.value.trim();
      if(reason.length<8)return;
      if(saveDefault&&(!policyReady||!canVerify()||!verified?.checked||reason.length>350))return;
      const provider=saveDefault?select.value:null;
      if(!confirm(saveDefault?'Save the tested default for this '+(type==='movie'?'film':'episode')+' and resolve ticket #'+c.id+'?':'Mark ticket #'+c.id+' resolved?'))return;
      ticketSaving=true;sync();
      $('closeCase').disabled=true;
      let defaultSaved=false;
      try{
        if(saveDefault){
          await api('/api/staff/source-default','PUT',{media_type:type,media_id:id,season:type==='movie'?0:season,episode:type==='movie'?0:episode,provider,reason,enabled:true});
          defaultSaved=true;
        }
        await api('/api/staff/cases/'+c.id,'PATCH',{quick_resolve:true,status:'resolved',resolution:reason});
        ticketSaving=false;$('closeCase').disabled=false;
        closeDialog();notice(defaultSaved?'Default saved and ticket resolved.':'Ticket resolved.');
        try{if(st.view==='cases')await loadCases();else if(st.view==='playback')await loadPlayback();await loadDashboard();}
        catch(e){notice('Ticket resolved. Refresh the queue to see the updated status.',true);}
      }catch(e){
        if(valid())status.textContent=(defaultSaved?'Default was saved, but the ticket is still open. Use Resolve ticket to retry. ':'')+e.message;
        notice(defaultSaved?'Default saved; ticket resolution needs retry.':e.message,true);
      }finally{ticketSaving=false;$('closeCase').disabled=false;sync();}
    };
    const heading=make('h3','',playbackReport?'Playback repair':'Resolve ticket');host.append(heading);
    if(playbackReport)host.append(make('p','zsc-ticket-status','Reported server: '+(c.reported_provider?namedProvider(c.reported_provider):'Not identified')));
    if(playbackReport&&!exact&&!closed&&c.source_type==='member_report')host.append(ticketTitlePicker(c,version));
    if(supportReport&&playbackAccess&&!playbackReport&&!closed){
      const section=make('details','zsc-ticket-fold');section.id='ticketPlaybackTools';
      const summary=make('summary','','Playback tools — link a film or episode');
      section.append(summary,make('p','zsc-ticket-status','Use only if this report concerns a specific film or episode. General TV app or login problems do not need a server change.'),ticketTitlePicker(c,version));host.append(section);
    }
    if(linked){
      const title=make('p','zsc-ticket-title',c.media_title||c.title);
      if(type==='tv'&&exact)title.append(document.createTextNode(' · Season '+season+', episode '+episode));
      const titleCard=make('div','zsc-ticket-media');
      const poster=make('img','zsc-ticket-poster');poster.alt='';poster.hidden=true;poster.loading='lazy';poster.addEventListener('error',()=>{poster.hidden=true;});
      const titleCopy=make('div','');titleCopy.append(make('small','','REPORTED '+(type==='movie'?'MOVIE':'SERIES')),title);
      titleCard.append(poster,titleCopy);host.append(titleCard);
      void api('/api/media/'+type+'/'+id).then(data=>{if(!valid())return;const path=String(data?.poster_path||'');if(/^\/[a-zA-Z0-9_.-]{1,200}$/.test(path)){poster.src='https://image.tmdb.org/t/p/w185'+path;poster.hidden=false;}}).catch(()=>{});
      const link=make('a','zsc-ticket-test',exact?'Open full player ↗':'Open series details ↗');
      link.href=exact?('/watch/'+type+'/'+id+(type==='tv'?'?'+new URLSearchParams({season:String(season),episode:String(episode)}):'')):('/series/'+id);
      link.target='_blank';link.rel='noopener noreferrer';if(!exact||closed)host.append(link);
      if(exact&&!closed){
        const label=make('label','','Test playback server');select=make('select','');select.id='ticketProvider';select.append(new Option('Select a server to test',''));label.append(select);host.append(label);
        const playerBox=make('div','zsc-ticket-player');
        previewHint=make('p','zsc-ticket-player-hint','Select a server above to test the reported title here.');
        frame=make('iframe','zsc-ticket-frame');frame.id='ticketTestPlayer';frame.title='Playback test: '+(c.media_title||c.title);frame.hidden=true;frame.setAttribute('allow','autoplay; fullscreen; encrypted-media; picture-in-picture');frame.setAttribute('allowfullscreen','');frame.setAttribute('sandbox','allow-scripts allow-same-origin allow-presentation');
        const fallback=make('a','zsc-ticket-test','Open regular player ↗');fallback.id='ticketExternalTest';fallback.href=link.getAttribute('href');fallback.target='_blank';fallback.rel='noopener noreferrer';fallback.hidden=true;
        fallback.style.margin='0 12px 12px';
        const blockedTest=button('Mini player not working?',()=>{
          if(!valid()||!inlineProviders.has(select.value))return;
          inlineFailed=true;testOpened=false;verified.checked=false;frame.removeAttribute('src');frame.hidden=true;
          previewHint.hidden=false;previewHint.textContent='The protected preview may be incompatible with this server. This does not establish a playback failure for the title. Test using the separate player before confirming.';
          blockedTest.hidden=true;fallback.hidden=false;sync();
        });blockedTest.id='ticketInlineFailed';blockedTest.className='zsc-outline';blockedTest.hidden=true;
        blockedTest.style.margin='0 12px 12px';
        fallback.addEventListener('click',()=>{if(valid()&&select.value){testOpened=true;verified.checked=false;frame.removeAttribute('src');frame.hidden=true;blockedTest.hidden=true;previewHint.hidden=false;previewHint.textContent='Test '+namedProvider(select.value)+' in the separate player, then return to confirm actual playback.';sync();}});
        playerBox.append(previewHint,frame,blockedTest,fallback);host.append(playerBox);
        const check=make('label','zsc-ticket-check');verified=make('input','');verified.type='checkbox';verified.id='ticketVerified';check.append(verified,document.createTextNode('I tested this source and confirmed actual playback.'));host.append(check);
        select.addEventListener('change',()=>{
          testOpened=false;inlineFailed=false;verified.checked=false;frame.removeAttribute('src');frame.hidden=true;previewHint.hidden=false;fallback.hidden=!testProviders.has(select.value);blockedTest.hidden=true;
          const q=new URLSearchParams({type,id,season:String(type==='movie'?1:season),episode:String(type==='movie'?1:episode),provider:select.value});
          fallback.href='/staff/playback-test?'+q;
          if(separateTestProviders.has(select.value)){
            previewHint.textContent=namedProvider(select.value)+' has reported compatibility problems with the protected mini player. Test the exact selected source in the separate player, then confirm actual playback here.';
          }else if(inlineProviders.has(select.value)){
            q.set('staff_test','1');
            frame.src='/player/preview?'+q;frame.hidden=false;previewHint.hidden=true;blockedTest.hidden=false;
          }else previewHint.textContent=select.value?'Inline test unavailable for this server. Use the full player to inspect it.':'Select a server above to test the reported title here.';
          fallback.textContent='Test '+namedProvider(select.value)+' in separate player ↗';
          sync();
        });verified.addEventListener('change',sync);
        change=button('Save default & resolve',()=>void perform(true));change.className='zsc-primary';change.id='ticketSaveDefault';change.disabled=true;
      }else if(!exact)host.append(make('p','zsc-muted','An exact episode is not attached. Confirm the affected season and episode above before changing a default.'));
    }
    const resolution=make('label','','Resolution');resolution.append(note);host.append(resolution);
    const row=make('div','zsc-ticket-buttons');
    const resolve=button('Resolve ticket',()=>void perform(false));resolve.className=change?'zsc-outline':'zsc-primary';resolve.id='ticketResolve';
    if(change)row.append(change);row.append(resolve);
    if(!c.owner_escalated_at&&!closed){
      const ownerReview=st.role==='owner';
      pass=button(ownerReview?'Move to owner inbox':'Pass to owner',async()=>{
        if(!valid()||ticketSaving)return;
        if(!confirm(ownerReview?'Move this unresolved ticket to your owner inbox?':'Pass this unresolved ticket to the owner?'))return;
        ticketSaving=true;sync();$('closeCase').disabled=true;
        try{
          await api('/api/staff/cases/'+c.id,'PATCH',{pass_to_owner:true,reason:note.value.trim().slice(0,350),...(ownerReview?{owner_review:true}:{})});
          ticketSaving=false;$('closeCase').disabled=false;closeDialog();notice(ownerReview?'Ticket moved to your owner inbox.':'Ticket passed to the owner.');
          try{if(st.view==='cases')await loadCases();else if(st.view==='playback')await loadPlayback();await loadDashboard();}
          catch(e){notice('Ticket passed to owner. Refresh to update the queue.',true);}
        }catch(e){if(valid())status.textContent=e.message;notice(e.message,true);}
        finally{ticketSaving=false;$('closeCase').disabled=false;sync();}
      });pass.id='ticketPassOwner';pass.className='zsc-outline';row.append(pass);
    }
    host.append(row,status);
    if(closed){status.textContent='Already resolved or closed.';note.disabled=true;}
    note.addEventListener('input',sync);sync();
    if(change){
      status.textContent='Loading existing title settings…';
      try{
        const settings=await api('/api/staff/source-policy?'+new URLSearchParams({media_type:type,media_id:id}));
        if(!valid())return;
        const applicable=x=>Number(x.season||0)===0&&Number(x.episode||0)===0||Number(x.season)===season&&Number(x.episode)===episode;
        const blocked=new Set((settings.blocks||[]).filter(applicable).map(x=>x.provider));
        for(const value of settings.allowed_providers||[])if(!blocked.has(value)&&Object.hasOwn(providerNames,value))select.append(new Option(providerNames[value],value));
        policyReady=select.options.length>1;
        const defaults=(settings.defaults||[]).filter(applicable);
        const current=defaults.find(x=>Number(x.season)===season&&Number(x.episode)===episode)||defaults[0];
        status.textContent=policyReady?'Current default: '+(current?namedProvider(current.provider):'Zorvi automatic selection')+'. Select a server to test it above.':'No configured, available default choices for this title.';
      }catch(e){if(valid())status.textContent='Could not load title settings. '+e.message;}
      sync();
    }
  }
  function openDialog(mode){
    if($('caseDialog').hidden)st.lastFocus=document.activeElement;
    $('caseDialog').hidden=false;document.body.style.overflow='hidden';
    $('newCasePanel').hidden=mode!=='new';$('editCasePanel').hidden=mode!=='edit';
    $('dialogTitle').textContent=mode==='new'?'Create a staff task':'Staff case details';
    if(unified){$('ticketActions').replaceChildren();$('ticketActions').hidden=true;$('editCasePanel').querySelectorAll('.zsc-ticket-fold').forEach(d=>d.open=false);}
    $('closeCase').focus({preventScroll:true});
  }
  function closeDialog(){
    if(ticketSaving)return;
    ++ticketVersion;
    if(unified)$('ticketTestPlayer')?.remove();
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
    if(ticketSaving)return;
    const version=++ticketVersion;
    st.currentCase=null;
    openDialog('edit');
    $('caseDetails').textContent='Loading case details…';
    try{
      const [data,team]=await Promise.all([api('/api/staff/cases/'+id),unified?Promise.resolve({team:[]}):api('/api/staff/team')]);
      if(version!==ticketVersion||$('caseDialog').hidden)return;
      st.currentCase=data.case;st.team=team.team||[];
      const c=data.case;
      $('dialogTitle').textContent='#'+c.id+' · '+c.title;
      $('caseDetails').replaceChildren();
      $('caseDetails').append(make('div','zsc-item-meta'));
      $('caseDetails').lastChild.append(tag(name(c.type)),tag(progressName[c.status]||c.status,c.status),tag(c.priority,c.priority));
      $('caseDetails').append(make('p','',c.description||'No details added.'));
      $('caseDetails').append(make('div','zsc-item-sub','Created '+fmt(c.created_at)+' · '+(c.reporter_email?'Reported by '+c.reporter_email:c.reporter_guest?'Reported by guest viewer':'Staff-created task')));
      if(['repair','playback'].includes(c.type)&&(permitted('repair')||permitted('playback'))){
        const hasMedia=Boolean(c.media_type&&c.media_id);
        $('caseDetails').append(make('div','zsc-item-sub',hasMedia
          ?'Title: '+(c.media_title||c.title)+(c.season_number?' · Season '+c.season_number+', episode '+c.episode_number:'')+
            ' · Reported server: '+namedProvider(c.reported_provider)
          :'Film or series not linked to this report yet.'));
        if(!unified)$('caseDetails').append(button(hasMedia?'Open advanced playback tools':'Find the affected film or series',()=>{
          closeDialog();navigate('playback');
          choosePlaybackTitle({id:c.id,media_type:c.media_type,media_id:c.media_id,
            media_title:c.media_title||c.title,season:c.season_number,episode:c.episode_number,
            reported_provider:c.reported_provider},{fromReport:true});
        }));
      }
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
      if(unified)void renderTicketActions(c,version).catch(e=>notice(e.message,true));
    }catch(e){if(version===ticketVersion){notice(e.message,true);closeDialog()}}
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
    form.reset();await openCase(c.id);notice('Reply sent to the member in their private Zorvi report inbox.');
  });
  function wire(){
    setupWorkQueue();
    setupTicketPanel();
    document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>{
      if(b.dataset.view==='cases'){
        resetCaseFilters('all');
      }
      navigate(b.dataset.view);
    }));
    document.querySelectorAll('[data-source]').forEach(b=>b.addEventListener('click',()=>{
      resetCaseFilters(b.dataset.source);
      navigate('cases');
      if(unified){syncWorkNavigation();return;}
      $('zscTitle').textContent='Member reports.';
      $('zscSubtitle').textContent='Member reports appear automatically. Open one to investigate or reply.';
      document.querySelectorAll('[data-view]').forEach(el=>{el.classList.remove('active');el.removeAttribute('aria-current')});
      b.classList.add('active');
      b.setAttribute('aria-current','page');
    }));
    document.querySelectorAll('[data-go]').forEach(b=>b.addEventListener('click',()=>{if(unified&&b.dataset.go==='cases')resetCaseFilters('all');navigate(b.dataset.go);}));
    $('refreshView').addEventListener('click',()=>navigate(st.view));
    $('zscNewCase').addEventListener('click',()=>openCreate());
    $('closeCase').addEventListener('click',closeDialog);
    $('caseDialog').addEventListener('click',e=>{if(e.target===$('caseDialog'))closeDialog()});
    document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('caseDialog').hidden){e.preventDefault();closeDialog()}});
    const filters=['caseType','caseStatus','caseAssigned','caseOrigin'];
    filters.forEach(k=>$(k).addEventListener('change',()=>{st.casesPage=1;syncWorkNavigation();loadCases().catch(e=>notice(e.message,true))}));
    $('caseSearchBtn').addEventListener('click',()=>{st.casesPage=1;loadCases().catch(e=>notice(e.message,true))});
    $('caseSearch').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();st.casesPage=1;loadCases().catch(er=>notice(er.message,true))}});
    $('casePrev').addEventListener('click',()=>{if(st.casesPage>1){st.casesPage--;loadCases().catch(e=>notice(e.message,true))}});
    $('caseNext').addEventListener('click',()=>{if(st.casesPage<st.casesPages){st.casesPage++;loadCases().catch(e=>notice(e.message,true))}});
    $('requestStatus').addEventListener('change',()=>{st.requestPage=1;loadRequests().catch(e=>notice(e.message,true))});
    $('requestPrev').addEventListener('click',()=>{if(st.requestPage>1){st.requestPage--;loadRequests().catch(e=>notice(e.message,true))}});
    $('requestNext').addEventListener('click',()=>{if(st.requestPage<st.requestPages){st.requestPage++;loadRequests().catch(e=>notice(e.message,true))}});
    $('playbackDays').addEventListener('change',()=>loadPlayback().catch(e=>notice(e.message,true)));
    $('searchMembers').addEventListener('click',()=>loadCandidates().catch(e=>notice(e.message,true)));
    $('memberLookup').addEventListener('keydown',e=>{
      if(e.key==='Enter'){e.preventDefault();loadCandidates().catch(err=>notice(err.message,true))}
    });
    $('policyType').addEventListener('change',()=>{
      const movie=$('policyType').value==='movie';
      $('policySeason').disabled=movie;$('policyEpisode').disabled=movie;
      if(movie){$('policySeason').value='0';$('policyEpisode').value='0'}
    });
    $('policyType').dispatchEvent(new Event('change'));
    $('policyProvider').append(new Option('Select a verified working server',''));
    for(const [value,label] of Object.entries(providerNames))
      $('policyProvider').append(new Option(label,value));
    $('policySearch').addEventListener('input',()=>{
      st.searchTimer++;
      if(st.searchTimeout)clearTimeout(st.searchTimeout);
      st.searchTimeout=setTimeout(()=>searchPlaybackTitles().catch(e=>notice(e.message,true)),260);
    });
    $('policyScope').addEventListener('change',()=>{
      const target=st.policyTarget;if(!target)return;
      const episode=$('policyScope').value==='episode'&&target.season>0;
      $('policySeason').value=String(episode?target.season:0);
      $('policyEpisode').value=String(episode?target.episode:0);
      updateSelectionLabel();
    });
    for(const key of ['policyType','policyId','policySeason','policyEpisode'])
      $(key).addEventListener('change',updateSelectionLabel);
    $('sourcePolicyForm').addEventListener('submit',event=>{
      event.preventDefault();savePolicy(true).catch(e=>notice(e.message,true));
    });
    $('restoreProvider').addEventListener('click',()=>savePolicy(false).catch(e=>notice(e.message,true)));
    $('checkPolicy').addEventListener('click',()=>readPolicy().catch(e=>notice(e.message,true)));
    $('setDefaultProvider').addEventListener('click',()=>saveDefault(true).catch(e=>notice(e.message,true)));
    $('resetDefaultProvider').addEventListener('click',()=>saveDefault(false).catch(e=>notice(e.message,true)));
  }
  async function boot(){
    wire();
    try{
      const info=await api('/api/staff/me');
      st.role=info.role;st.permissions=info.permissions||[];
      $('staffRole').textContent=roleName[info.role]||info.role;
      $('staffName').textContent=info.owner?'Site owner · complete control':'Authorized Zorvi staff';
      document.querySelectorAll('[data-permission]').forEach(el=>el.hidden=!permitted(el.dataset.permission));
      $('sourcePolicyManager').hidden=!(permitted('playback')||permitted('repair'));
      fillCaseTypeOptions();
      if(!activeTypes().length){$('zscNewCase').disabled=true}
      if(unified&&st.role==='owner'){$('ownerQueueTab').hidden=false;if(new URLSearchParams(location.search).get('owner_queue')==='1'){$('ownerQueueTab').click();void refreshOwnerCount();}else navigate('dashboard');}
      else navigate('dashboard');
    }catch(e){
      notice('Unable to open Staff Center: '+e.message,true);
      $('zscNewCase').disabled=true;
      document.querySelectorAll('[data-view]').forEach(b=>b.disabled=true);
    }
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
