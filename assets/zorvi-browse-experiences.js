/* Independent browser presentation adapters. No new playback, account or catalog APIs. */
(function(){
'use strict';
if(!['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase()))return;
const updateCinemaHeader=()=>document.documentElement.classList.toggle('zs-cinema-scrolled',window.scrollY>24);
window.addEventListener('scroll',updateCinemaHeader,{passive:true});updateCinemaHeader();
const el=(tag,cls,value)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(value!=null)n.textContent=String(value);return n;};
function appendArtwork(wrap,item,wide,api){
  const placeholder=el('span','zs-art-placeholder',item.title);
  const im=el('img');im.alt='';im.loading='lazy';im.decoding='async';im.draggable=false;
  const sources=[...(wide?[item.backdrop,item.image]:[item.image,item.backdrop])].filter(url=>typeof url==='string'&&/^https:\/\/image\.tmdb\.org\/t\/p\//.test(url));
  const unique=[...new Set(sources)];let index=0;
  function next(){
    if(index>=unique.length){im.hidden=true;placeholder.hidden=false;return;}
    const url=unique[index++];im.classList.toggle('zs-art-contain',wide?url===item.image:url===item.backdrop);im.src=api.image(url,wide?'w780':'w300');
  }
  placeholder.hidden=true;im.addEventListener('error',next);wrap.append(im,placeholder);next();
}
function openButton(item,cls,api){const b=el('button',cls);b.type='button';b.dataset.id=item.id;const upcoming=api.isUpcoming(item);b.setAttribute('aria-label',upcoming?'Coming soon: '+item.title+(item.upcomingDate?', expected '+item.upcomingDate:'')+'. View details; playback is unavailable until release.':'Open '+item.title+' details');b.addEventListener('click',()=>api.open(item));return b;}
function cinemaTile(item,api,{portrait=false,rank=0}={}){
  const b=openButton(item,'poster-card cinema-title'+(portrait?'':' is-landscape'),api);
  const art=el('span','poster-image');appendArtwork(art,item,!portrait,api);
  if(rank){b.classList.add('cinema-numbered');const number=el('span','cinema-rank-number',String(rank));number.setAttribute('aria-hidden','true');b.setAttribute('aria-label',`Number ${rank}: ${item.title}. Open details`);b.append(number);}
  if(api.isUpcoming(item))art.append(el('span','cinema-release',item.upcomingDate?'Coming '+item.upcomingDate:'Coming soon'));
  const caption=el('span','poster-caption cinema-caption'),copy=el('span','cinema-copy');
  copy.append(el('span','poster-name',item.title),el('span','poster-sub',[item.year,item.type].filter(Boolean).join(' · ')));
  caption.append(copy);if(item.rating&&item.rating!=='N/A')caption.append(el('span','poster-rating',item.rating+' ★'));
  b.append(art,caption);return b;
}
function primeTile(item,api,{portrait=false,featured=false}={}){
  const b=openButton(item,'poster-card prime-title'+(portrait?'':' is-landscape')+(featured?' prime-featured-title':''),api);
  const art=el('span','poster-image');appendArtwork(art,item,!portrait,api);
  if(api.isUpcoming(item))art.append(el('span','prime-release',item.upcomingDate?'Coming '+item.upcomingDate:'Coming soon'));
  const caption=el('span','poster-caption prime-caption');
  caption.append(el('span','poster-name',item.title));
  if(featured)caption.append(el('span','prime-summary',item.description||''));
  const meta=el('span','prime-meta',[item.year,item.type,item.rating&&item.rating!=='N/A'?item.rating+' ★':''].filter(Boolean).join(' · '));
  caption.append(meta);b.append(art,caption);return b;
}
// Search has its own artwork and metadata composition for each experience.
function cinemaSearchTile(item,api){
  const portrait=!item.backdrop;
  const b=cinemaTile(item,api,{portrait});
  b.classList.add('cinema-search-title');
  return b;
}
function primeSearchTile(item,api){
  const b=primeTile(item,api,{portrait:!item.backdrop});
  b.classList.add('prime-search-title');
  return b;
}
function cinemaShelf(row,items,api,ranked=false){
  const s=el('section','rail cinema-shelf'+(ranked?' cinema-top-ten zs-ranked-rail':''));s.id='rail-'+row.id;s.dataset.rail=row.id;
  if(row.upcoming)s.classList.add('coming-soon-shelf');
  const head=el('div','rail-head cinema-shelf-heading'),title=el('h3','rail-title',row.title),arrows=el('div','rail-arrows');
  for(const [cls,label] of [['prev','left'],['next','right']]){const b=el('button','rail-arrow '+cls);b.type='button';b.setAttribute('aria-label','Scroll '+row.title+' '+label);b.innerHTML=api.icon('chevron');arrows.append(b);}
  head.append(title,arrows);
  if(row.id==='netflix-top-picks'){s.setAttribute('aria-label',row.title+' — Netflix network series ranked by TMDB popularity, not an official Netflix chart');const source=el('span','cinema-rank-source','Netflix series · TMDB popularity');source.style.cssText='font-size:12px;color:inherit;opacity:.68;margin:0 0 6px';s.append(head,source);}
  const track=el('div','rail-track');const portrait=ranked;if(portrait)s.classList.add('zs-tall-rail');if(row.id.startsWith('network-'))s.classList.add('cinema-network-shelf');
  const mobile=api.mobile&&document.documentElement.classList.contains('zs-mobile-refinement');
  const featured=row.id==='network-netflix'&&!mobile;
  const shown=items.slice(0,ranked?10:20);
  let info=null;
  if(featured){info=el('div','cinema-feature-info');const meta=el('div','cinema-feature-meta'),desc=el('p','cinema-feature-description');info.append(meta,desc);}
  function showInfo(item){if(!info)return;info.children[0].textContent=[item.title,item.year!=='TBA'?item.year:'',item.type,item.genres==='Entertainment'?'':item.genres].filter(Boolean).join('  ·  ');info.children[1].textContent=item.description==='Description unavailable.'?'':item.description||'';}
  shown.forEach((item,i)=>{
    const card=cinemaTile(item,api,{portrait:mobile|| (featured?i!==0:portrait),rank:ranked?i+1:0});
    if(featured&&i===0){card.classList.add('cinema-network-feature');const name=el('span','cinema-feature-name',item.title);card.querySelector('.poster-image').append(name);}
    if(!ranked&&!featured&&!mobile){card.querySelector('.poster-image').append(el('span','cinema-art-title',item.title));}
    if(info){card.addEventListener('focus',()=>showInfo(item));card.addEventListener('pointerenter',()=>showInfo(item));}
    track.append(card);
  });
  if(!head.parentNode)s.append(head);s.append(track);if(info){s.append(info);showInfo(shown[0]);}api.host.append(s);api.wire(s,track,head);
}
function primeShelf(row,items,api,ranked=false){
  const s=el('section','rail prime-shelf'+(ranked?' prime-top-ten':''));s.id='rail-'+row.id;s.dataset.rail=row.id;
  if(row.upcoming)s.classList.add('coming-soon-shelf');
  const head=el('div','rail-head prime-shelf-heading'),copy=el('div','prime-shelf-copy');copy.append(el('h3','rail-title',row.title));
  if(ranked){titleAccent(copy.querySelector('.rail-title'),row.title);s.setAttribute('aria-label',row.title+' — curated by TMDB popularity, not an official regional chart');}
  const arrows=el('div','rail-arrows');
  for(const [cls,label] of [['prev','Previous'],['next','Next']]){const b=el('button','rail-arrow '+cls);b.type='button';b.setAttribute('aria-label',label+' '+row.title);b.innerHTML=api.icon('chevron');arrows.append(b);}
  head.append(copy,arrows);const track=el('div','rail-track');
  items.slice(0,ranked?10:18).forEach((item,i)=>{
    const card=primeTile(item,api,{portrait:false});const art=card.querySelector('.poster-image');
    art.append(el('span','prime-art-title',item.title));
    if(ranked){card.classList.add('prime-numbered');const number=el('span','prime-rank-number',String(i+1));number.setAttribute('aria-hidden','true');card.append(number);card.setAttribute('aria-label',`Number ${i+1}: ${item.title}. Open details`);}
    track.append(card);
  });
  s.append(head,track);api.host.append(s);api.wire(s,track,head);
}
// Keep brand shelves permanent and rotate one discovery shelf per hour.
function compactHomeOrder(map,primary){
  const core=[primary==='prime'?'prime-top-picks':map.has('netflix-top-picks')?'netflix-top-picks':'popular',primary==='prime'?'network-prime':'network-netflix','network-hbo','network-apple','network-disney',primary==='prime'?'network-netflix':'network-prime','network-hulu','just-released'];
  const optional=['because-watched','trending','series','anime','action','comedy','thrillers','space','family','acclaimed','fantasy','drama','classics','hidden-gems','christmas','hindi-cinema','requested-animation'].filter(id=>map.get(id)?.items?.length);
  const extra=optional.length?optional[Math.floor(Date.now()/3600000)%optional.length]:null;
  return [...core.filter(id=>map.get(id)?.items?.length),...(extra?[extra]:[])];
}
function rankedPicks(source,api){
  const seen=new Set();
  return source.filter(item=>{
    if(seen.has(item.id)||api.hidden(item.id)||api.isUpcoming(item))return false;
    seen.add(item.id);return true;
  }).slice(0,10);
}
function cinemaHome(rows,api){
  api.host.replaceChildren();api.host.dataset.experience='cinema';
  const labels={popular:'Top 10 popular movies',trending:'Trending this week',series:'Popular TV shows','just-released':'Recently added','because-watched':'Because you watched','hidden-gems':'Hidden gems',anime:'Anime',christmas:'Christmas movies',space:'Science fiction',thrillers:'Thrillers',comedy:'Comedies',family:'Family movies',action:'Action movies',acclaimed:'Critically acclaimed',fantasy:'Fantasy movies',drama:'Drama series',classics:'Classic movies'};
  const map=new Map(rows.map(row=>[row.id,row]));
  if(['zorvi.onrender.com','zorvi.live','www.zorvi.live'].includes(location.hostname.toLowerCase())){
    const row=map.get('netflix-top-picks');
    const picks=rankedPicks((row?.items||[]).filter(item=>item.media==='tv'),api);
    if(picks.length){
      map.set('netflix-top-picks',{...row,title:'Netflix Top '+picks.length+' picks',items:picks});
      const network=map.get('network-netflix'),ids=new Set(picks.map(item=>item.id));
      if(network)map.set('network-netflix',{...network,items:network.items.filter(item=>!ids.has(item.id))});
    }else map.delete('netflix-top-picks');
  }else map.delete('netflix-top-picks');
  for(const id of compactHomeOrder(map,'netflix')){
    const row=map.get(id);if(!row)continue;
    // Rankings come from the movie catalog's popularity ordering, not invented Zorvi viewing statistics.
    const items=id==='netflix-top-picks'?row.items:id==='popular'?rankedPicks(row.items,api):api.itemsFor(row);
    if(items.length){const shown={...row,title:id==='popular'?'Top '+items.length+' popular movies':labels[id]||row.title};cinemaShelf(shown,items,api,id==='popular'||id==='netflix-top-picks');}
  }
}
function titleAccent(node,value){const words=value.split(' ');if(words[0]!=='Prime')return;node.replaceChildren(el('span','prime-rank-heading-accent','Prime'),document.createTextNode(' '+words.slice(1).join(' ')));}
function primeHome(rows,api){
  api.host.replaceChildren();api.host.dataset.experience='prime';
  const labels={'prime-top-picks':'Prime Top 10 picks','network-prime':'From Prime Video',popular:'Popular movies',series:'TV shows',trending:'Trending now','just-released':'New releases','because-watched':'Recommended for you','hidden-gems':'Hidden gems for you',anime:'Explore anime',christmas:'Christmas favourites'};
  const map=new Map(rows.map(row=>[row.id,row]));
  const network=map.get('network-prime');
  const chart=map.get('prime-top-picks');
  const source=chart?.items?.length?chart.items:[...(network?.items?.length?network.items:map.get('popular')?.items||[])].sort((a,b)=>(Number(b.popularity)||0)-(Number(a.popularity)||0));
  const picks=rankedPicks(source,api);
  map.delete('prime-top-picks');
  if(picks.length){
    map.set('prime-top-picks',{id:'prime-top-picks',title:chart?.items?.length||network?.items?.length?'Prime Top '+picks.length+' picks':'Top '+picks.length+' popular movies',items:picks});
    const ids=new Set(picks.map(item=>item.id));
    if(network)map.set('network-prime',{...network,items:network.items.filter(item=>!ids.has(item.id))});
  }
  for(const id of compactHomeOrder(map,'prime')){
    const row=map.get(id);if(!row)continue;const items=id==='prime-top-picks'?row.items:api.itemsFor(row);
    if(items.length){const shown={...row,title:id==='prime-top-picks'?row.title:labels[id]||row.title};primeShelf(shown,items,api,id==='prime-top-picks');}
  }
}
function navButton(label,page,api,iconName){const b=el('button','zs-experience-nav-item');b.type='button';b.dataset.page=page;if(iconName)b.innerHTML=api.icon(iconName);b.append(el('span','',label));b.addEventListener('click',()=>api.navigate(page));return b;}
function navLink(label,href){const a=el('a','zs-experience-nav-item',label);a.href=href;return a;}
function cinemaNavigation(api){
  const nav=el('nav','zs-experience-nav cinema-navigation');nav.setAttribute('aria-label','Cinema navigation');
  for(const [label,page,ico] of [['Home','home','home'],['Movies','movies','film'],['Shows','series','tv'],['Genres','genres','grid'],['Subscriptions','subscriptions','layers'],['Anime','anime','sparkles'],['Coming Soon','coming-soon','clock'],['My List','list','layers']])nav.append(navButton(label,page,api,ico));
  const live=navLink('Live TV','/livetv');nav.insertBefore(live,nav.lastElementChild);
  return nav;
}
function primeNavigation(api){
  const nav=el('nav','zs-experience-nav prime-navigation');nav.setAttribute('aria-label','Prime-inspired navigation');
  for(const [label,page] of [['Home','home'],['Movies','movies'],['TV shows','series'],['Genres','genres'],['Subscriptions','subscriptions'],['Anime','anime'],['Coming Soon','coming-soon']])nav.append(navButton(label,page,api));
  nav.append(navLink('Live TV','/livetv'),navButton('My stuff','list',api));
  return nav;
}
window.ZorviBrowseExperiences=Object.freeze({
  netflix:Object.freeze({renderHome:cinemaHome,card:(item,api)=>cinemaTile(item,api,{portrait:api.mobile&&document.documentElement.classList.contains('zs-mobile-refinement')}),navigation:cinemaNavigation,searchCard:cinemaSearchTile}),
  prime:Object.freeze({renderHome:primeHome,card:(item,api)=>primeTile(item,api,{portrait:false}),navigation:primeNavigation,searchCard:primeSearchTile})
});
})();
