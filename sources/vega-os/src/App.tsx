import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {BackHandler, FlatList, Image, Pressable, StyleSheet, Text, View, useWindowDimensions} from 'react-native';
import {useTVEventHandler} from '@amazon-devices/react-native-kepler';
import {KeplerVideoSurfaceView, VideoPlayer} from '@amazon-devices/react-native-w3cmedia';

// ZORVI Vega-native app. No WebView. Tested for syntax; SDK build and Fire TV hardware verification required.
// VideoPlayer URL mode handles directly playable clear MP4. HLS/DASH and DRM need additional SDK integration.
type Source = {name: string; url: string};
type Entry = {id: number; title?: string; name?: string; overview?: string; poster_path?: string; backdrop_path?: string; media_type?: string; nativeStreamUrl?: string; nativeStreams?: Source[]; episodes?: (Entry & {season_number?:number;episode_number?:number})[]};
type Section = 'trending'|'movies'|'series';
type Look='zorvi'|'netflix'|'prime';
const looks:Record<Look,{label:string;bg:string;panel:string;accent:string;columns:number}>={zorvi:{label:'Original Zorvi',bg:'#100a20',panel:'#1b122e',accent:'#ddaaff',columns:4},netflix:{label:'Netflix style',bg:'#141414',panel:'#242424',accent:'#e50914',columns:5},prime:{label:'Prime style',bg:'#0b1422',panel:'#152437',accent:'#8fd5ff',columns:3}};
const API = 'https://zorvi.live/api/tv/catalog?region=US&language=en';
const DEMO = 'https://zorvi.live/assets/downloads/zorvi-native-video-test.mp4';
const TEST: Entry = {id:-1, title:'▶ Test Zorvi remote & player', overview:'An original seven-second player test clip. Not a real movie.', nativeStreamUrl:DEMO};
const titleOf = (e:Entry) => e.title || e.name || 'Untitled';
const validMP4 = (url?:string) => !!url && /^https:\/\/[^\s]+\.mp4(?:\?[^\s]*)?$/i.test(url);
const sourcesOf = (e:Entry) => {
  const results:Source[]=[];
  if(validMP4(e.nativeStreamUrl)) results.push({name:'Zorvi',url:e.nativeStreamUrl!});
  for(const s of (e.nativeStreams || [])) if(s && validMP4(s.url) && !results.some(x=>x.url===s.url)) results.push({name:s.name || 'Server',url:s.url});
  return results;
};
const poster = (e:Entry,look:Look) => {const path=look==='prime'?(e.backdrop_path||e.poster_path):e.poster_path;return /^\/[a-zA-Z0-9_./-]+$/.test(path||'')&&!path?.includes('..')?'https://image.tmdb.org/t/p/'+(look==='prime'?'w500':'w342')+path:undefined};
function TVButton({label,onPress,preferred=false,muted=false,onFocus}: {label:string;onPress:()=>void;preferred?:boolean;muted?:boolean;onFocus?:()=>void}) {
  const [focused,setFocused]=useState(false);
  return <Pressable focusable hasTVPreferredFocus={preferred} onPress={onPress} onFocus={()=>{setFocused(true);onFocus?.()}} onBlur={()=>setFocused(false)}
    style={[styles.button,muted && styles.muted,focused && styles.buttonFocus]}>
    <Text style={[styles.buttonText,focused && styles.focusText]}>{label}</Text>
  </Pressable>;
}
function PlayerScreen({entry,close}:{entry:Entry;close:()=>void}) {
  const [current,setCurrent]=useState<Entry>(entry);
  const streams=useMemo(()=>sourcesOf(current),[current]);
  const [index,setIndex]=useState(0);
  const [ready,setReady]=useState(false);
  const [playing,setPlaying]=useState(false);
  const [visible,setVisible]=useState(true);
  const [serverMenu,setServerMenu]=useState(false);
  const [episodeMenu,setEpisodeMenu]=useState(false);
  const [error,setError]=useState('');
  const ref=useRef<VideoPlayer|null>(null);
  const surface=useRef<string|null>(null);
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const wake=useCallback(()=>{if(timer.current)clearTimeout(timer.current);setVisible(true);if(!serverMenu&&!episodeMenu)timer.current=setTimeout(()=>setVisible(false),5000)},[serverMenu,episodeMenu]);
  useEffect(()=>{wake();return()=>{if(timer.current)clearTimeout(timer.current)}},[wake]);
  useEffect(()=>{
    let cancelled=false;setReady(false);setPlaying(false);setError('');surface.current=null;
    const p=new VideoPlayer(); ref.current=p;
    p.initialize().then(()=>{
      if(cancelled)return;
      p.src=streams[index]?.url || '';p.load();setReady(true);
    }).catch((e:Error)=>{if(!cancelled)setError('Vega player failed to initialize: '+String(e?.message||e))});
    return()=>{cancelled=true;try{p.pause()}catch(_){};if(surface.current){try{p.clearSurfaceHandle(surface.current)}catch(_){}};ref.current=null};
  },[streams,index]);
  const attach=useCallback((handle:string)=>{surface.current=handle;const p=ref.current;if(!p)return;try{p.setSurfaceHandle(handle);Promise.resolve(p.play()).then(()=>setPlaying(true)).catch(()=>{setError('Press Play to start playback.');setPlaying(false)})}catch(e){setError('Unable to start video on this Vega device.')}},[]);
  const toggle=useCallback(()=>{const p=ref.current;if(!p)return;try{if(playing){p.pause();setPlaying(false)}else{Promise.resolve(p.play()).then(()=>setPlaying(true)).catch(()=>setError('Playback is unavailable.'))}}catch(_){setError('Playback failed.')}wake()},[playing,wake]);
  const seek=useCallback((offset:number)=>{const p=ref.current;if(!p)return;try{p.currentTime=Math.max(0,(Number(p.currentTime)||0)+offset)}catch(_){}wake()},[wake]);
  // High-level remote input. Filter key-up events so one press does not toggle twice.
  useTVEventHandler(e=>{if(e.eventKeyAction!==undefined && e.eventKeyAction!==0)return;const k=String(e.eventType||'').toLowerCase();
    if(k==='playpause'||k==='play'||k==='pause'){if(!visible)wake();else toggle();return}
    if(k==='left'||k==='right'||k==='up'||k==='down'||k==='select'){if(!visible)wake();else wake()}
  });
  useEffect(()=>{const sub=BackHandler.addEventListener('hardwareBackPress',()=>{if(serverMenu||episodeMenu){setServerMenu(false);setEpisodeMenu(false);wake()}else close();return true});return()=>sub.remove()},[serverMenu,episodeMenu,close,wake]);
  return <View style={styles.player}>
    {ready && <KeplerVideoSurfaceView style={StyleSheet.absoluteFill} onSurfaceViewCreated={attach} scalingmode="fit" />}
    {!!error && <Text style={styles.playerError}>{error}</Text>}
    {visible && <View style={styles.playerUI}>
      <Text style={styles.playerTitle}>{titleOf(current)}</Text>
      {episodeMenu ? <View style={styles.controls}>
        {(entry.episodes||[]).filter(e=>sourcesOf(e).length>0).map((e,i)=><TVButton key={String(e.id)+'-'+i}
          label={'S'+(e.season_number||1)+' E'+(e.episode_number||1)+' · '+titleOf(e)}
          onPress={()=>{setCurrent(e);setIndex(0);setEpisodeMenu(false);wake()}} />)}
        {(entry.episodes||[]).filter(e=>sourcesOf(e).length>0).length===0 && <Text style={styles.note}>No playable episodes are configured.</Text>}
        <TVButton label="Back to controls" onPress={()=>{setEpisodeMenu(false);wake()}} />
      </View> : serverMenu ? <View style={styles.controls}>
        {streams.map((s,i)=><TVButton key={s.url} label={(i===index?'● ':'')+s.name} onPress={()=>{setIndex(i);setServerMenu(false);wake()}} preferred={i===index}/>)}
        <TVButton label="Back to controls" onPress={()=>{setServerMenu(false);wake()}}/>
      </View> : <View style={styles.controls}>
        <TVButton label={playing?'Ⅱ Pause':'▶ Play'} onPress={toggle} preferred/>
        <TVButton label="−10s" onPress={()=>seek(-10)}/>
        <TVButton label="+10s" onPress={()=>seek(10)}/>
        <TVButton label="Servers" onPress={()=>{setServerMenu(true);wake()}} muted/>
        <TVButton label="Episodes" onPress={()=>{setEpisodeMenu(true);wake()}} muted/>
        <TVButton label="Back" onPress={close} muted/>
      </View>}
      <Text style={styles.hint}>Controls fade after 5 seconds • Press remote to show</Text>
    </View>}
  </View>;
}

