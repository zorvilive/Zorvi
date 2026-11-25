(function(root,factory){const catalog=factory();if(typeof module==='object'&&module.exports)module.exports=catalog;else root.ZorviAvatarCatalog=catalog})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const colors={violet:['#b77cff','#492276'],blue:['#73b7ff','#243b86'],mint:['#57ddba','#15576a'],rose:['#ff8fbd','#813364'],sunset:['#ffba72','#a44352'],gold:['#ffe08c','#956020'],midnight:['#7285b6','#202641'],ruby:['#ff7487','#79263f']};
const eye='<circle cx="38" cy="47" r="4" fill="#29203e"/><circle cx="62" cy="47" r="4" fill="#29203e"/>';
const smile='<path d="M43 59q7 7 14 0" fill="none" stroke="#29203e" stroke-width="3" stroke-linecap="round"/>';
const shapes={
nova:'<path d="M50 8 61 37 91 50 61 63 50 92 39 63 9 50 39 37Z" fill="#fff1ff"/>',
luna:'<path d="M69 12C33 13 16 44 31 70 44 91 73 95 89 73 61 83 35 55 49 29Z" fill="#e4eeff"/><path d="M77 17 81 29 93 33 81 37 77 49 73 37 61 33 73 29Z" fill="#fff"/>',
orbit:'<circle cx="50" cy="50" r="26" fill="#c8fbf8"/><ellipse cx="50" cy="50" rx="45" ry="14" transform="rotate(-30 50 50)" fill="none" stroke="#fff" stroke-width="7"/>',
ember:'<path d="M53 7C58 27 33 34 34 49c-6-3-10-10-10-18C7 49 15 83 41 91 70 103 93 78 82 49c-2 11-8 15-11 17C76 41 65 18 53 7Z" fill="#ffe0a2"/><path d="M50 46c-14 20-18 29-3 43 17 5 30-16 13-28 0 11-10 10-10-15Z" fill="#f98d69"/>',
aurora:'<path d="M11 65C23 18 43 17 54 46s22 14 35-23c-1 46-19 66-36 40S24 44 11 65Z" fill="#ffe4f8"/><path d="M11 77c19-26 30-21 44-4s26-1 35-17" fill="none" stroke="#baffec" stroke-width="7" stroke-linecap="round"/>',
cosmic:'<path d="M50 9 88 31 88 69 50 91 12 69 12 31Z" fill="#e0e9ff"/><path d="m50 9 0 82M12 31 88 69M88 31 12 69" stroke="#9caaf0" stroke-width="4"/>',
fox:'<path d="M15 13 42 27 58 27 85 13 83 65 50 89 17 65Z" fill="#ffb275"/><path d="M16 53 50 84 84 53 73 71 50 89 27 71Z" fill="#fff0d5"/>'+eye+'<path d="M44 65h12l-6 6Z" fill="#29203e"/>',
cat:'<path d="M18 13 42 28h16l24-15v48c0 15-15 25-32 25S18 76 18 61Z" fill="#f8d8ff"/>'+eye+smile+'<path d="M22 55h14m28 0h14M22 61l13-2m30 0 13 2" stroke="#665077" stroke-width="2"/>',
panda:'<circle cx="24" cy="26" r="15" fill="#322d49"/><circle cx="76" cy="26" r="15" fill="#322d49"/><ellipse cx="50" cy="55" rx="35" ry="31" fill="#f4f1ff"/><ellipse cx="37" cy="50" rx="11" ry="13" fill="#322d49"/><ellipse cx="63" cy="50" rx="11" ry="13" fill="#322d49"/><circle cx="37" cy="48" r="4" fill="white"/><circle cx="63" cy="48" r="4" fill="white"/>'+smile,
rabbit:'<ellipse cx="35" cy="26" rx="11" ry="24" fill="#ffe6f3"/><ellipse cx="65" cy="26" rx="11" ry="24" fill="#ffe6f3"/><ellipse cx="35" cy="26" rx="5" ry="16" fill="#f2a9d2"/><ellipse cx="65" cy="26" rx="5" ry="16" fill="#f2a9d2"/><ellipse cx="50" cy="62" rx="32" ry="27" fill="#ffe6f3"/>'+eye+smile,
bear:'<circle cx="24" cy="26" r="13" fill="#c48b65"/><circle cx="76" cy="26" r="13" fill="#c48b65"/><ellipse cx="50" cy="55" rx="35" ry="32" fill="#e9b484"/><ellipse cx="50" cy="66" rx="17" ry="13" fill="#ffe2b5"/>'+eye+smile,
owl:'<path d="M18 18 35 29 65 29 82 18 85 64Q50 99 15 64Z" fill="#d5c1ff"/><circle cx="36" cy="49" r="16" fill="#fff4ce"/><circle cx="64" cy="49" r="16" fill="#fff4ce"/>'+eye+'<path d="M45 58h10l-5 10Z" fill="#e59e49"/>',
alien:'<path d="M50 13Q96 13 84 57 77 79 50 91 23 79 16 57 4 13 50 13Z" fill="#aef5cc"/><ellipse cx="34" cy="48" rx="10" ry="15" transform="rotate(-25 34 48)" fill="#282641"/><ellipse cx="66" cy="48" rx="10" ry="15" transform="rotate(25 66 48)" fill="#282641"/>'+smile,
robot:'<path d="M50 11v12" stroke="#fff" stroke-width="5"/><circle cx="50" cy="9" r="5" fill="#ffe28b"/><rect x="16" y="25" width="68" height="57" rx="13" fill="#cce7ff"/><rect x="25" y="36" width="50" height="26" rx="9" fill="#31345a"/><circle cx="36" cy="49" r="5" fill="#a3f9ff"/><circle cx="64" cy="49" r="5" fill="#a3f9ff"/><path d="M39 71h22" stroke="#61779b" stroke-width="4"/>',
ghost:'<path d="M19 87V42a31 31 0 0 1 62 0v45l-15-10-16 10-16-10Z" fill="#f5ecff"/>'+eye+smile,
astronaut:'<circle cx="50" cy="45" r="34" fill="#fff2e1"/><rect x="23" y="25" width="54" height="38" rx="18" fill="#303452"/><path d="M32 39q6-8 18-8" fill="none" stroke="#b3deff" stroke-width="5" stroke-linecap="round"/><path d="M30 78h40l10 15H20Z" fill="#d9caff"/>',
rocket:'<path d="M50 7Q80 31 69 62l-19 13-19-13Q20 31 50 7Z" fill="#f5eeff"/><circle cx="50" cy="39" r="12" fill="#8ac5f4"/><path d="M31 51 14 77 35 73m34-22 17 26-21-4" fill="#ffc0ad"/><path d="M42 76 50 96 58 76Z" fill="#ffdb7c"/>',
crown:'<path d="M11 28 30 47 50 17 70 47 89 28 79 81H21Z" fill="#ffe5a3"/><path d="M26 73h48" stroke="#b98242" stroke-width="5"/><circle cx="50" cy="57" r="7" fill="#ec8fb0"/>',
diamond:'<path d="M27 16h46l17 27-40 47L10 43Z" fill="#d9f7ff"/><path d="m27 16 23 74 23-74M10 43h80" stroke="#7db9e5" stroke-width="3" fill="none"/>',
flower:'<g fill="#ffd1ed"><circle cx="50" cy="26" r="19"/><circle cx="74" cy="43" r="19"/><circle cx="65" cy="70" r="19"/><circle cx="35" cy="70" r="19"/><circle cx="26" cy="43" r="19"/></g><circle cx="50" cy="50" r="20" fill="#ffe6a1"/>',
cloud:'<path d="M24 74a18 18 0 0 1-4-36 28 28 0 0 1 53 5 16 16 0 0 1 2 31Z" fill="#f3f6ff"/>'+eye+smile,
penguin:'<ellipse cx="50" cy="51" rx="34" ry="41" fill="#303448"/><ellipse cx="50" cy="58" rx="25" ry="30" fill="#f8f4ef"/>'+eye+'<path d="M42 56h16l-8 9Z" fill="#ffb45b"/>',
dragon:'<path d="M20 18 34 32 50 24 66 32 80 18 84 64 69 85H31L16 64Z" fill="#b6e8b0"/><path d="M20 18 31 40 8 35M80 18 69 40 92 35" fill="#d9f6be"/>'+eye+'<ellipse cx="50" cy="65" rx="17" ry="11" fill="#e5f8c5"/>'+smile,
heart:'<path d="M50 86 15 51C-3 22 34 8 50 31 66 8 103 22 85 51Z" fill="#ffdcf0"/><path d="M23 36q4-10 16-8" fill="none" stroke="white" stroke-width="5" stroke-linecap="round"/>'
};

