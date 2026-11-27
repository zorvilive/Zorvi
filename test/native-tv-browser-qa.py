"""Chromium-level TV QA, using mocked Zorvi APIs and an original test clip.
Not a substitute for testing on actual television hardware.
"""
from pathlib import Path
from threading import Thread
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
import json
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parent.parent
PLATFORMS=("samsung-tizen","lg-webos","vidaa-hosted")
LOOKS=("zorvi","netflix","prime")
TOKEN="b"*64
SECRET="a"*64
CATALOG=[{"id":i,"title":f"Test title {i}","overview":"Local QA fixture, not a licensed catalog title.","media_type":"movie","genre_ids":[28]} for i in range(1,17)]
SERIES=[{"id":101,"name":"Test series","media_type":"tv","overview":"Episode-only test fixture","episodes":[{"id":201,"title":"First episode","season_number":1,"episode_number":1,"nativeStreamUrl":"https://zorvi.live/assets/downloads/zorvi-native-video-test.mp4"},{"id":202,"title":"Second episode","season_number":1,"episode_number":2,"nativeStreamUrl":"https://zorvi.live/assets/downloads/zorvi-native-video-test.mp4"}]}]

def mock(route):
    url=route.request.url
    endpoint=url.split("?")[0].rsplit("/",1)[-1]
    headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"Content-Type, Authorization","Access-Control-Allow-Methods":"GET, POST, OPTIONS"}
    if route.request.method=="OPTIONS":
        route.fulfill(status=204,headers=headers);return
    if endpoint=="catalog":
        data={"trending":CATALOG,"movies":CATALOG,"series":SERIES}
        status=200
    elif "/api/browse/" in url:
        data={"results":CATALOG if endpoint=="movies" else SERIES,"total_pages":1};status=200
    elif endpoint=="start":
        data={"code":"ABCDE-FGHJK","deviceSecret":SECRET,"expiresIn":300,"pollAfter":4};status=201
    elif endpoint=="poll":
        data={"status":"approved","accessToken":TOKEN};status=200
    elif endpoint=="me":
        data={"user":{"email":"viewer@example.test"}};status=200
    elif endpoint=="logout":
        data={"ok":True};status=200
    else:
        data={"error":"unexpected test endpoint"};status=404
    route.fulfill(status=status,headers=headers,content_type="application/json",body=json.dumps(data))

def visible_focus(page,selector):
    return page.evaluate("(s)=>{const e=document.activeElement;return !!(e&&e.closest(s)&&e.getBoundingClientRect().width&&e.getBoundingClientRect().height)}",selector)

def verify_bounds(page):
    # Verify all always-visible header actions fit the TV safe area; scrolling catalog tiles excluded.
    result=page.evaluate("""()=>Array.from(document.querySelectorAll('.top button')).filter(b=>b.offsetWidth).map(b=>({text:b.textContent,rect:b.getBoundingClientRect().toJSON()})).filter(({rect:r})=>r.left < 0 || r.right > innerWidth+1 || r.top<0 || r.bottom>innerHeight+1)""")
    assert not result,result
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")

