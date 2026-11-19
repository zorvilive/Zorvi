/* Zorvi V4 Galaxy — performant background canvas, no remote assets or dependencies. */
'use strict';
(() => {
  const root = document.querySelector('.galaxy-atmosphere');
  if (!root || root.querySelector('.zorvi-galaxy-canvas')) return;
  if (document.querySelector('.tv-interface,.zorvi-tv-app') || document.body?.classList.contains('tv-playing')) return;
  const canvas=document.createElement('canvas');
  canvas.className='zorvi-galaxy-canvas';
  canvas.setAttribute('aria-hidden','true');
  root.append(canvas);
  const ctx=canvas.getContext('2d',{alpha:true});
  if (!ctx) return;
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  let width=0,height=0,stars=[],meteors=[],raf=0,last=0,live=false,frame=0;
  let seed=8462653;
  const random=()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296};
  const palette=['255,255,255','226,204,255','183,211,255','255,180,233','177,175,255'];
  function resize(){
    width=Math.max(1,window.innerWidth);height=Math.max(1,window.innerHeight);
    const dpr=Math.min(window.devicePixelRatio||1,1.5);
    canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    seed=8462653;
    const count=width<700?55:width<1100?100:155;
    stars=Array.from({length:count},(_,i)=>({
      x:random()*width,y:random()*height,
      size:i%14===0?1.9+random()*1.2:0.7+random()*1.05,
      color:palette[Math.floor(random()*palette.length)],
      phase:random()*Math.PI*2,twinkle:0.001+random()*.0021,
      shine:i%16===0,drift:(random()-.5)*0.5
    }));
    meteors=[{delay:3500,duration:1150,x:.82,y:.16},{delay:11500,duration:950,x:.94,y:.35}];
    draw(performance.now());
  }
  function glow(x,y,rx,ry,color){
    ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
    const g=ctx.createRadialGradient(0,0,.02,0,0,1);
    g.addColorStop(0,`rgba(${color},.27)`);
    g.addColorStop(.28,`rgba(${color},.15)`);
    g.addColorStop(.72,`rgba(${color},.04)`);
    g.addColorStop(1,`rgba(${color},0)`);
    ctx.fillStyle=g;ctx.beginPath();ctx.arc(0,0,1,0,Math.PI*2);ctx.fill();ctx.restore();
  }
  function draw(t){
    if (!width||!height) return;
    ctx.clearRect(0,0,width,height);
    const shift=motion.matches?0:Math.sin(t/18500);
    const shift2=motion.matches?0:Math.cos(t/23000);
    ctx.globalCompositeOperation='screen';
    glow(width*(.045+.018*shift),height*(.32+.022*shift2),width*.39,height*.49,'143,76,236');
    glow(width*(.95-.027*shift2),height*(.24+.025*shift),width*.35,height*.44,'82,126,244');
    glow(width*(.66+.012*shift),height*(.94-.02*shift2),width*.40,height*.32,'202,77,169');
    ctx.globalCompositeOperation='source-over';
    stars.forEach(s=>{
      const breath=motion.matches?.8:(.61+.39*Math.sin(t*s.twinkle+s.phase));
      const alpha=Math.max(.2,Math.min(1,breath));
      const x=s.x+(motion.matches?0:Math.sin(t/24000+s.phase)*1.8);
      const y=s.y+(motion.matches?0:Math.cos(t/19000+s.phase)*2.2);
      ctx.fillStyle=`rgba(${s.color},${alpha})`;
      ctx.beginPath();ctx.arc(x,y,s.size,0,Math.PI*2);ctx.fill();
      if(s.shine){
        ctx.strokeStyle=`rgba(${s.color},${alpha*.48})`;
        ctx.lineWidth=.7;ctx.beginPath();ctx.moveTo(x-6,y);ctx.lineTo(x+6,y);ctx.moveTo(x,y-6);ctx.lineTo(x,y+6);ctx.stroke();
      }
    });
    if(!motion.matches&&width>=700){
      for(const m of meteors){
        const period=18000;const passed=(t+m.delay)%period;
        if(passed<m.duration){
          const p=passed/m.duration;
          const headX=width*m.x-p*width*.55;
          const headY=height*m.y+p*height*.25;
          const g=ctx.createLinearGradient(headX,headY,headX+95,headY-42);
          g.addColorStop(0,'rgba(255,255,255,.94)');g.addColorStop(.2,'rgba(210,193,255,.65)');g.addColorStop(1,'rgba(120,151,255,0)');
          ctx.strokeStyle=g;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(headX,headY);ctx.lineTo(headX+95,headY-42);ctx.stroke();
        }
      }
    }
  }
  function active(){return !document.hidden&&!document.documentElement.classList.contains('zchristmas-on')&&!document.querySelector('.zpv-overlay');}
  function tick(t){
    if(!live)return;
    if(active() && (t-last>(width<700?55:34))){draw(t);last=t;}
    raf=requestAnimationFrame(tick);
  }
  function sync(){
    if(motion.matches){draw(performance.now());return;}
    if(!live){live=true;raf=requestAnimationFrame(tick);}
  }
  let resizeTimer=0;
  window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(resize,120)},{passive:true});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)draw(performance.now())});
  if(motion.addEventListener)motion.addEventListener('change',()=>{draw(performance.now());sync()});
  resize();sync();
})();