/* Original illustrated characters, not licensed film/anime likenesses.
   Legacy avatar IDs remain readable so existing selections are never lost. */
const packs=[
 {name:'Anime & manga',ids:['akari','ren','mika','kaito','yuna','sora']},
 {name:'Fantasy realms',ids:['lyra','thorn','faye','darius','nyx','ember-knight']},
 {name:'Sci-fi & action',ids:['astra','vector','echo','jett','cipher','sentinel']},
 {name:'Animated favorites',ids:['mochi','pip','biscuit','nori','sprout','boo']}
];
const names={akari:'Akari · Flame warrior',ren:'Ren · Night swordsman',mika:'Mika · Star mage',kaito:'Kaito · Storm runner',yuna:'Yuna · Spirit guardian',sora:'Sora · Sky adventurer',lyra:'Lyra · Moon elf',thorn:'Thorn · Forest ranger',faye:'Faye · Fairy sorceress',darius:'Darius · Royal knight',nyx:'Nyx · Shadow witch','ember-knight':'Ember · Dragon knight',astra:'Astra · Space pilot',vector:'Vector · Cyber agent',echo:'Echo · Android',jett:'Jett · Rebel racer',cipher:'Cipher · Masked vigilante',sentinel:'Sentinel · Star protector',mochi:'Mochi · Moon rabbit',pip:'Pip · Fire fox',biscuit:'Biscuit · Bear cub',nori:'Nori · Sea dragon',sprout:'Sprout · Forest friend',boo:'Boo · Little ghost'};
const ink='#221b36';
const outline=' stroke="'+ink+'" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"';
const P=(d,fill,extra='')=>'<path d="'+d+'" fill="'+fill+'"'+extra+'/>';
const E=(x,y,rx,ry,fill,extra='')=>'<ellipse cx="'+x+'" cy="'+y+'" rx="'+rx+'" ry="'+ry+'" fill="'+fill+'"'+extra+'/>';
const C=(x,y,r,fill,extra='')=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'"'+extra+'/>';
const line=(d,color=ink,w=1.4)=>P(d,'none',' stroke="'+color+'" stroke-width="'+w+'" stroke-linecap="round" stroke-linejoin="round"');
const sparkle=(x,y,c)=>P('M'+x+' '+(y-5)+'l1.5 3.5 3.5 1.5-3.5 1.5-1.5 3.5-1.5-3.5-3.5-1.5 3.5-1.5Z',c);
const hairForms={
 flame:'M19 51 15 29 24 30 19 17 35 22 42 7 50 19 66 8 64 20 81 15 77 30 87 34 79 58 71 35 62 30 52 48 44 34 32 44 28 32Z',
 sweep:'M18 54 15 32Q17 9 44 9 76 4 84 31L80 58 73 32 62 26 48 47 39 38 27 54 26 35Z',
 bob:'M16 57Q8 17 32 10 61 0 78 19 91 37 82 70L72 79 73 33 63 26 54 43 44 29 33 43 27 32 28 77 18 69Z',
 braid:'M18 55Q11 22 34 11 66 1 81 24L87 52 79 62 72 31 58 29 48 40 36 28 27 54 26 76 16 88 10 76 18 66Z',
 wild:'M17 55 12 33 22 35 19 17 33 22 45 7 52 21 64 10 68 25 83 20 81 35 89 44 77 60 74 38 63 32 52 44 42 32 32 43 28 35Z',
 long:'M17 55Q7 19 36 9 68-2 82 27L86 83 69 91 73 33 58 24 48 39 36 27 27 48 29 90 12 84Z',
 short:'M19 55 15 34Q19 11 43 11L64 8 80 23 85 39 79 53 72 31 57 27 46 37 33 31 27 49Z'
};
function portrait({skin,hair,highlight,iris,coat,trim,form='sweep',gear='',mood='calm'}){
 let a=P('M5 100Q8 81 30 76L42 71H58L70 76Q92 81 95 100Z',coat,outline);
 a+=P('M30 78 50 96 70 78 61 74 39 74Z',trim)+P('M41 65H59V81L50 85 41 81Z',skin,outline);
 if(gear==='elf')a+=P('M27 42 9 34 19 57 31 64M73 42 91 34 81 57 69 64',skin,outline);
 else a+=E(25,53,5,9,skin,outline)+E(75,53,5,9,skin,outline);
 a+=P('M25 34Q29 18 50 18 71 18 75 34L73 60Q69 75 50 83 31 75 27 60Z',skin,outline);
 a+=P('M29 60Q36 73 50 77 66 73 71 60L67 70 50 81 33 71Z','#9c53624a');
 a+=P(hairForms[form]||hairForms.sweep,hair,outline);
 a+=line('M23 29Q35 14 47 17M58 17Q70 17 78 30',highlight,3);
 a+=line('M31 35 42 24M63 25 72 33',highlight,1.8);
 a+=P(mood==='stern'?'M31 45 43 49 43 46 32 42ZM69 45 57 49 57 46 68 42Z':'M31 43Q37 39 44 43L44 45Q37 42 31 45ZM56 43Q63 39 69 43V45Q63 42 56 45Z',hair);
 for(const x of [37,63]){
  a+=P('M'+(x-9)+' 50Q'+x+' 45 '+(x+9)+' 50Q'+x+' 62 '+(x-9)+' 50Z','#fffbf3',outline);
  a+=E(x,52,4.5,5.5,iris)+C(x,52,2.3,ink)+C(x-1.3,49.5,1.7,'white');
 }
 a+=line('M50 54 48 60 51 61','#8b5263',1.1);
 a+=line(mood==='stern'?'M44 69 56 68':'M44 68Q50 72 56 68','#874956',1.8);
 a+=E(34,62,5,2,'#ff889735')+E(66,62,5,2,'#ff889735');
 a+=P('M12 96 29 80 38 89 32 100ZM88 96 71 80 62 89 68 100Z',trim,outline);
 a+=line('M50 88V100',ink,2)+C(50,92,3,highlight,outline);
 if(gear==='headband')a+=P('M21 30Q50 22 79 30L77 38Q50 31 23 38Z',trim,outline)+P('M45 27H55V35H45Z','#ecedff',outline);
 if(gear==='mage')a+=P('M17 27 50 4 83 27 75 32 50 21 25 32Z',coat,outline)+C(50,20,5,highlight,outline)+sparkle(9,44,'#fff');
 if(gear==='elf')a+=P('M31 25 50 34 69 25 61 35 50 40 39 35Z',trim,outline)+C(50,34,3,highlight);
 if(gear==='armor')a+=P('M11 85 28 75 38 87 29 97 7 94ZM89 85 72 75 62 87 71 97 93 94Z',trim,outline)+P('M23 22 50 11 77 22 76 33 50 25 24 33Z',trim,outline)+P('M47 11H53V36H47Z',highlight,outline);
 if(gear==='visor')a+=P('M25 44Q50 37 75 44L71 56H29Z','#222b4b',outline)+line('M31 48H69',highlight,3)+line('M34 51H43', '#fff',1.5);
 if(gear==='goggles')a+=P('M22 27 78 27 77 36 23 36Z',trim,outline)+E(36,31,12,8,'#92e7ff',outline)+E(64,31,12,8,'#92e7ff',outline)+line('M30 27 34 30M58 27 62 30','white',2);
 if(gear==='mask')a+=P('M24 44 42 46 50 50 58 46 76 44 71 60 58 58 50 54 42 58 29 60Z',trim,outline)+P('M31 49 43 50 39 54 33 53ZM57 50 69 49 67 53 61 54Z','#f4fbff');
 if(gear==='witch')a+=P('M14 30 37 23 49 0 68 20 87 30 74 36 26 36Z',coat,outline)+P('M38 21 66 21 70 27 35 27Z',trim)+C(51,24,4,highlight,outline);
 if(gear==='android')a+=line('M28 58 33 64 33 70M72 58 67 64 67 70',highlight,2)+C(30,59,2,highlight)+C(70,59,2,highlight);
 return a;
}
const specs={
 akari:{skin:'#f4c8ac',hair:'#ae3b42',highlight:'#ffbf69',iris:'#c57236',coat:'#3d254e',trim:'#e96b47',form:'flame',gear:'headband',mood:'stern'},
 ren:{skin:'#dba98e',hair:'#24283e',highlight:'#7587bb',iris:'#918aff',coat:'#252e50',trim:'#8776b7',form:'wild',mood:'stern'},
 mika:{skin:'#f6cfbc',hair:'#9158c8',highlight:'#e5b7ff',iris:'#b659a9',coat:'#5b3a87',trim:'#f5b6dc',form:'bob',gear:'mage'},
 kaito:{skin:'#ad7458',hair:'#d4e5eb',highlight:'#fff',iris:'#338fb9',coat:'#1e5273',trim:'#64d4e7',form:'wild',gear:'headband'},
 yuna:{skin:'#e8ba95',hair:'#1e554f',highlight:'#7edfc1',iris:'#329b7d',coat:'#276c62',trim:'#dfecb5',form:'braid'},
 sora:{skin:'#f1bb97',hair:'#875139',highlight:'#e9a56b',iris:'#6994c9',coat:'#3c66aa',trim:'#f8d282',form:'short',gear:'goggles'},
 lyra:{skin:'#d2b9df',hair:'#e1ddf7',highlight:'#fff',iris:'#8c57bb',coat:'#483b75',trim:'#c9e2f5',form:'long',gear:'elf'},
 thorn:{skin:'#9f664d',hair:'#4b302e',highlight:'#b58655',iris:'#5fa76b',coat:'#3d5947',trim:'#d5bc81',form:'sweep',gear:'elf',mood:'stern'},
 faye:{skin:'#f6c0cd',hair:'#f4a0ba',highlight:'#ffe4e0',iris:'#52a697',coat:'#8878b3',trim:'#c7f1d6',form:'braid',gear:'mage'},
 darius:{skin:'#c99070',hair:'#644138',highlight:'#c69764',iris:'#826b45',coat:'#35405d',trim:'#dbc178',form:'short',gear:'armor',mood:'stern'},
 nyx:{skin:'#c6aacd',hair:'#29233d',highlight:'#9666c3',iris:'#d1a7ff',coat:'#382747',trim:'#b16ed4',form:'long',gear:'witch'},
 'ember-knight':{skin:'#cf886d',hair:'#732c39',highlight:'#f3a14e',iris:'#edab51',coat:'#542c40',trim:'#da7456',form:'flame',gear:'armor',mood:'stern'},
 astra:{skin:'#8b5847',hair:'#382c4f',highlight:'#b58ce8',iris:'#c0a2e6',coat:'#ece1f1',trim:'#7562af',form:'bob',gear:'goggles'},
 vector:{skin:'#dcb4a5',hair:'#405b79',highlight:'#89e3ff',iris:'#53c6e9',coat:'#27394d',trim:'#469fbc',form:'short',gear:'visor'},
 echo:{skin:'#c4d5e3',hair:'#68788f',highlight:'#d7f8ff',iris:'#45b9b6',coat:'#35475b',trim:'#8ee6d5',form:'bob',gear:'android'},
 jett:{skin:'#e7a880',hair:'#3b292d',highlight:'#e58659',iris:'#a87b42',coat:'#923e53',trim:'#f7b973',form:'wild',gear:'goggles'},
 cipher:{skin:'#a97966',hair:'#242131',highlight:'#946bcb',iris:'#ac82e4',coat:'#2b2743',trim:'#4e426d',form:'sweep',gear:'mask',mood:'stern'},
 sentinel:{skin:'#d5b9af',hair:'#b4bbd5',highlight:'#f4f2ff',iris:'#6284bc',coat:'#3b4775',trim:'#8cbfe5',form:'short',gear:'armor'}
};
for(const [id,spec] of Object.entries(specs))shapes[id]=portrait(spec);
function mascot(kind,body,inner,accent){
 let a='';
 if(kind==='rabbit')a+=E(33,28,12,25,body,outline)+E(67,28,12,25,body,outline)+E(33,27,5,17,inner)+E(67,27,5,17,inner);
 if(kind==='fox')a+=P('M19 51 12 11 43 32 57 32 88 11 81 51Z',body,outline)+P('M22 34 19 19 35 34ZM78 34 81 19 65 34Z',inner);
 if(kind==='bear')a+=C(24,28,15,body,outline)+C(76,28,15,body,outline)+C(24,28,8,inner)+C(76,28,8,inner);
 if(kind==='dragon')a+=P('M20 45 7 24 29 30 33 11 46 30 54 30 67 11 71 30 93 24 80 45Z',accent,outline);
 if(kind==='sprout')a+=P('M50 30Q14 9 26 2 47 4 50 30Q53 4 77 4 81 21 50 30Z',accent,outline);
 if(kind==='ghost')a+=P('M14 86V49Q14 14 50 14 86 14 86 49V86L68 77 50 88 32 77Z',body,outline);
 else a+=P('M10 99Q12 78 37 76H63Q88 78 90 99Z',body,outline)+E(50,58,35,30,body,outline);
 a+=E(50,71,21,13,inner);
 for(const x of [35,65]){a+=E(x,53,10,12,'#fff8ef',outline)+E(x+1,54,6,8,ink)+C(x-1,50,3,'#fff')+E(x-2,66,7,3,'#f698a8')}
 a+=P('M45 67Q50 63 55 67L50 72Z',accent,outline)+line('M50 72Q45 79 41 74M50 72Q55 79 59 74',ink,1.3);
 a+=sparkle(13,47,'#fff7d5')+sparkle(87,69,'#fff7d5');
 return a;
}
Object.assign(shapes,{mochi:mascot('rabbit','#e4d7f9','#f5badf','#8c69b6'),pip:mascot('fox','#ed965a','#fff1cf','#783a44'),biscuit:mascot('bear','#c08c66','#f5d2ad','#764d47'),nori:mascot('dragon','#8fd4be','#daf6d8','#437e8e'),sprout:mascot('sprout','#b3d8a5','#e6f3bc','#5b975c'),boo:mascot('ghost','#e6e2ff','#fff5fd','#ac83cf')});

