'use strict';
/* Dedicated Zorvi account page. Renders one route at a time, never mixes users. */
(() => {
  const $ = id => document.getElementById(id);
  const route = location.pathname.replace(/\/$/,'') || '/profile';
  let profile, history = [], settings, list = [];
  const api = async (url, options={}) => {
    const response = await fetch(url,{credentials:'same-origin',cache:'no-store',...options,
      headers:{...(options.body?{'Content-Type':'application/json'}:{}),...options.headers}});
    const payload=await response.json().catch(()=>({}));
    if (!response.ok) throw new Error(payload.error || `Request failed (${response.status})`);
    return payload;
  };
  const elt = (tag, css='', text) => {
    const element = document.createElement(tag); if (css) element.className=css;
    if (text !== undefined) element.textContent=String(text); return element;
  };
  const area = $('routeContent');
  const label = {
    '/profile':['Your viewing universe','Your saved stories and real viewing activity.'],
    '/profile/continue':['Continue Watching','Pick up where you actually left off.'],
    '/profile/history':['Watch History','Your viewing activity, most recent first.'],
    '/profile/movies':['Movies Watched','Films you have completed.'],
    '/profile/series':['TV Shows Watched','Individual episodes you have completed.'],
    '/profile/settings':['Account Settings','Make your Zorvi experience yours.']
  };
  const movieHref = row => row.media_type === 'tv'
    ? `/watch/tv/${row.media_id}?season=${row.season_number}&episode=${row.episode_number}`
    : `/watch/movie/${row.media_id}`;
  function header(title,description) {
    const head=elt('header','route-heading'); head.append(elt('h2','',title),elt('p','muted',description)); return head;
  }
  function empty(message){return elt('div','empty',message)}
  function card(row, kind='progress') {
    const box=elt('a','media-card glass'); box.href=kind==='saved'
      ? (/^tv-\d+$/.test(row.id)?`/series/${row.id.slice(3)}`:`/movie/${row.id.slice(6)}`)
      : movieHref(row);
    const image=elt('img'); image.loading='lazy'; image.alt='';
    let poster='';
    if(kind==='saved'){
      const match=typeof row.image==='string' && /^https:\/\/image\.tmdb\.org\/t\/p\/(?:w500|w780|w1280)\/[A-Za-z0-9_.-]+$/.test(row.image);
      poster=match?row.image:'';
    } else if (/^\/[A-Za-z0-9_.-]+$/.test(row.poster_path || '')) {
      poster=`https://image.tmdb.org/t/p/w500${row.poster_path}`;
    }
    if (poster) image.src=poster;
    else {image.style.display='none';box.style.minHeight='135px';}
    box.append(image,elt('h3','',row.title||'Untitled'));
    if(kind==='saved'){box.append(elt('p','muted',row.type||''));}
    else {
      const episode=row.media_type==='tv' ? `S${row.season_number} · E${row.episode_number}${row.episode_title?' · '+row.episode_title:''}` : 'Movie';
      box.append(elt('p','muted',episode));
      if(row.duration_seconds>0){
        const percentage=Math.min(100,Math.max(0,row.position_seconds/row.duration_seconds*100));
        const track=elt('div','progress-track');const fill=elt('div','progress-value');fill.style.width=`${percentage}%`;track.append(fill);box.append(track);
        box.append(elt('p','muted',row.completed?'Completed':`${Math.floor(row.position_seconds/60)} min of ${Math.ceil(row.duration_seconds/60)} min`));
      }
      box.append(elt('span','action',row.completed?'Watch again':row.duration_seconds>0?'Resume':'Open player'));
    }
    return box;
  }
  function section(title,rows,emptyText,link='',kind='progress'){
    const wrap=elt('section','section');const top=elt('div','section-title');top.append(elt('h3','',title));
    if(link){const a=elt('a','', 'View all');a.href=link;top.append(a);}wrap.append(top);
    if (!rows.length) {wrap.append(empty(emptyText));return wrap;}
    const grid=elt('div','media-grid');rows.forEach(row=>grid.append(card(row,kind)));wrap.append(grid);return wrap;
  }
  function stats(){
    const movies=history.filter(x=>x.media_type==='movie'&&x.completed).length;
    const episodes=history.filter(x=>x.media_type==='tv'&&x.completed).length;
    const minutes=history.reduce((total,x)=>total+(Number(x.position_seconds)||0),0)/60;
    const grid=elt('div','stat-grid');
    [[movies,'Movies completed'],[episodes,'Episodes completed'],[Math.floor(minutes),'Minutes of recorded progress']].forEach(([value,label])=>{
      const tile=elt('div','stat glass');tile.append(elt('b','',value),elt('span','',label));grid.append(tile);
    });return grid;
  }
  const unfinished=()=>history.filter(x=>!x.completed&&(x.duration_seconds===0||x.position_seconds>=5));
  function overview(){area.append(header(...label[route]),stats(),section('Continue Watching',unfinished().slice(0,6),'Movies and episodes you start will appear here.','/profile/continue'),section('Recently Watched',history.slice(0,6),'No recorded viewing history yet.','/profile/history'),section('My List',list.slice(0,6),'You have not saved anything yet.','/my-list','saved'));}
  function filteredView(){
    const items=route.endsWith('/continue')?unfinished():route.endsWith('/movies')?history.filter(x=>x.media_type==='movie'&&x.completed):route.endsWith('/series')?history.filter(x=>x.media_type==='tv'&&x.completed):history;
    area.append(header(...(label[route]||label['/profile'])),section('',items,'Nothing to show here yet.'));
  }
  function settingsView(){
    area.append(header(...label[route]));const form=elt('form','settings-form glass');
    const labelName=elt('label','','Display name');labelName.htmlFor='displayName';const name=elt('input');name.type='text';name.id='displayName';name.maxLength=40;name.value=settings.display_name||'';form.append(labelName,name);
    const toggles=[['autoplay_next','Automatically play the next episode'],['reduced_motion','Reduce animations']];const elements={};
    for(const [key,title] of toggles){const label=elt('label','check');const check=elt('input');check.type='checkbox';check.checked=Boolean(settings[key]);label.append(check,elt('span','',title));form.append(label);elements[key]=check;}
    const submit=elt('button','btn','Save settings');submit.type='submit';const status=elt('p','form-message');status.setAttribute('role','status');form.append(submit,status);
    form.addEventListener('submit',async event=>{event.preventDefault();submit.disabled=true;status.textContent='Saving…';try{const result=await api('/api/profile/settings',{method:'PUT',body:JSON.stringify({display_name:name.value,autoplay_next:elements.autoplay_next.checked,reduced_motion:elements.reduced_motion.checked})});status.textContent='Settings saved';settings=result.settings;document.documentElement.classList.toggle('reduce-motion',Boolean(settings.reduced_motion)); $('profileName').textContent=settings.display_name||profile.email.split('@')[0];}catch(e){status.textContent=e.message;}finally{submit.disabled=false;}});
    area.append(form);
  }
  async function boot(){
    const nav=document.querySelector(`[data-route="${CSS.escape(route)}"]`);if(nav){nav.classList.add('active');nav.setAttribute('aria-current','page');}
    try{
      const session=await api('/api/auth/me');
      if(!session.user){location.replace('/login?return='+encodeURIComponent(location.pathname));return;}
      const responses=await Promise.all([api('/api/profile'),api('/api/progress'),api('/api/watchlist'),api('/api/profile/settings')]);
      profile=responses[0].profile;history=responses[1].results||[];list=responses[2].results||[];settings=responses[3].settings||{};
      document.documentElement.classList.toggle('reduce-motion',Boolean(settings.reduced_motion));
      $('profileName').textContent=settings.display_name||profile.email.split('@')[0];
      $('profileEmail').textContent=profile.email;
      $('joined').textContent=profile.created_at ? 'Member since '+new Date(profile.created_at).toLocaleDateString() : '';
      area.replaceChildren();
      if(route==='/profile/settings')settingsView();else if(route==='/profile')overview();else filteredView();
    }catch(error){area.replaceChildren(elt('div','error',`Could not load profile: ${error.message}`));}
  }
  $('logout').addEventListener('click',async()=>{try{await api('/api/auth/logout',{method:'POST'});location.assign('/login');}catch(e){area.prepend(elt('div','error',`Sign out failed: ${e.message}`));}});
  boot();
})();
