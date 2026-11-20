import React, {useEffect,useRef,useState} from 'react';
import {View,Text,TextInput,Pressable,FlatList,StyleSheet,BackHandler} from 'react-native';
// Vega native scene: no WebView. Requires the Vega SDK's React Native runtime.
// Player integration needs a licensed native-compatible stream & the Vega video player SDK.
type Entry={id:number,title?:string,name?:string,overview?:string,nativeStreamUrl?:string};
export const App=()=>{
 const [items,setItems]=useState<Entry[]>([]); const [selection,setSelection]=useState<Entry|null>(null);
 const [status,setStatus]=useState('Loading titles…');
 useEffect(()=>{let active=true;fetch('https://zorvi.live/api/tv/catalog?region=US&language=en').then(r=>{if(!r.ok)throw Error('Catalog unreachable');return r.json()}).then(data=>{if(active){setItems((data.trending||[]).slice(0,40));setStatus('Press Select to inspect a title')}}).catch(()=>{if(active)setStatus('Unable to load Zorvi catalog')});return()=>{active=false}},[]);
 useEffect(()=>{const sub=BackHandler.addEventListener('hardwareBackPress',()=>{if(selection){setSelection(null);return true}return false});return()=>sub.remove()},[selection]);
 const label=(item:Entry)=>item.title||item.name||'Untitled';
 return <View style={styles.root}><Text style={styles.brand}>ZORVI</Text><Text style={styles.sub}>Vega OS · Native catalog</Text><Text style={styles.status}>{status}</Text>
 {selection ? <View style={styles.detail}><Text style={styles.head}>{label(selection)}</Text><Text style={styles.description}>{selection.overview||'No description available'}</Text><Text style={styles.warning}>Native playback requires an authorized stream and Vega player SDK integration. Browser embed URLs cannot be played here.</Text><Pressable onPress={()=>setSelection(null)} style={styles.button} hasTVPreferredFocus><Text style={styles.label}>Back</Text></Pressable></View>
 : <FlatList data={items} numColumns={4} keyExtractor={(i,n)=>String(i.id||n)} renderItem={({item,index})=><Pressable onPress={()=>setSelection(item)} style={styles.tile} hasTVPreferredFocus={index===0}><Text style={styles.title}>{label(item)}</Text></Pressable>}/>}
 </View>};
 const styles=StyleSheet.create({root:{flex:1,backgroundColor:'#0c0718',padding:52},brand:{fontSize:64,fontWeight:'900',color:'#d5a1ff'},sub:{color:'#b7a0ca',fontSize:20},status:{color:'#d8d0e1',fontSize:18,marginVertical:20},tile:{backgroundColor:'#302044',borderRadius:15,padding:25,margin:10,width:290,height:164,justifyContent:'center'},title:{fontSize:25,fontWeight:'700',color:'#fff'},detail:{gap:24,marginTop:32},head:{color:'#fff',fontSize:40,fontWeight:'700'},description:{color:'#ddd',fontSize:22},warning:{fontSize:20,color:'#dba7c7'},button:{padding:20,backgroundColor:'#ab78e2',width:160,borderRadius:12},label:{fontWeight:'700',fontSize:22,color:'#000'}});