/* Unofficial vector illustrations of named fictional characters.
   No remote artwork, actor headshots, or official studio asset files. */
const R=(x,y,w,h,rx,fill,extra='')=>'<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+rx+'" fill="'+fill+'"'+extra+'/>';
const dark='#172139',white='#fff9f0';
const eyePair=(y=49)=>C(36,y,4,dark)+C(64,y,4,dark)+C(35,y-1,1.4,'white')+C(63,y-1,1.4,'white');
const animeFace=({skin,hair,iris,coat,trim,form,gear,mood,highlight})=>portrait({skin,hair,iris,coat,trim,form,gear,mood,highlight});
const famous={
 naruto:animeFace({skin:'#f8cda7',hair:'#f9d04b',highlight:'#fff0a1',iris:'#4b9bd6',coat:'#f58e26',trim:'#252c3a',form:'wild',gear:'headband',mood:'calm'})+line('M28 59 38 62M27 64 37 65M29 69 38 68M72 59 62 62M73 64 63 65M71 69 62 68','#9e694d',1.5)+R(42,26,16,9,2,'#b9c8d5')+line('M47 30q6-5 6 0t-4 2l-3 2','#465268',1.2),
 goku:animeFace({skin:'#e9b68d',hair:'#181c2b',highlight:'#4f5267',iris:'#211c28',coat:'#f38a27',trim:'#284c9b',form:'flame',mood:'stern'})+P('M19 32 4 9 29 18 30 0 44 16 57 0 63 13 88 4 77 26 94 21 81 43 71 29 61 31 51 22 42 34 32 24Z','#171925',outline)+C(25,88,6,'#fff8df',outline)+line('M23 84v8m-2-6h8m-7 3h5',dark,1),
 luffy:animeFace({skin:'#e9b085',hair:'#29252d',highlight:'#675345',iris:'#362b32',coat:'#c43e3f',trim:'#f3bb75',form:'short'})+P('M19 28Q19 7 50 7 81 7 81 28Z','#e6bb65',outline)+R(19,22,62,8,2,'#c94340')+E(50,32,46,9,'#efcf82',outline)+line('M24 29 76 29','#b28a48',1.4)+line('M28 63 38 65m-7-5v8m4-7v7','#834b43',1.3),
 'sailor-moon':animeFace({skin:'#f9d4bf',hair:'#f7d759',highlight:'#fff0a2',iris:'#488cdd',coat:'#f6f5ff',trim:'#30549f',form:'bob',gear:'elf'})+C(18,22,13,'#f1ce53',outline)+C(82,22,13,'#f1ce53',outline)+P('M12 30Q0 55 14 95L24 98Q17 57 25 33ZM88 30Q100 55 86 95L76 98Q83 57 75 33Z','#efd15c',outline)+P('M33 28 50 36 67 28 61 37 50 43 39 37Z','#e7b34b',outline)+C(50,35,3.5,'#e94162')+P('M29 83 50 88 71 83 63 96 50 92 37 96Z','#d84b68',outline)
};

