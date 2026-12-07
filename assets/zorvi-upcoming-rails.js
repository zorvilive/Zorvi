/* Build category-matched homepage shelves from the existing TMDB release feed. */
(function(root,factory){
  'use strict';
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;
  if(root)root.ZorviUpcomingRails=api;
})(typeof window!=='undefined'?window:globalThis,function(){
  'use strict';
  const networkLabels=Object.freeze({
    'network-netflix':'Coming Soon from Netflix',
    'network-hbo':'Coming Soon from HBO',
    'network-prime':'Coming Soon from Prime Video',
    'network-disney':'Coming Soon from Disney+',
    'network-apple':'Coming Soon from Apple TV',
    'network-hulu':'Coming Soon from Hulu'
  });
  const genreRules=Object.freeze({
    action:{title:'Coming Soon Action',movie:[28],tv:[10759]},
    comedy:{title:'Coming Soon Comedy',movie:[35],tv:[35]},
    thrillers:{title:'Coming Soon Thrillers',movie:[53],tv:[9648]},
    space:{title:'Coming Soon Science Fiction',movie:[878],tv:[10765]},
    family:{title:'Coming Soon Family',movie:[10751],tv:[10751,10762]},
    fantasy:{title:'Coming Soon Fantasy',movie:[14],tv:[10765]},
    drama:{title:'Coming Soon Drama',movie:[18],tv:[18]}
  });
  const dateKey=value=>String(value||'').slice(0,10);
  const titleKey=item=>String(item?.title||'').normalize('NFKD').replace(/\p{M}/gu,'').toLocaleLowerCase('en-US').trim();
  function eligible(item,today){
    const date=dateKey(item?.upcomingDateISO||item?.releaseDate);
    return item&&typeof item.id==='string'&&typeof item.title==='string'&&item.title.trim()&&
      ['movie','tv'].includes(item.media)&&/^\d{4}-\d{2}-\d{2}$/.test(date)&&date>today&&
      Boolean(item.image||item.backdrop);
  }
  function unique(items,today){
    const byId=new Map(),titles=new Set();
    for(const item of Array.isArray(items)?items:[]){
      if(!eligible(item,today)||byId.has(item.id))continue;
      const name=titleKey(item),key=(item.media||'')+'\u0000'+name;
      if(titles.has(key))continue;
      byId.set(item.id,item);titles.add(key);
    }
    return [...byId.values()].sort((a,b)=>dateKey(a.upcomingDateISO||a.releaseDate).localeCompare(dateKey(b.upcomingDateISO||b.releaseDate))||
      (Number(b.popularity)||0)-(Number(a.popularity)||0));
  }
  function fromGenres(items,row,rule){
    const ids=rule?rule:[...new Set((row.items||[]).flatMap(item=>Array.isArray(item.genreIds)?item.genreIds:[]))];
    if(!ids.length)return [];
    return items.filter(item=>ids.some(id=>item.genreIds?.includes(id)));
  }
  function createCompanion(row,feed,now=Date.now()){
    if(!row||!feed||typeof row.id!=='string')return null;
    const today=now instanceof Date?now.toISOString().slice(0,10):new Date(now).toISOString().slice(0,10);
    const movies=Array.isArray(feed.movies)?feed.movies:[];
    const series=Array.isArray(feed.series)?feed.series:[];
    const all=[...movies,...series];
    const currentIds=new Set((row.items||[]).map(item=>item.id));
    let title='',items=[];
    if(row.id==='popular'){
      title='Coming Soon Movies';items=movies;
    }else if(row.id==='series'){
      title='Coming Soon TV Shows';items=series;
    }else if(row.id==='anime'||row.id==='requested-animation'){
      title=row.id==='anime'?'Coming Soon Anime':'Coming Soon Requested Anime';
      items=row.id==='anime'
        ?all.filter(item=>item.type==='Anime'||(item.originalLanguage==='ja'&&item.genreIds?.includes(16)))
        :all.filter(item=>currentIds.has(item.id));
    }else if(row.id==='just-released'){
      title='Coming Soon New Releases';
      const media=new Set((row.items||[]).map(item=>item.media));
      items=all.filter(item=>media.has(item.media));
    }else if(row.id==='trending'||row.id==='community-trending'){
      title=row.id==='trending'?'Coming Soon Trending':'Coming Soon Trending on Zorvi';
      items=all.filter(item=>currentIds.has(item.id));
    }else if(row.id==='because-watched'){
      title='Coming Soon For You';items=fromGenres(all,row);
    }else if(row.id==='hidden-gems'){
      title='Coming Soon Hidden Gems';items=fromGenres(all,row).filter(item=>Number(item.rating)>=7&&item.votes>=40&&item.votes<=3000);
    }else if(row.id==='acclaimed'){
      title='Coming Soon Acclaimed Films';items=movies.filter(item=>Number(item.rating)>=7&&item.votes>=1900);
    }else if(row.id==='hindi-cinema'){
      title='Coming Soon Hindi Cinema';items=all.filter(item=>item.originalLanguage==='hi');
    }else if(row.id==='christmas'){
      title='Coming Soon Christmas Films';items=movies.filter(item=>/christmas|holiday|santa/i.test(item.title+' '+item.description));
    }else if(networkLabels[row.id]){
      title=networkLabels[row.id];
      const network=row.id.slice('network-'.length);
      items=Array.isArray(feed.networks?.[network])?feed.networks[network]:[];
    }else if(genreRules[row.id]){
      const rule=genreRules[row.id];title=rule.title;
      items=all.filter(item=>(rule[item.media]||[]).some(id=>item.genreIds?.includes(id)));
    }else return null;
    items=unique(items,today);
    if(!items.length)return null;
    const description=networkLabels[row.id]?'Upcoming series associated with this TMDB network. Availability and premiere dates vary by region.':'Expected release dates from TMDB. Playback becomes available only when a title is released.';
    return {id:'coming-soon-'+row.id,title,description,items,upcoming:true};
  }
  return Object.freeze({createCompanion,genreRules,networkLabels});
});
