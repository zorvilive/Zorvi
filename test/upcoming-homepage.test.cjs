'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const upcoming=require('../assets/zorvi-upcoming-rails');
const siteExperience=require('../zorvi-site-experience');

const today='2026-12-07';
const make=(id,title,media,genreIds,extra={})=>({
  id:`${media}-${id}`,title,media,type:media==='movie'?'Movie':'Series',genreIds,
  image:'https://image.tmdb.org/t/p/w500/poster.jpg',backdrop:'https://image.tmdb.org/t/p/w1280/backdrop.jpg',
  releaseDate:'2026-12-15',upcomingDateISO:'2026-12-15',upcomingDate:'Dec 15, 2026',popularity:10,...extra
});
const releases={
  movies:[make(1,'Space Comedy','movie',[878,35]),make(2,'Action Story','movie',[28]),make(3,'No Artwork','movie',[35],{image:'',backdrop:''}),make(4,'Already Out','movie',[35],{releaseDate:today,upcomingDateISO:today}),make(11,'Anime Film','movie',[16],{originalLanguage:'ja'}),make(12,'Holiday Premiere','movie',[35],{description:'A Christmas adventure',rating:'7.8',votes:3200}),make(13,'Acclaimed Premiere','movie',[18],{rating:'8.0',votes:2100}),make(14,'Quiet Gem','movie',[35],{rating:'7.4',votes:120})],
  series:[make(5,'Anime Premiere','tv',[16],{type:'Anime',originalLanguage:'ja'}),make(6,'TV Comedy','tv',[35])],
  networks:{netflix:[make(7,'Netflix Premiere','tv',[18])],prime:[make(8,'Prime Premiere','tv',[12])]}
};
const row=(id,items=[])=>({id,title:id,items});

test('homepage release shelves stay relevant to each actual category and preserve artwork/date metadata',()=>{
  assert.deepEqual(upcoming.createCompanion(row('popular'),releases,Date.parse(today+'T12:00:00Z')).items.map(x=>x.id),['movie-1','movie-2','movie-11','movie-12','movie-13','movie-14']);
  assert.deepEqual(upcoming.createCompanion(row('series'),releases,Date.parse(today+'T12:00:00Z')).items.map(x=>x.id),['tv-5','tv-6']);
  assert.deepEqual(upcoming.createCompanion(row('anime'),releases,Date.parse(today+'T12:00:00Z')).items.map(x=>x.id),['movie-11','tv-5']);
  assert.deepEqual(upcoming.createCompanion(row('comedy'),releases,Date.parse(today+'T12:00:00Z')).items.map(x=>x.id),['movie-1','movie-12','movie-14','tv-6']);
  assert.deepEqual(upcoming.createCompanion(row('christmas'),releases,Date.parse(today+'T12:00:00Z')).items.map(x=>x.id),['movie-12']);
  assert.deepEqual(upcoming.createCompanion(row('acclaimed'),releases,Date.parse(today+'T12:00:00Z')).items.map(x=>x.id),['movie-12','movie-13']);
  assert.deepEqual(upcoming.createCompanion(row('hidden-gems',[make(15,'Taste Match','movie',[35])]),releases,Date.parse(today+'T12:00:00Z')).items.map(x=>x.id),['movie-14']);
  assert.deepEqual(upcoming.createCompanion(row('network-netflix'),releases,Date.parse(today+'T12:00:00Z')).items.map(x=>x.id),['tv-7']);
  assert.equal(upcoming.createCompanion(row('comedy'),releases,Date.parse(today+'T12:00:00Z')).title,'Coming Soon Comedy');
});

test('date rollover, missing artwork, duplicates and unrelated rows never create filler cards',()=>{
  const dupe=make(9,'Space Comedy','movie',[878,35]);
  const feed={...releases,movies:[...releases.movies,dupe,make(10,'Out Now','movie',[878],{releaseDate:today,upcomingDateISO:today})]};
  assert.equal(upcoming.createCompanion(row('comedy'),feed,Date.parse(today+'T12:00:00Z')).items.filter(x=>x.title==='Space Comedy').length,1);
  assert.equal(upcoming.createCompanion(row('classics'),feed,Date.parse(today+'T12:00:00Z')),null);
  assert.equal(upcoming.createCompanion(row('network-hbo'),feed,Date.parse(today+'T12:00:00Z')),null);
  assert.equal(upcoming.createCompanion(row('anime'),feed,Date.parse('2026-12-20T12:00:00Z')),null);
});