famous.pikachu=P('M23 46 13 5 27 10 43 39 57 39 73 10 87 5 77 46Z','#ffd63e',outline)+P('M13 5 26 10 32 23 19 27ZM87 5 74 10 68 23 81 27Z','#2f2936',outline)+E(50,62,35,31,'#ffda3e',outline)+E(34,56,6,8,dark)+E(66,56,6,8,dark)+C(32,53,2.6,'white')+C(64,53,2.6,'white')+C(25,70,8,'#e54f44')+C(75,70,8,'#e54f44')+P('M47 64 53 64 50 67Z',dark)+line('M42 71q8 8 16 0',dark,2);
famous.totoro=P('M15 56 19 12 31 11 39 37 61 37 69 11 81 12 85 56Z','#9aa0a5',outline)+E(50,70,41,39,'#929b9d',outline)+E(50,88,29,25,'#f2e8d1',outline)+C(31,52,9,white,outline)+C(69,52,9,white,outline)+C(32,52,3,dark)+C(68,52,3,dark)+P('M45 59 55 59 50 64Z',dark)+line('M38 69q12 5 24 0',dark,1.4)+line('M28 83 36 77 44 83M47 83 55 77 63 83M65 83 73 77 80 83','#677578',2);
famous.batman=P('M6 100 14 80 32 73H68L86 80 94 100Z','#222939',outline)+P('M21 55 20 5 37 23 63 23 80 5 79 55 68 75 50 83 32 75Z','#222c42',outline)+P('M31 56 43 60H57L69 56 66 73 50 81 34 73Z','#e6bc99',outline)+P('M27 45 44 49 41 54 30 52ZM73 45 56 49 59 54 70 52Z','white')+line('M43 71H57','#765349',2)+E(50,94,22,8,'#eac44c')+P('M31 94 42 91 45 87 50 92 55 87 58 91 69 94 57 95 50 100 43 95Z','#171d2a');
famous.spiderman=E(50,53,36,44,'#c63d42',outline)+P('M13 100 29 77 50 84 71 77 87 100Z','#285898',outline)+P('M29 77 50 84 71 77 66 100H34Z','#d84749',outline)+line('M50 9V95M28 16 50 60 72 16M17 32 50 60 83 32M14 61H86M21 81 50 60 79 81M22 25Q50 42 78 25M15 47Q50 33 85 47M20 74Q50 86 80 74','#552d3f',1.7)+P('M22 39Q31 36 46 52L43 64Q24 65 22 39ZM78 39Q69 36 54 52L57 64Q76 65 78 39Z','#fff8ee',' stroke="#182233" stroke-width="4" stroke-linejoin="round"');
famous.vader=P('M7 100 16 79 26 69 14 62 20 38Q20 5 50 5 80 5 80 38L86 62 74 69 84 79 93 100Z','#20232e',outline)+P('M22 40Q24 10 50 10L50 36Z','#424755')+P('M50 10Q76 10 78 40L50 36Z','#11141c')+P('M23 44 44 40 47 51 29 56ZM77 44 56 40 53 51 71 56Z','#070a12',' stroke="#6f7787" stroke-width="2"')+P('M50 42 33 71 50 82 67 71Z','#424651',outline)+P('M50 53 40 70 60 70Z','#0b0e15')+line('M43 65v5m5-8v8m5-8v8m5-5v5','#a3a7b1',1.5)+R(36,85,28,15,2,'#444955')+R(41,89,6,4,1,'#dc5358')+R(50,89,6,4,1,'#7ac6a9')+R(59,89,3,4,1,'#8cb4f7');
famous.ironman=P('M11 100 26 76H74L89 100Z','#a82d40',outline)+P('M19 18 36 7H64L81 18 84 57 70 79 50 88 30 79 16 57Z','#a42c3a',outline)+P('M27 20 41 15 50 24 59 15 73 20 76 48 67 61 64 74 50 80 36 74 33 61 24 48Z','#e7bc65',outline)+P('M29 39 46 42 44 48 31 46ZM71 39 54 42 56 48 69 46Z','#d2fbff',' stroke="#433747" stroke-width="2"')+line('M36 68 42 65H58L64 68','#8a6338',2)+C(50,95,8,'#bcf7ff',' stroke="#8b9aa3" stroke-width="2"');
famous.shrek=P('M4 100 20 79 38 75H62L80 79 96 100Z','#e0d3ae',outline)+P('M15 100 24 79 38 78 35 100ZM85 100 76 79 62 78 65 100Z','#6c503b',outline)+P('M20 44 5 32 4 24 12 20 19 26 28 43ZM80 44 95 32 96 24 88 20 81 26 72 43Z','#94bb57',outline)+E(50,52,34,37,'#a6c766',outline)+E(50,62,12,9,'#87ac52')+P('M25 38Q36 32 44 40M75 38Q64 32 56 40','none',' stroke="#536c3c" stroke-width="4" stroke-linecap="round"')+E(35,48,8,6,white)+E(65,48,8,6,white)+C(36,48,3,'#715437')+C(64,48,3,'#715437')+line('M30 70Q50 86 70 70','#4a693e',3)+P('M37 74Q50 79 63 74L60 79H40Z','#f9e9d1');
famous.stitch=P('M27 46 5 9 3 37 17 72 35 63ZM73 46 95 9 97 37 83 72 65 63Z','#4075ae',outline)+P('M13 23 12 38 22 60 28 53ZM87 23 88 38 78 60 72 53Z','#ba91c3')+P('M18 100 26 78 74 78 82 100Z','#4075ae',outline)+E(50,56,34,33,'#6aafd2',outline)+E(33,50,15,19,'#a6d9e5')+E(67,50,15,19,'#a6d9e5')+E(34,51,9,13,'#17283f')+E(66,51,9,13,'#17283f')+C(31,47,3.4,'white')+C(63,47,3.4,'white')+E(50,62,12,9,'#263d68',outline)+line('M29 70Q50 88 71 70','#263d68',2.5)+P('M35 76 43 79 39 83ZM65 76 57 79 61 83Z','white');
famous.spongebob=P('M15 13 29 10 40 13 55 9 72 12 85 10 89 79 11 79Z','#f9d94e',outline)+R(11,79,78,13,1,'#fff6e2',outline)+R(11,92,78,8,1,'#896044')+P('M45 79 55 79 53 86 58 92 50 100 42 92 47 86Z','#d54a43')+C(35,39,19,'white',outline)+C(65,39,19,'white',outline)+C(38,40,10,'#77bbec',outline)+C(62,40,10,'#77bbec',outline)+C(39,41,4,dark)+C(61,41,4,dark)+line('M22 20 20 14M34 19V12M75 20 80 14M65 19V12',dark,2)+E(50,53,8,4,'#ffde62',outline)+P('M26 60Q50 79 74 60 67 77 50 78 33 77 26 60Z','#a44f42',outline)+R(43,63,7,9,1,'white',outline)+R(51,63,7,9,1,'white',outline)+C(19,28,4,'#c9b63d')+C(81,67,5,'#c9b63d')+C(21,71,3,'#c9b63d');
famous.bugs=P('M24 42 21 7Q20-2 29 2 41 6 42 36H58Q59 6 71 2 80-2 79 7L76 42Z','#a9afb9',outline)+E(32,20,5,15,'#e5adba')+E(68,20,5,15,'#e5adba')+E(50,61,31,32,'#a9afb9',outline)+E(33,69,17,17,'#f9f7f1')+E(67,69,17,17,'#f9f7f1')+E(38,48,12,15,'white',outline)+E(62,48,12,15,'white',outline)+E(41,50,4,7,dark)+E(59,50,4,7,dark)+E(50,65,6,4,'#e69cad',outline)+line('M32 73Q50 86 68 73',dark,1.8)+R(44,78,12,12,1,'white',outline)+line('M50 78v12',dark,1)+line('M24 66 7 62M24 70 7 74M76 66 93 62M76 70 93 74',dark,1.2);
famous.elsa=animeFace({skin:'#f8d6c7',hair:'#e8e3cb',highlight:'#fffaf1',iris:'#6ca8d9',coat:'#77c7e8',trim:'#c7f2ff',form:'sweep'})+P('M71 25Q89 37 76 61 90 72 79 81 87 91 70 100L60 100Q72 86 65 78 73 65 65 54Z','#e3ddc6',outline)+line('M68 61 77 70 68 78 77 88 68 98','#adaeae',2)+sparkle(17,83,'#fff')+sparkle(85,40,'#fff');
Object.assign(shapes,famous);
packs.splice(0,packs.length,
 {name:'Anime characters',ids:['naruto','goku','luffy','sailor-moon','pikachu','totoro']},
 {name:'Movie heroes & villains',ids:['batman','spiderman','vader','ironman','shrek','elsa']},
 {name:'Animated favorites',ids:['stitch','spongebob','bugs']});