// Native Vega TV account pairing (no browser/WebView). Tokens are scoped to this app session.
function TVAccountScreen({done,close,email,token,onSignOut}:{done:(email:string,token:string)=>void;close:()=>void;email:string;token:string;onSignOut:()=>void}) {
  const [code,setCode]=useState('');
  const [secret,setSecret]=useState('');
  const [status,setStatus]=useState('Connect this TV with your phone.');
  const [busy,setBusy]=useState(false);
  const alive=useRef(true);
  const generation=useRef(0);
  const deadline=useRef(0);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;generation.current++}},[]);
  const base='https://zorvi.live/api/tv/device';
  const request=async (path:string,payload?:Record<string,string>,bearer?:string) => {
    const r=await fetch(base+path,{method:payload?'POST':'GET',headers:{Accept:'application/json',...(payload?{'Content-Type':'application/json'}:{}),...(bearer?{Authorization:'Bearer '+bearer}:{})},body:payload?JSON.stringify(payload):undefined});
    if(!r.ok && r.status!==202)throw new Error('TV authorization service unavailable');return r.json();
  };
  const start=async()=>{if(busy)return;const current=++generation.current;setBusy(true);setSecret('');setCode('');setStatus('Requesting code…');try{const data=await request('/start',{deviceName:'Amazon Vega OS'});if(!alive.current||current!==generation.current)return;deadline.current=Date.now()+Math.max(1,Math.min(600,Number(data.expiresIn)||300))*1000;setCode(data.code);setSecret(data.deviceSecret);setStatus('Enter the code at zorvi.live/tv/activate on your phone.')}catch(_){if(alive.current&&current===generation.current)setStatus('Could not start account linking.')}finally{if(alive.current&&current===generation.current)setBusy(false)}};
  useEffect(()=>{if(!secret)return;let active=true;let handle:ReturnType<typeof setTimeout>|undefined;const current=generation.current;
    const poll=async()=>{if(!active||current!==generation.current)return;if(Date.now()>=deadline.current){setSecret('');setCode('');setStatus('Code expired; request a new one.');return}
      try{const data=await request('/poll',{deviceSecret:secret});if(!active)return;if(data.status==='approved'){
        const me=await request('/me',undefined,data.accessToken);if(!active)return;setSecret('');setCode('');setStatus('Account connected for this session.');done(me.user?.email||'Account',data.accessToken);return
      }}catch(_){if(active)setStatus('Connection interrupted. Retrying while the code is valid.')}
      if(active)handle=setTimeout(poll,4000)};handle=setTimeout(poll,4000);
    return()=>{active=false;if(handle)clearTimeout(handle)};
  },[secret]);
  useEffect(()=>{const sub=BackHandler.addEventListener('hardwareBackPress',()=>{close();return true});return()=>sub.remove()},[close]);
  return <View style={styles.accountRoot}>
    <Text style={styles.brand}>ZORVI</Text>
    <Text style={styles.detailTitle}>{email?'Account linked':'Connect your Vega TV'}</Text>
    <Text style={styles.accountCode}>{code}</Text>
    <Text style={styles.description}>{status}</Text>
    <Text style={styles.description}>On your phone: zorvi.live/tv/activate</Text>
    <View style={styles.tabs}>{email?<TVButton label="Sign out" onPress={()=>{onSignOut();if(token)void request('/logout',{},token).catch(()=>{});setStatus('Signed out.')}} preferred/>:<TVButton label={busy?'Connecting…':'Sign in / create account'} onPress={start} preferred/>}<TVButton label={email?'Back':'Continue as guest'} onPress={close}/></View>
  </View>;
}