def run():
    http=ThreadingHTTPServer(("127.0.0.1",0),partial(SimpleHTTPRequestHandler,directory=str(ROOT)))
    Thread(target=http.serve_forever,daemon=True).start()
    total=0
    try:
      with sync_playwright() as p:
        browser=p.chromium.launch(headless=True)
        for platform in PLATFORMS:
          for width,height in ((960,540),(1280,720),(1920,1080)):
            context=browser.new_context(viewport={"width":width,"height":height})
            context.route("https://zorvi.live/api/tv/**",mock)
            context.route("https://zorvi.live/api/browse/**",mock)
            context.route("https://zorvi.live/assets/downloads/zorvi-native-video-test.mp4",lambda route:route.fulfill(status=200,content_type="video/mp4",path=str(ROOT/"assets/downloads/zorvi-native-video-test.mp4")))
            context.route("https://image.tmdb.org/**",lambda route:route.abort())
            page=context.new_page()
            errors=[]
            page.on("pageerror",lambda error:errors.append(str(error)))
            page.goto(f"http://127.0.0.1:{http.server_port}/sources/{platform}/index.html")
            page.locator("#account-dialog.open").wait_for()
            assert page.locator("#account-pair").evaluate("(e)=>document.activeElement===e")
            page.keyboard.press("Enter")
            page.wait_for_function("document.querySelector('#pair-code').textContent==='ABCDE-FGHJK'")
            page.wait_for_function("document.querySelector('#account-open').textContent==='Account'",timeout=15000)
            page.locator("#account-dialog.open").wait_for(state="hidden")
            # Verify reopening account permits sign-out rather than auto-closing.
            page.locator("#account-open").focus();page.keyboard.press("Enter")
            page.locator("#account-signout").wait_for()
            page.locator("#account-signout").focus();page.keyboard.press("Enter")
            page.wait_for_function("document.querySelector('#account-open').textContent==='Sign in'")
            page.locator("#account-close").focus();page.keyboard.press("Enter")
            page.locator("#account-dialog.open").wait_for(state="hidden")
            page.wait_for_function("document.querySelectorAll('#items button').length>0")
            for look in LOOKS:
                page.locator("#appearance-open").focus();page.keyboard.press("Enter")
                page.locator("#appearance-dialog.open").wait_for()
                page.locator('[data-look="'+look+'"]').focus();page.keyboard.press("Enter")
                page.wait_for_function("(look)=>document.documentElement.getAttribute('data-tv-experience')===look",arg=look)
                assert visible_focus(page,"#appearance-open")
                verify_bounds(page)
                # Walk the entire header using actual D-pad events, not mouse clicks.
                page.locator('[data-tab="trending"]').focus()
                for tab in ("movies","series","mylist","genres","subscriptions","search"):
                    page.keyboard.press("ArrowRight")
                    assert visible_focus(page,'[data-tab="'+tab+'"]'), (platform,look,tab)
                page.keyboard.press("ArrowRight");assert visible_focus(page,"#appearance-open")
                page.keyboard.press("ArrowRight");assert visible_focus(page,"#account-open")
                for tab in ("trending","movies","series"):
                    page.locator('[data-tab="'+tab+'"]').focus();page.keyboard.press("Enter")
                    page.wait_for_function("(tab)=>window.ZorviNativeTest.getState().tab===tab",arg=tab)
                    assert visible_focus(page,"#app")
                    page.keyboard.press("ArrowRight");assert visible_focus(page,"#app")
                    page.keyboard.press("ArrowDown");assert visible_focus(page,"#app")
                    page.keyboard.press("ArrowLeft");assert visible_focus(page,"#app")
                    page.keyboard.press("ArrowUp");assert visible_focus(page,"#app")
                # Add and remove a saved title; confirm the list is real, local data.
                page.locator('[data-tab="movies"]').focus();page.keyboard.press("Enter")
                page.locator("#save-title").focus();page.keyboard.press("Enter")
                assert page.locator("#save-title").get_attribute("aria-pressed")=="true"
                page.locator('[data-tab="mylist"]').focus();page.keyboard.press("Enter")
                page.locator("#items .tile").first.wait_for()
                assert page.locator("#items .tile").count()==1
                page.locator("#save-title").focus();page.keyboard.press("Enter")
                assert page.locator("#items .tile").count()==0
                page.keyboard.press("Escape")
                assert page.evaluate("window.ZorviNativeTest.getState().tab")=="trending"
                for tab,category in (("genres","Action"),("subscriptions","Netflix")):
                    page.locator('[data-tab="'+tab+'"]').focus();page.keyboard.press("Enter")
                    assert visible_focus(page,"#discovery-options")
                    page.get_by_role("button",name=category,exact=True).focus()
                    page.keyboard.press("Enter")
                    page.locator("#items .tile").first.wait_for()
                    assert page.locator("#section-title").text_content()==category
                    assert visible_focus(page,"#discovery-back")
                    page.keyboard.press("ArrowDown")
                    assert visible_focus(page,"#items") or visible_focus(page,"#app")
                    page.keyboard.press("Escape")
                    assert visible_focus(page,"#discovery-options")
                    page.keyboard.press("Escape")
                    assert visible_focus(page,'[data-tab="trending"]')
                # A series that only has episode streams must still be playable.
                page.locator('[data-tab="series"]').focus();page.keyboard.press("Enter")
                assert page.locator("#open-detail").text_content()=="Choose episodes"
                page.locator("#open-detail").focus();page.keyboard.press("Enter")
                page.get_by_role("button",name="S1 · E1 First episode").wait_for()
                page.get_by_role("button",name="S1 · E1 First episode").focus();page.keyboard.press("Enter")
                page.wait_for_function("!window.ZorviNativeTest.getState().menu")
                page.locator("#episodes").focus();page.keyboard.press("Enter")
                assert page.get_by_role("button",name="S1 · E2 Second episode").is_visible()
                page.keyboard.press("Escape");page.keyboard.press("Escape")
                assert not page.evaluate("window.ZorviNativeTest.getState().playerOpen")
                page.locator('[data-tab="search"]').focus();page.keyboard.press("Enter")
                page.locator("#search-text").fill("Test title")
                page.locator("#search-form button").focus();page.keyboard.press("Enter")
                page.wait_for_function("document.querySelectorAll('#items button').length>0")
                page.locator("#test-video").focus();page.keyboard.press("Enter")
                page.wait_for_function("window.ZorviNativeTest.getState().playerOpen")
                page.locator("#sources").focus();page.keyboard.press("Enter")
                assert page.evaluate("window.ZorviNativeTest.getState().menu")
                page.keyboard.press("Escape")
                assert not page.evaluate("window.ZorviNativeTest.getState().menu")
                page.keyboard.press("Escape")
                assert not page.evaluate("window.ZorviNativeTest.getState().playerOpen")
                assert visible_focus(page,"#app")
                total+=1
            page.reload()
            page.wait_for_function("document.documentElement.getAttribute('data-tv-experience')==='prime'")
            assert page.locator("#account-dialog.open").count()==0
            assert not errors,errors
            print(f"PASS {platform} {width}x{height}: seven browse pages, sign-in, guest, sign-out, remote header, discovery, saved list, series episodes and player")
            context.close()
        browser.close()
    finally:
      http.shutdown()
    print(f"PASS {total} platform/resolution/appearance cases (Chromium, mocked API; not hardware).")
if __name__=="__main__":
    run()