Object.assign(names,{
 naruto:'Naruto Uzumaki · Naruto',goku:'Goku · Dragon Ball',luffy:'Monkey D. Luffy · One Piece','sailor-moon':'Sailor Moon · Sailor Moon',pikachu:'Pikachu · Pokémon',totoro:'Totoro · My Neighbor Totoro',
 batman:'Batman · DC',spiderman:'Spider-Man · Marvel',vader:'Darth Vader · Star Wars',ironman:'Iron Man · Marvel',shrek:'Shrek · Shrek',elsa:'Elsa · Frozen',stitch:'Stitch · Lilo & Stitch',spongebob:'SpongeBob · SpongeBob SquarePants',bugs:'Bugs Bunny · Looney Tunes'
});
const defaults={nova:'violet',luna:'blue',orbit:'mint',ember:'sunset',aurora:'rose',cosmic:'midnight'};

// Only known image-CDN paths are permitted; no arbitrary user-supplied URLs.
const photoOrigins={tmdb:'https://image.tmdb.org/t/p/w185/',maze:'https://static.tvmaze.com/uploads/images/',mal:'https://cdn.myanimelist.net/images/characters/'};
function photoUrl(shape){
 const match=/^img~(tmdb|maze|mal)~([A-Za-z0-9_./-]{1,180})$/.exec(shape);
 if(!match||match[2].split('/').some(part=>!part||part==='.'||part==='..')||! /\.(jpg|jpeg|png|webp)$/i.test(match[2]))return null;
 if(match[1]==='tmdb'&&match[2].includes('/'))return null;
 return photoOrigins[match[1]]+match[2];
}
function photoId(source,url){
 if(!Object.hasOwn(photoOrigins,source)||typeof url!=='string'||!url.startsWith(photoOrigins[source]))return null;
 const id='img~'+source+'~'+url.slice(photoOrigins[source].length);
 return photoUrl(id)===url?id:null;
}
function parse(value){
 if(typeof value!=='string'||value.length>240)return null;
 const [shape,color,...rest]=value.split(':');const image=photoUrl(shape);
 if(rest.length||(!Object.hasOwn(shapes,shape)&&!image)||color&&!Object.hasOwn(colors,color))return null;
 const chosen=color||defaults[shape]||'violet';
 return {shape,color:chosen,value:shape+':'+chosen,image};
}
function svg(value){const p=parse(value)||parse('nova');if(p.image)return '<img class="zvp-photo" src="'+p.image+'" alt="" referrerpolicy="no-referrer" decoding="async">';return '<svg viewBox="0 0 100 100" aria-hidden="true">'+shapes[p.shape]+'</svg>'}
return {colors,shapes,parse,svg,packs,names,photoId,photoUrl};

});