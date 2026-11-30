package com.zorvi.tv;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.ImageView;
import android.util.LruCache;
import android.widget.FrameLayout;
import android.widget.GridLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;
import android.widget.VideoView;

import org.json.JSONArray;
import org.json.JSONObject;
import java.net.HttpURLConnection;
import java.net.URL;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.util.ArrayList;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Native D-pad focused TV catalog and player. No WebView. */
public final class MainActivity extends Activity {
    private static final String CATALOG = "https://zorvi.live/api/tv/catalog?region=US&language=en";
    private static final String DEMO = "https://zorvi.live/assets/downloads/zorvi-native-video-test.mp4";
    private static final int BACKGROUND = 0xff100b1d, CARD = 0xff30213e, ACCENT = 0xffd3a6ff, WHITE=0xfff8f1ff;
    private final Handler timer = new Handler(Looper.getMainLooper());
    private final ExecutorService imagePool = Executors.newFixedThreadPool(3);
    private final LruCache<String, Bitmap> posterCache = new LruCache<String, Bitmap>(24*1024){@Override protected int sizeOf(String key,Bitmap value){return Math.max(1,value.getByteCount()/1024);}};
    private final ArrayList<JSONObject> trending = new ArrayList<>(), movies=new ArrayList<>(), series=new ArrayList<>();
    private final ArrayList<String> playbackUrls=new ArrayList<>(), playbackNames=new ArrayList<>();
    private FrameLayout root, playerLayer;
    private LinearLayout page, videoControls, details;
    private GridLayout grid;
    private TextView titleText, overviewText, statusText, playerTitle;
    private VideoView video;
    private Button playButton, sourceButton;
    private int sourceIndex=0;
    private String currentTab="trending";
    private JSONObject selected;
    private boolean inPlayer=false, controlsVisible=true;
    private Runnable hideTask;
    private Button accountButton;
    private final Handler accountHandler = new Handler(Looper.getMainLooper());
    private String tvBearer;
    private android.app.AlertDialog pairingDialog;
    private boolean pairingActive = false;


