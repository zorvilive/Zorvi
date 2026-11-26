/* Independent browser presentation adapters. No new playback, account or catalog APIs. */
(function(){
'use strict';
if(location.hostname.toLowerCase()!=='zorvi.onrender.com')return;
const updateCinemaHeader=()=>document.documentElement.classList.toggle('zs-cinema-scrolled',window.scrollY>24);
window.addEventListener('scroll',updateCinemaHeader,{passive:true});updateCinemaHeader();
const el=(tag,cls,value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!=null)n.textContent=String(value);return n;};
function image(item,wide,api){const im=el('img');im.src=api.image(wide?(item.backdrop||item.image):item.image,wide?'w780':'w300');im.alt='';im.loading='lazy';im.draggable=false;api.errorImage(im);return im;}
function openButton(item,cls,api){const b=el('button',cls);b.type='button';b.dataset.id=item.id;b.setAttribute('aria-label','Open '+item.title+' details');b.addEventListener('click',()=>api.open(item));return b;}
function cinemaTile(item,api,{portrait=false,rank=0}={}){
  const b=openButton(item,'poster-card cinema-title'+(portrait?'':' is-landscape'),api);
  const art=el('span','poster-image');art.append(image(item,!portrait,api));
  if(rank){const badge=el('span','cinema-rank','TOP '+rank);badge.setAttribute('aria-hidden','true');art.append(badge);}
  if(api.isUpcoming(item))art.append(el('span','cinema-release','Coming soon'));
  const caption=el('span','poster-caption cinema-caption'),copy=el('span','cinema-copy');
  copy.append(el('span','poster-name',item.title),el('span','poster-sub',[item.year,item.type].filter(Boolean).join(' · ')));
  caption.append(copy);if(item.rating&&item.rating!=='N/A')caption.append(el('span','poster-rating',item.rating+' ★'));
  b.append(art,caption);return b;
}
function primeTile(item,api,{portrait=false,featured=false}={}){
  const b=openButton(item,'poster-card prime-title'+(portrait?'':' is-landscape')+(featured?' prime-featured-title':''),api);
  const art=el('span','poster-image');art.append(image(item,!portrait,api));
  if(api.isUpcoming(item))art.append(el('span','prime-release','Coming soon'));
  const caption=el('span','poster-caption prime-caption');
  caption.append(el('span','poster-name',item.title));
  if(featured)caption.append(el('span','prime-summary',item.description||''));
  const meta=el('span','prime-meta',[item.year,item.type,item.rating&&item.rating!=='N/A'?item.rating+' ★':''].filter(Boolean).join(' · '));
  caption.append(meta);b.append(art,caption);return b;
}
function cinemaShelf(row,items,api,ranked=false){
  const s=el('section','rail cinema-shelf'+(ranked?' cinema-top-ten zs-ranked-rail':''));s.id='rail-'+row.id;s.dataset.rail=row.id;
  const head=el('div','rail-head cinema-shelf-heading'),title=el('h3','rail-title',row.title),arrows=el('div','rail-arrows');
  for(const [cls,label] of [['prev','left'],['next','right']]){const b=el('button','rail-arrow '+cls);b.type='button';b.setAttribute('aria-label','Scroll '+row.title+' '+label);b.innerHTML=api.icon('chevron');arrows.append(b);}
  head.append(title,arrows);
  const track=el('div','rail-track');const portrait=api.mobile&&ranked;if(portrait)s.classList.add('zs-tall-rail');
  items.slice(0,ranked?10:20).forEach((item,i)=>track.append(cinemaTile(item,api,{portrait,rank:ranked?i+1:0})));
  s.append(head,track);api.host.append(s);api.wire(s,track,head);
}
function primeShelf(row,items,api,featured=false){
  const s=el('section','rail prime-shelf'+(featured?' prime-feature-shelf zs-feature-rail':''));s.id='rail-'+row.id;s.dataset.rail=row.id;
  const head=el('div','rail-head prime-shelf-heading'),copy=el('div','prime-shelf-copy');copy.append(el('h3','rail-title',row.title));
  if(featured)copy.append(el('p','prime-shelf-description','Discover popular movies'));
  const arrows=el('div','rail-arrows');
  for(const [cls,label] of [['prev','Previous'],['next','Next']]){const b=el('button','rail-arrow '+cls);b.type='button';b.setAttribute('aria-label',label+' '+row.title);b.innerHTML=api.icon('chevron');arrows.append(b);}
  head.append(copy,arrows);const track=el('div','rail-track');
  const portrait=api.mobile&&!featured&&row.id!=='series';if(portrait)s.classList.add('zs-tall-rail');
  items.slice(0,featured?12:18).forEach(item=>track.append(primeTile(item,api,{portrait,featured})));
  s.append(head,track);api.host.append(s);api.wire(s,track,head);
}
function cinemaHome(rows,api){
  api.host.replaceChildren();api.host.dataset.experience='cinema';
  const ordered=['popular','trending','because-watched','series','just-released','hidden-gems','anime'];
  const labels={popular:'Top 10 popular movies',trending:'Trending this week',series:'Popular TV shows','just-released':'Recently added','because-watched':'Because you watched','hidden-gems':'Hidden gems',anime:'Anime',christmas:'Christmas movies',space:'Science fiction',thrillers:'Thrillers',comedy:'Comedies',family:'Family movies',action:'Action movies',acclaimed:'Critically acclaimed',fantasy:'Fantasy movies',drama:'Drama series',classics:'Classic movies'};
  const map=new Map(rows.map(row=>[row.id,row]));
  for(const id of [...ordered,...rows.map(r=>r.id).filter(id=>!ordered.includes(id))]){
    const row=map.get(id);if(!row)continue;
    // Rankings come from the movie catalog's popularity ordering, not invented Zorvi viewing statistics.
    const items=id==='popular'?row.items.filter(item=>!api.hidden(item.id)).slice(0,10):api.itemsFor(row);
    if(items.length)cinemaShelf({...row,title:labels[id]||row.title},items,api,id==='popular');
  }
}
function primeHome(rows,api){
  api.host.replaceChildren();api.host.dataset.experience='prime';
  const ordered=['because-watched','popular','series','just-released','trending','anime','hidden-gems'];
  const labels={popular:'Popular movies',series:'TV shows',trending:'Trending now','just-released':'New releases','because-watched':'Recommended for you','hidden-gems':'Hidden gems for you',anime:'Explore anime',christmas:'Christmas favourites'};
  const map=new Map(rows.map(row=>[row.id,row]));
  for(const id of [...ordered,...rows.map(r=>r.id).filter(id=>!ordered.includes(id))]){
    const row=map.get(id);if(!row)continue;const items=api.itemsFor(row);
    if(items.length)primeShelf({...row,title:labels[id]||row.title},items,api,id==='popular');
  }
}
function navButton(label,page,api,iconName){const b=el('button','zs-experience-nav-item');b.type='button';b.dataset.page=page;if(iconName)b.innerHTML=api.icon(iconName);b.append(el('span','',label));b.addEventListener('click',()=>api.navigate(page));return b;}
function navLink(label,href){const a=el('a','zs-experience-nav-item',label);a.href=href;return a;}
function cinemaNavigation(api){
  const nav=el('nav','zs-experience-nav cinema-navigation');nav.setAttribute('aria-label','Cinema navigation');
  for(const [label,page,ico] of [['Home','home','home'],['Movies','movies','film'],['Shows','series','tv'],['Anime','anime','sparkles'],['My List','list','layers']])nav.append(navButton(label,page,api,ico));
  const menu=el('details','zs-experience-more');const title=el('summary','','More');const body=el('div','zs-experience-more-list');
  for(const [label,page] of [['Trending','trending'],['Coming soon','coming-soon'],['Genres','genres']])body.append(navButton(label,page,api));
  for(const [label,href] of [['Live TV','/livetv'],['Music','/music'],['Continue watching','/#continue-watching'],['Shared lists','/lists'],['Friends','/friends'],['Switch profile','/viewing-profiles']])body.append(navLink(label,href));
  body.addEventListener('click',()=>menu.open=false);menu.append(title,body);nav.append(menu);return nav;
}
function primeNavigation(api){
  const nav=el('nav','zs-experience-nav prime-navigation');nav.setAttribute('aria-label','Prime-inspired navigation');
  for(const [label,page] of [['Home','home'],['Movies','movies'],['TV shows','series'],['Anime','anime'],['My stuff','list']])nav.append(navButton(label,page,api));
  nav.append(navLink('Live TV','/livetv'));
  const menu=el('details','zs-experience-more');const body=el('div','zs-experience-more-list');for(const [label,page] of [['Categories','genres'],['New releases','new'],['Trending','trending'],['Coming soon','coming-soon']])body.append(navButton(label,page,api));
  for(const [label,href] of [['Music','/music'],['Continue watching','/#continue-watching'],['Shared lists','/lists'],['Friends','/friends'],['Switch profile','/viewing-profiles']])body.append(navLink(label,href));
  body.addEventListener('click',()=>menu.open=false);menu.append(el('summary','','Browse'),body);nav.append(menu);return nav;
}
window.ZorviBrowseExperiences=Object.freeze({
  netflix:Object.freeze({renderHome:cinemaHome,card:(item,api)=>cinemaTile(item,api,{portrait:api.mobile}),navigation:cinemaNavigation}),
  prime:Object.freeze({renderHome:primeHome,card:(item,api)=>primeTile(item,api,{portrait:true}),navigation:primeNavigation})
});
})();