function fakeElement(tag){
  const node={tagName:tag.toUpperCase(),children:[],dataset:{},attributes:{},className:'',parentNode:null,style:{},
    classList:{add(...names){node.className=[...new Set((node.className+' '+names.join(' ')).trim().split(/\s+/))].join(' ')},toggle(){},contains(name){return node.className.split(/\s+/).includes(name)}},
    append(...items){for(const item of items){if(item&&typeof item==='object')item.parentNode=node;node.children.push(item);}},
    insertBefore(item,reference){const index=node.children.indexOf(reference);if(item&&typeof item==='object')item.parentNode=node;node.children.splice(index<0?node.children.length:index,0,item);},
    replaceChildren(...items){node.children=[];node.append(...items);},
    setAttribute(name,value){node.attributes[name]=String(value);},
    getAttribute(name){return node.attributes[name]||null;},
    addEventListener(name,handler){node.events||={};node.events[name]=handler;},
    querySelector(selector){return node.children.find(child=>child?.className?.split(/\s+/).includes(selector.slice(1)))||null;},
    scrollBy(){},
  };
  return node;
}

test('Netflix and Prime home renderers keep Coming Soon off homepage shelves and expose its navigation tab',()=>{
  const decorated=siteExperience.decorate(fs.readFileSync(require.resolve('../index.html'),'utf8'),'browse');
  assert.match(decorated,/zorvi-browse-experiences\.js\?v=catalog-recovery-20261218b/);
  assert.match(decorated,/app\.js\?v=catalog-recovery-20261218b/);
  const root={classList:{toggle(){},contains(){return false}}};
  const document={documentElement:root,createElement:fakeElement,createTextNode:text=>({textContent:text})};
  const window={scrollY:0,addEventListener(){}};
  const sandbox={window,document,location:{hostname:'zorvi.live'},console,Date,Set,Map,Intl};
  vm.runInNewContext(fs.readFileSync(require.resolve('../assets/zorvi-browse-experiences.js'),'utf8'),sandbox);
  const currentMovie=make(20,'Current Film','movie',[28],{releaseDate:'2025-01-01',upcomingDateISO:'',upcomingDate:''});
  const currentSeries=make(21,'Current Series','tv',[35],{releaseDate:'2025-01-01',upcomingDateISO:'',upcomingDate:''});
  const makeApi=()=>{
    const host=fakeElement('div');
    return {host,mobile:false,image:url=>url,icon:()=>'',itemsFor:r=>r.items,hidden:()=>false,isUpcoming:item=>Boolean(item.upcomingDate),wire(){},open(){}};
  };
  const navApi={icon:()=>'',navigate(){}};
  const hasComingSoonTab=nav=>nav.children.some(node=>node.dataset.page==='coming-soon'&&node.children.some(child=>child.textContent==='Coming Soon'));
  assert.equal(hasComingSoonTab(sandbox.window.ZorviBrowseExperiences.netflix.navigation(navApi)),true);
  assert.equal(hasComingSoonTab(sandbox.window.ZorviBrowseExperiences.prime.navigation(navApi)),true);

  const netflix=makeApi();
  sandbox.window.ZorviBrowseExperiences.netflix.renderHome([row('popular',[currentMovie])],netflix);
  assert.deepEqual(netflix.host.children.map(node=>node.dataset.rail),['popular']);
  assert.ok(netflix.host.children[0].className.includes('cinema-top-ten'));
  assert.ok(!netflix.host.children.some(node=>node.dataset.rail.startsWith('coming-soon-')));

  const netflixNetwork=makeApi();
  sandbox.window.ZorviBrowseExperiences.netflix.renderHome([row('netflix-top-picks',[currentSeries]),row('network-netflix',[currentSeries,{...currentSeries,id:'tv-929'}])],netflixNetwork);
  assert.deepEqual(netflixNetwork.host.children.map(node=>node.dataset.rail),['netflix-top-picks','network-netflix']);
  assert.ok(netflixNetwork.host.children[0].className.includes('cinema-top-ten'));
  assert.ok(!netflixNetwork.host.children[0].className.includes('coming-soon-shelf'));

  const prime=makeApi();
  sandbox.window.ZorviBrowseExperiences.prime.renderHome([row('prime-top-picks',[currentSeries,currentSeries]),row('network-prime',[currentSeries,{...currentSeries,id:'tv-929'}])],prime);
  assert.deepEqual(prime.host.children.map(node=>node.dataset.rail),['prime-top-picks','network-prime']);
  assert.ok(prime.host.children[0].className.includes('prime-top-ten'));
  assert.ok(!prime.host.children[0].className.includes('coming-soon-shelf'));
  assert.ok(!prime.host.children.some(node=>node.dataset.rail.startsWith('coming-soon-')));
});