    @Override public void onCreate(Bundle b){super.onCreate(b);getWindow().getDecorView().setSystemUiVisibility(
        View.SYSTEM_UI_FLAG_FULLSCREEN|View.SYSTEM_UI_FLAG_HIDE_NAVIGATION|View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        root=new FrameLayout(this);root.setBackgroundColor(BACKGROUND);setContentView(root);buildPage();buildPlayer();addTestTile();renderCards();loadCatalog();}

    private int px(float dp){return (int)(dp*getResources().getDisplayMetrics().density);}
    private GradientDrawable bg(int color, int stroke){GradientDrawable d=new GradientDrawable();d.setColor(color);d.setCornerRadius(px(13));d.setStroke(px(1),stroke);return d;}
    private TextView label(String text,int sp, boolean bold){TextView t=new TextView(this);t.setText(text);t.setTextSize(sp);t.setTextColor(WHITE);if(bold)t.setTypeface(Typeface.DEFAULT,Typeface.BOLD);return t;}
    private Button button(String text){Button b=new Button(this);b.setText(text);b.setAllCaps(false);b.setTextSize(18);b.setTextColor(WHITE);b.setBackground(bg(CARD,0xff7c5c9e));b.setFocusable(true);b.setFocusableInTouchMode(false);b.setPadding(px(14),px(10),px(14),px(10));b.setOnFocusChangeListener((v,has)->v.setBackground(bg(has?0xff8457b2:CARD,has?ACCENT:0xff7c5c9e)));return b;}
    private void buildPage(){
        page=new LinearLayout(this);page.setOrientation(LinearLayout.VERTICAL);page.setPadding(px(40),px(24),px(40),px(20));root.addView(page,new FrameLayout.LayoutParams(-1,-1));
        TextView logo=label("ZORVI",46,true);logo.setTextColor(ACCENT);page.addView(logo);
        accountButton=button("Connect Zorvi account");
        page.addView(accountButton,new LinearLayout.LayoutParams(px(310),px(56)));
        accountButton.setOnClickListener(v->{if(tvBearer==null)startPairing();else new android.app.AlertDialog.Builder(this).setTitle("Zorvi account").setMessage("Sign out of this TV?").setPositiveButton("Sign out",(d,w)->signOutTV()).setNegativeButton("Cancel",null).show();});
        TextView head=label("Movies & series",22,true);head.setPadding(0,px(8),0,px(12));page.addView(head);
        LinearLayout tabs=new LinearLayout(this);tabs.setOrientation(LinearLayout.HORIZONTAL);page.addView(tabs);
        for(String tab:new String[]{"trending","movies","series"}){Button b=button(tab.substring(0,1).toUpperCase()+tab.substring(1));LinearLayout.LayoutParams p=new LinearLayout.LayoutParams(px(172),px(54));p.setMargins(0,0,px(12),px(10));tabs.addView(b,p);b.setOnClickListener(v->{currentTab=tab;renderCards();});}
        LinearLayout body=new LinearLayout(this);body.setOrientation(LinearLayout.HORIZONTAL);page.addView(body,new LinearLayout.LayoutParams(-1,0,1));
        ScrollView scroll=new ScrollView(this);body.addView(scroll,new LinearLayout.LayoutParams(0,-1,7));grid=new GridLayout(this);grid.setColumnCount(4);scroll.addView(grid);
        details=new LinearLayout(this);details.setOrientation(LinearLayout.VERTICAL);details.setPadding(px(25),px(25),px(20),px(25));details.setBackground(bg(0xff1d142e,0xff624583));LinearLayout.LayoutParams detailLP=new LinearLayout.LayoutParams(0,-1,3);detailLP.setMargins(px(20),0,0,0);body.addView(details,detailLP);
        titleText=label("Loading catalog…",26,true);details.addView(titleText);overviewText=label("Select a title",16,false);overviewText.setPadding(0,px(16),0,px(16));details.addView(overviewText,new LinearLayout.LayoutParams(-1,0,1));
        Button selectedPlay=button("▶ Play video");details.addView(selectedPlay,new LinearLayout.LayoutParams(-1,px(70)));selectedPlay.setOnClickListener(v->{if(selected!=null)playTitle(selected);});
        Button test=button("▶ Test player controls");LinearLayout.LayoutParams testP=new LinearLayout.LayoutParams(-1,px(70));testP.setMargins(0,px(10),0,0);details.addView(test,testP);test.setOnClickListener(v->startPlayback("Zorvi playback test",DEMO,"Test video"));
        statusText=label("Connecting…",14,false);statusText.setTextColor(0xffd0b5d9);statusText.setPadding(0,px(14),0,0);page.addView(statusText);
    }
    private void buildPlayer(){
        playerLayer=new FrameLayout(this);playerLayer.setBackgroundColor(Color.BLACK);root.addView(playerLayer,new FrameLayout.LayoutParams(-1,-1));playerLayer.setVisibility(View.GONE);
        video=new VideoView(this);playerLayer.addView(video,new FrameLayout.LayoutParams(-1,-1));
        video.setOnErrorListener((mp,what,extra)->{statusOnPlayer("Unable to play this source on this TV. Choose another compatible stream.");wake();return true;});
        video.setOnPreparedListener(mp->{mp.setOnInfoListener((m,w,e)->false);statusOnPlayer("");});
        playerTitle=label("Zorvi video",28,true);FrameLayout.LayoutParams tp=new FrameLayout.LayoutParams(-2,-2,Gravity.TOP|Gravity.LEFT);tp.setMargins(px(40),px(25),px(40),0);playerLayer.addView(playerTitle,tp);
        videoControls=new LinearLayout(this);videoControls.setPadding(px(16),px(16),px(16),px(16));videoControls.setOrientation(LinearLayout.HORIZONTAL);videoControls.setBackground(bg(0xee20152f,0xff8a66af));
        FrameLayout.LayoutParams bar=new FrameLayout.LayoutParams(-1,px(98),Gravity.BOTTOM);bar.setMargins(px(40),0,px(40),px(30));playerLayer.addView(videoControls,bar);
        playButton=button("Ⅱ Pause");videoControls.addView(playButton,new LinearLayout.LayoutParams(0,-1,2));playButton.setOnClickListener(v->togglePlay());
        sourceButton=button("Servers");videoControls.addView(sourceButton,new LinearLayout.LayoutParams(0,-1,2));sourceButton.setOnClickListener(v->showSources());
        Button seekBack=button("−10s");videoControls.addView(seekBack,new LinearLayout.LayoutParams(0,-1,1));seekBack.setOnClickListener(v->seekBy(-10));
        Button seekNext=button("+10s");videoControls.addView(seekNext,new LinearLayout.LayoutParams(0,-1,1));seekNext.setOnClickListener(v->seekBy(10));
        Button episodes=button("Episodes");videoControls.addView(episodes,new LinearLayout.LayoutParams(0,-1,2));episodes.setOnClickListener(v->showEpisodes());
        Button back=button("Back");videoControls.addView(back,new LinearLayout.LayoutParams(0,-1,2));back.setOnClickListener(v->stopPlayback());
    }
    private void statusOnPlayer(String text){runOnUiThread(()->{if(text!=null&&!text.isEmpty())Toast.makeText(this,text,Toast.LENGTH_LONG).show();});}
    private String text(JSONObject item,String a,String b){String s=item.optString(a,"");return s.isEmpty()?item.optString(b,"Untitled"):s;}
    private void loadCatalog(){new Thread(()->{try{URL url=new URL(CATALOG);HttpURLConnection con=(HttpURLConnection)url.openConnection();con.setConnectTimeout(10000);con.setReadTimeout(10000);con.setRequestProperty("Accept","application/json");if(con.getResponseCode()!=200)throw new Exception("HTTP "+con.getResponseCode());InputStream in=con.getInputStream();ByteArrayOutputStream out=new ByteArrayOutputStream();byte[] buf=new byte[8192];int n;while((n=in.read(buf))!=-1)out.write(buf,0,n);in.close();con.disconnect();JSONObject all=new JSONObject(out.toString("UTF-8"));
        JSONArray t=all.optJSONArray("trending"),m=all.optJSONArray("movies"),s=all.optJSONArray("series");copy(t,trending);copy(m,movies);copy(s,series);runOnUiThread(()->{statusText.setText("OK: Select   •   Back: Return   •   Playback requires native-compatible streams");renderCards();});}
        catch(Exception e){runOnUiThread(()->{statusText.setText("Catalog unavailable: "+e.getMessage());titleText.setText("Could not load catalog");});}}).start();}
    private void addTestTile(){
        try{JSONObject test=new JSONObject();test.put("id",-1);test.put("title","▶ Test Zorvi TV remote & player");test.put("overview","Original test video for remote and playback controls, not a real movie.");test.put("nativeStreamUrl",DEMO);trending.add(test);movies.add(test);series.add(test);}catch(Exception ignored){}
    }
    private String posterUrl(JSONObject item){String path=item.optString("poster_path","");if(!path.matches("/[a-zA-Z0-9_/.-]+")||path.contains(".."))return null;return "https://image.tmdb.org/t/p/w342"+path;}
    private void loadPoster(ImageView view,String url){if(url==null)return;Bitmap cached=posterCache.get(url);if(cached!=null){view.setImageBitmap(cached);return;}
        view.setTag(url);imagePool.submit(()->{Bitmap image=null;HttpURLConnection con=null;try{con=(HttpURLConnection)new URL(url).openConnection();con.setConnectTimeout(5000);con.setReadTimeout(5000);con.setInstanceFollowRedirects(false);try(InputStream in=con.getInputStream()){image=BitmapFactory.decodeStream(in);} }catch(Exception ignored){}finally{if(con!=null)con.disconnect();}
            if(image!=null){posterCache.put(url,image);Bitmap done=image;runOnUiThread(()->{if(url.equals(view.getTag()))view.setImageBitmap(done);});}
        });
    }
    private void copy(JSONArray arr,ArrayList<JSONObject> dest){if(arr==null)return;for(int i=0;i<Math.min(arr.length(),60);i++){JSONObject j=arr.optJSONObject(i);if(j!=null)dest.add(j);}}
    private void renderCards(){grid.removeAllViews();ArrayList<JSONObject> items=currentTab.equals("movies")?movies:currentTab.equals("series")?series:trending;
        for(int i=0;i<Math.min(items.size(),40);i++){
            JSONObject item=items.get(i);LinearLayout card=new LinearLayout(this);card.setOrientation(LinearLayout.VERTICAL);
            card.setFocusable(true);card.setFocusableInTouchMode(false);card.setBackground(bg(CARD,0xff75538e));card.setPadding(px(5),px(5),px(5),px(6));
            ImageView art=new ImageView(this);art.setBackgroundColor(0xff422854);art.setScaleType(ImageView.ScaleType.CENTER_CROP);
            card.addView(art,new LinearLayout.LayoutParams(-1,px(191)));loadPoster(art,posterUrl(item));
            TextView caption=label(text(item,"title","name"),16,true);caption.setGravity(Gravity.CENTER);caption.setMaxLines(2);caption.setEllipsize(android.text.TextUtils.TruncateAt.END);caption.setPadding(px(5),px(6),px(5),0);
            card.addView(caption,new LinearLayout.LayoutParams(-1,px(54)));
            GridLayout.LayoutParams p=new GridLayout.LayoutParams();p.width=px(188);p.height=px(264);p.setMargins(px(4),px(5),px(5),px(8));grid.addView(card,p);
            card.setOnFocusChangeListener((v,f)->{card.setBackground(bg(f?0xff6d448f:CARD,f?ACCENT:0xff75538e));if(f)select(item);});
            card.setOnClickListener(v->{select(item);playTitle(item);});if(i==0){select(item);card.requestFocus();}
        }
    }
    private void select(JSONObject item){selected=item;titleText.setText(text(item,"title","name"));overviewText.setText(item.optString("overview","No description available")+"\n\nNative video playback is available only when Zorvi supplies a direct compatible stream.");}
    private boolean allowed(String link){if(link==null||!link.startsWith("https://"))return false;try{String p=new URL(link).getPath().toLowerCase();return p.matches(".*\\.(mp4|m3u8|mpd)$");}catch(Exception e){return false;}}
    private void playTitle(JSONObject item){playbackUrls.clear();playbackNames.clear();String direct=item.optString("nativeStreamUrl","");if(allowed(direct)){playbackUrls.add(direct);playbackNames.add("Zorvi video");}JSONArray list=item.optJSONArray("nativeStreams");if(list==null)list=item.optJSONArray("playbackSources");if(list!=null)for(int i=0;i<list.length();i++){JSONObject source=list.optJSONObject(i);if(source==null)continue;String stream=source.optString("url",source.optString("nativeStreamUrl",""));if(allowed(stream)){playbackUrls.add(stream);playbackNames.add(source.optString("name","Server "+(i+1)));}}
        if(playbackUrls.isEmpty()){Toast.makeText(this,"This title has no native-compatible stream yet",Toast.LENGTH_LONG).show();return;}sourceIndex=0;startPlayback(text(item,"title","name"),playbackUrls.get(0),playbackNames.get(0));}
    private void startPlayback(String name,String url,String source){inPlayer=true;sourceIndex=0;playerLayer.setVisibility(View.VISIBLE);playerTitle.setText(name+"  ·  "+source);video.setVideoURI(Uri.parse(url));video.requestFocus();video.start();playButton.setText("Ⅱ Pause");wake();playButton.requestFocus();}
    private void togglePlay(){if(!inPlayer)return;if(video.isPlaying()){video.pause();playButton.setText("▶ Play");}else{video.start();playButton.setText("Ⅱ Pause");}wake();}
    private void seekBy(int seconds){if(!inPlayer)return;int pos=video.getCurrentPosition()+seconds*1000;int length=video.getDuration();if(length>0)pos=Math.min(pos,length);video.seekTo(Math.max(0,pos));wake();}
    private void showEpisodes(){
        if(selected==null){statusOnPlayer("Select a series first.");return;}
        JSONArray eps=selected.optJSONArray("episodes");
        if(eps==null || eps.length()==0){statusOnPlayer("This series does not have native playable episodes configured.");wake();return;}
        ArrayList<JSONObject> valid=new ArrayList<>();ArrayList<String> labels=new ArrayList<>();
        for(int i=0;i<eps.length();i++){JSONObject e=eps.optJSONObject(i);if(e==null)continue;String url=e.optString("nativeStreamUrl","");if(!allowed(url))continue;valid.add(e);labels.add("S"+e.optInt("season_number",1)+" E"+e.optInt("episode_number",i+1)+" · "+text(e,"name","title"));}
        if(valid.isEmpty()){statusOnPlayer("No native playable episode streams configured.");return;}
        new android.app.AlertDialog.Builder(this).setTitle("Episodes").setItems(labels.toArray(new String[0]),(d,which)->{
            JSONObject ep=valid.get(which);playTitle(ep);wake();
        }).setNegativeButton("Back",(d,w)->wake()).show();
    }
    private void showSources(){if(playbackUrls.size()<=1){Toast.makeText(this,"No alternate native stream configured",Toast.LENGTH_SHORT).show();wake();return;}new android.app.AlertDialog.Builder(this).setTitle("Choose stream").setItems(playbackNames.toArray(new String[0]),(dialog,which)->{sourceIndex=which;video.setVideoURI(Uri.parse(playbackUrls.get(which)));video.start();playerTitle.setText(playbackNames.get(which));wake();playButton.requestFocus();}).setNegativeButton("Cancel",(d,w)->wake()).show();}
    private void stopPlayback(){inPlayer=false;timer.removeCallbacksAndMessages(null);video.stopPlayback();playerLayer.setVisibility(View.GONE);controlsVisible=true;page.requestFocus();}
    private void wake(){if(!inPlayer)return;timer.removeCallbacksAndMessages(null);controlsVisible=true;videoControls.setAlpha(1f);videoControls.setVisibility(View.VISIBLE);hideTask=()->{if(inPlayer){videoControls.animate().alpha(0f).setDuration(350).withEndAction(()->{if(inPlayer){videoControls.setVisibility(View.GONE);controlsVisible=false;video.requestFocus();}}).start();}};timer.postDelayed(hideTask,5000);}

    private JSONObject requestDevice(String endpoint,JSONObject body,String token) throws Exception {
        HttpURLConnection conn=(HttpURLConnection)new URL("https://zorvi.live/api/tv/device"+endpoint).openConnection();
        conn.setConnectTimeout(12000);conn.setReadTimeout(12000);conn.setRequestProperty("Accept","application/json");
        if(token!=null)conn.setRequestProperty("Authorization","Bearer "+token);
        if(body!=null){conn.setRequestMethod("POST");conn.setDoOutput(true);conn.setRequestProperty("Content-Type","application/json");
            byte[] payload=body.toString().getBytes("UTF-8");try(java.io.OutputStream out=conn.getOutputStream()){out.write(payload);}}
        int http=conn.getResponseCode();if(http<200||http>=300){conn.disconnect();throw new Exception("HTTP "+http);}
        try(InputStream stream=conn.getInputStream()){ByteArrayOutputStream b=new ByteArrayOutputStream();byte[] buf=new byte[2048];int n;
            while((n=stream.read(buf))!=-1)b.write(buf,0,n);
            return new JSONObject(b.toString("UTF-8"));}
        finally{conn.disconnect();}
    }
    private void startPairing(){
        if(pairingActive)return;pairingActive=true;
        pairingDialog=new android.app.AlertDialog.Builder(this)
            .setTitle("Connect your Zorvi TV")
            .setMessage("Generating your four-digit code…")
            .setNegativeButton("Cancel",(d,w)->{pairingActive=false;accountHandler.removeCallbacksAndMessages(null);})
            .create();
        pairingDialog.setOnDismissListener(d->{pairingActive=false;accountHandler.removeCallbacksAndMessages(null);});
        pairingDialog.setOnShowListener(d->{Button cancel=pairingDialog.getButton(android.app.AlertDialog.BUTTON_NEGATIVE);if(cancel!=null)cancel.requestFocus();});
        pairingDialog.show();
        imagePool.submit(()->{try{JSONObject body=new JSONObject();body.put("deviceName","Android / Fire TV");
            JSONObject result=requestDevice("/start",body,null);String secret=result.getString("deviceSecret"),code=result.getString("code");
            runOnUiThread(()->{if(pairingActive&&pairingDialog!=null){pairingDialog.setMessage("On your phone open:\nzorvi.live/tv/activate\n\nEnter this four-digit TV code:\n\n"+code+"\n\nExpires after 5 minutes.");pollPairing(secret,System.currentTimeMillis()+600000);}});
        }catch(Exception e){runOnUiThread(()->{if(pairingActive&&pairingDialog!=null)pairingDialog.setMessage("Could not connect to Zorvi. Check your network and retry.");});}});
    }
    private void pollPairing(String secret,long expiry){
        if(!pairingActive)return;
        if(System.currentTimeMillis()>expiry){pairingDialog.setMessage("Code expired. Cancel and try again.");return;}
        accountHandler.postDelayed(()->imagePool.submit(()->{
            try{JSONObject body=new JSONObject();body.put("deviceSecret",secret);JSONObject response=requestDevice("/poll",body,null);
                if("approved".equals(response.optString("status"))){String bearer=response.getString("accessToken");JSONObject person=requestDevice("/me",null,bearer);
                    String email=person.getJSONObject("user").getString("email");runOnUiThread(()->{if(!pairingActive)return;tvBearer=bearer;accountButton.setText("Account · "+email);pairingDialog.dismiss();Toast.makeText(this,"Zorvi account linked",Toast.LENGTH_SHORT).show();});
                }else runOnUiThread(()->pollPairing(secret,expiry));
            }catch(Exception e){runOnUiThread(()->{if(pairingActive&&pairingDialog!=null)pairingDialog.setMessage("Pairing failed or expired. Cancel and try again.");});}
        }),4000);
    }
    private void signOutTV(){String old=tvBearer;tvBearer=null;accountButton.setText("Connect Zorvi account");
        if(old!=null)imagePool.submit(()->{try{requestDevice("/logout",new JSONObject(),old);}catch(Exception ignored){}});
    }
    @Override public boolean dispatchKeyEvent(KeyEvent event){if(event.getAction()==KeyEvent.ACTION_DOWN&&inPlayer){int code=event.getKeyCode();if(code==KeyEvent.KEYCODE_BACK||code==KeyEvent.KEYCODE_ESCAPE){stopPlayback();return true;}if(code==KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE||code==KeyEvent.KEYCODE_MEDIA_PLAY||code==KeyEvent.KEYCODE_MEDIA_PAUSE){togglePlay();return true;}boolean nav=code==KeyEvent.KEYCODE_DPAD_UP||code==KeyEvent.KEYCODE_DPAD_DOWN||code==KeyEvent.KEYCODE_DPAD_LEFT||code==KeyEvent.KEYCODE_DPAD_RIGHT||code==KeyEvent.KEYCODE_DPAD_CENTER||code==KeyEvent.KEYCODE_ENTER;if(nav){boolean wasHidden=!controlsVisible;wake();if(wasHidden){playButton.requestFocus();return true;}}}return super.dispatchKeyEvent(event);}
    @Override public void onBackPressed(){if(inPlayer)stopPlayback();else super.onBackPressed();}
    @Override protected void onPause(){super.onPause();if(inPlayer&&video.isPlaying())video.pause();}
    @Override protected void onDestroy(){timer.removeCallbacksAndMessages(null);accountHandler.removeCallbacksAndMessages(null);imagePool.shutdownNow();super.onDestroy();}
}