export const App=()=>{
  const {width}=useWindowDimensions();
  const [catalog,setCatalog]=useState<Record<Section,Entry[]>>({trending:[TEST],movies:[TEST],series:[TEST]});
  const [tab,setTab]=useState<Section>('trending');
  const [selected,setSelected]=useState<Entry>(TEST);
  const [player,setPlayer]=useState<Entry|null>(null);
  const [status,setStatus]=useState('Loading movies and series…');
  const [accountOpen,setAccountOpen]=useState(true);
  const [accountEmail,setAccountEmail]=useState('');
  const [accountToken,setAccountToken]=useState('');
  const [look,setLook]=useState<Look>('zorvi');
  const [appearanceOpen,setAppearanceOpen]=useState(false);
  const theme=looks[look];
  const cols=width>1350?theme.columns:Math.min(3,theme.columns);
  const close=useCallback(()=>setPlayer(null),[]);
  useEffect(()=>{let active=true;fetch(API).then(r=>{if(!r.ok)throw Error('Catalog not available');return r.json()}).then(data=>{if(!active)return;const entries=(key:Section)=>[TEST,...(Array.isArray(data[key])?data[key].slice(0,80):[])];setCatalog({trending:entries('trending'),movies:entries('movies'),series:entries('series')});setStatus('Use your remote to browse Zorvi.');}).catch(()=>{if(active)setStatus('Catalog unavailable. Player test is available.')});return()=>{active=false}},[]);
  useEffect(()=>{if(!appearanceOpen)return;const sub=BackHandler.addEventListener('hardwareBackPress',()=>{setAppearanceOpen(false);return true});return()=>sub.remove()},[appearanceOpen]);
  const sections:Section[]=['trending','movies','series'];
  if(player)return <PlayerScreen entry={player} close={close}/>;
  if(accountOpen)return <TVAccountScreen done={(email,token)=>{setAccountEmail(email);setAccountToken(token);setAccountOpen(false)}} close={()=>setAccountOpen(false)} email={accountEmail} token={accountToken} onSignOut={()=>{setAccountEmail('');setAccountToken('')}}/>;
  if(appearanceOpen)return <View style={[styles.accountRoot,{backgroundColor:theme.bg}]}><Text style={[styles.brand,{color:theme.accent}]}>Choose your appearance</Text>{(Object.keys(looks) as Look[]).map(key=><TVButton key={key} label={(look===key?'✓ ':'')+looks[key].label} preferred={look===key} onPress={()=>{setLook(key);setAppearanceOpen(false)}}/>)}<TVButton label="Back" onPress={()=>setAppearanceOpen(false)}/></View>;
  return <View style={[styles.root,{backgroundColor:theme.bg}]}>
    <View style={styles.header}><Text style={[styles.brand,{color:theme.accent}]}>ZORVI</Text><View style={styles.tabs}><TVButton label="Appearance" onPress={()=>setAppearanceOpen(true)} muted/><TVButton label={accountEmail?'Account':'Sign in'} onPress={()=>setAccountOpen(true)} muted/></View></View>
    <View style={styles.body}>
      <View style={styles.rail}>
        <Text style={styles.heading}>Discover</Text>
        <View style={styles.tabs}>{sections.map((key,i)=><TVButton key={key} label={key==='trending'?'Trending':key==='movies'?'Movies':'Series'} preferred={i===0} muted={key!==tab} onPress={()=>{setTab(key);setSelected(catalog[key][0]||TEST)}} />)}</View>
        <FlatList key={look+'-'+cols} data={catalog[tab]} numColumns={cols} keyExtractor={(e,i)=>String(e.id)+'-'+i}
          renderItem={({item})=><Pressable focusable onFocus={()=>setSelected(item)} onPress={()=>setSelected(item)} style={({focused})=>[styles.tile,focused&&styles.tileFocused]}>
            {poster(item,look)?<Image source={{uri:poster(item,look)}} style={[styles.poster,{aspectRatio:look==='prime'?1.78:0.78}]}/> : <View style={[styles.poster,styles.posterFallback]}><Text style={styles.posterLetter}>Z</Text></View>}
            <Text numberOfLines={2} style={styles.tileTitle}>{titleOf(item)}</Text>
          </Pressable>} />
      </View>
      <View style={[styles.detail,{backgroundColor:theme.panel}]}>
        <Text style={styles.tag}>{selected.media_type==='tv'?'SERIES':'MOVIE / SERIES'}</Text>
        <Text numberOfLines={3} style={styles.detailTitle}>{titleOf(selected)}</Text>
        <Text numberOfLines={9} style={styles.description}>{selected.overview||'No description available.'}</Text>
        <View style={{flex:1}} />
        <Text style={styles.note}>{sourcesOf(selected).length?'Direct playable source available.':'This title has no native-compatible stream configured yet.'}</Text>
        <TVButton label={sourcesOf(selected).length?'▶ Play video':'Playback unavailable'} onPress={()=>{if(sourcesOf(selected).length)setPlayer(selected)}} muted={!sourcesOf(selected).length}/>
        <TVButton label="▶ Test remote & player" onPress={()=>setPlayer(TEST)}/>
      </View>
    </View>
    <Text style={styles.footer}>◀ ▲ ▼ ▶ Navigate      OK Select      Back Return      {status}</Text>
  </View>;
};
const styles=StyleSheet.create({
 accountRoot:{flex:1,backgroundColor:'#110923',padding:55,justifyContent:'center',alignItems:'center',gap:20},accountCode:{color:'#ebcaff',fontWeight:'900',fontSize:60,letterSpacing:6},
 root:{flex:1,backgroundColor:'#100a20',paddingHorizontal:42,paddingTop:28},header:{height:92,flexDirection:'row',justifyContent:'space-between',alignItems:'center'},brand:{fontSize:54,fontWeight:'900',color:'#ddaaff'},headerRight:{fontSize:17,color:'#cdb6e4',letterSpacing:2},
 body:{flex:1,flexDirection:'row',gap:28,paddingBottom:22},rail:{flex:3},heading:{fontSize:32,color:'#fff',fontWeight:'800',marginBottom:15},tabs:{flexDirection:'row',gap:12,marginBottom:18},
 button:{backgroundColor:'#342344',borderRadius:12,borderWidth:2,borderColor:'#65477c',paddingHorizontal:21,paddingVertical:14,marginRight:5,marginBottom:4},muted:{backgroundColor:'#20152f'},buttonFocus:{backgroundColor:'#e4bbff',borderColor:'#fff',transform:[{scale:1.03}]},buttonText:{fontSize:19,color:'#fff',fontWeight:'800'},focusText:{color:'#16081c'},
 tile:{backgroundColor:'#21162f',flex:1,margin:7,borderWidth:3,borderColor:'#4e3765',borderRadius:14,overflow:'hidden',minWidth:0},tileFocused:{borderColor:'#e9caff',backgroundColor:'#694093',transform:[{scale:1.025}]},poster:{width:'100%',aspectRatio:0.78,backgroundColor:'#39204d'},posterFallback:{alignItems:'center',justifyContent:'center'},posterLetter:{fontSize:70,color:'#a47bc5',fontWeight:'900'},tileTitle:{color:'#fff',fontWeight:'800',fontSize:16,padding:9},
 detail:{flex:1,maxWidth:530,backgroundColor:'#1b122e',borderWidth:1,borderColor:'#66467e',borderRadius:20,padding:28},tag:{color:'#dab1ff',fontSize:14,fontWeight:'800',letterSpacing:2},detailTitle:{color:'#fff',fontSize:34,fontWeight:'900',marginTop:12},description:{fontSize:18,color:'#cfbfdc',lineHeight:26,marginTop:18},note:{color:'#caa5e8',fontSize:15,marginBottom:15},footer:{fontSize:15,color:'#bdaacb',paddingVertical:20},
 player:{flex:1,backgroundColor:'#000'},playerError:{position:'absolute',top:100,left:70,right:70,color:'#fff',fontSize:25},playerUI:{position:'absolute',bottom:34,left:36,right:36,padding:26,backgroundColor:'#1b112dee',borderRadius:18,borderWidth:1,borderColor:'#9e72c4'},playerTitle:{color:'#fff',fontSize:28,fontWeight:'900',marginBottom:18},controls:{flexDirection:'row',gap:10,flexWrap:'wrap'},hint:{color:'#cebadb',marginTop:9,fontSize:15}
});
export default App;
