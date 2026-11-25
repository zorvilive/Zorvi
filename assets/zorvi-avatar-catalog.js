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
const defaults={nova:'violet',luna:'blue',orbit:'mint',ember:'sunset',aurora:'rose',cosmic:'midnight'};
function parse(value){const [shape,color,...rest]=String(value||'').split(':');if(rest.length||!Object.hasOwn(shapes,shape)||color&&!Object.hasOwn(colors,color))return null;return {shape,color:color||defaults[shape]||'violet',value:shape+':'+(color||defaults[shape]||'violet')}}
function svg(value){const p=parse(value)||parse('nova');return '<svg viewBox="0 0 100 100" aria-hidden="true">'+shapes[p.shape]+'</svg>'}
return {colors,shapes,parse,svg};
});