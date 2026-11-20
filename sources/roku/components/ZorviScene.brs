sub init()
    m.list = m.top.findNode("titles")
    m.detail = m.top.findNode("detail")
    m.video = m.top.findNode("video")
    m.playerChrome = m.top.findNode("playerChrome")
    m.playerControlsTimer = m.top.findNode("playerControlsTimer")
    m.playerControlsTimer.observeField("fire", "hidePlayerChrome")
    m.playingNative = false
    m.items = []
    m.currentStreams = []
    m.sourceIndex = 0
    m.sample = {title:"Zorvi remote and video test",overview:"Original seven-second player test video; not a catalog movie.",nativeStreamUrl:"https://zorvi.live/assets/downloads/zorvi-native-video-test.mp4"}
    m.catalogTask = CreateObject("roSGNode", "CatalogTask")
    m.catalogTask.observeField("catalog", "gotCatalog")
    m.list.observeField("itemSelected", "selected")
    m.list.observeField("itemFocused", "focused")
    m.catalogTask.control = "RUN"
    m.list.setFocus(true)
end sub
sub gotCatalog()
    data = m.catalogTask.catalog
    results = []
    if data <> invalid then
        if data.trending <> invalid then results = data.trending
    end if
    root = CreateObject("roSGNode", "ContentNode")
    node = root.createChild("ContentNode")
    node.title = "▶ Test TV video and remote controls"
    m.items.Push(m.sample)
    for each item in results
        if item.title <> invalid or item.name <> invalid then
            node = root.createChild("ContentNode")
            title = item.title
            if title = invalid then title = item.name
            node.title = title
            m.items.Push(item)
        end if
    end for
    m.list.content = root
    m.detail.text = "Select the top item to test the real Roku video player with a generated video. Other titles require licensed native HLS/MP4 streams."
end sub
sub focused()
    index = m.list.itemFocused
    if index < 0 or index >= m.items.Count() then return
    item = m.items[index]
    title = item.title
    if title = invalid then title = item.name
    summary = item.overview
    if summary = invalid then summary = "No description available."
    m.detail.text = title + Chr(10) + Chr(10) + summary + Chr(10) + Chr(10) + "Press OK for playback availability."
end sub
sub selected()
    index = m.list.itemSelected
    if index < 0 or index >= m.items.Count() then return
    item = m.items[index]
    m.currentStreams = []
    stream = item.nativeStreamUrl
    if stream <> invalid and Left(stream, 8) = "https://" then
        m.currentStreams.Push({name:"Zorvi video",url:stream})
    end if
    more = item.nativeStreams
    if more <> invalid then
        for each source in more
            if source.url <> invalid and Left(source.url, 8) = "https://" then
                m.currentStreams.Push(source)
            end if
        end for
    end if
    if m.currentStreams.Count() > 0 then
        m.sourceIndex = 0
        startNativeSource(0)
    else
        m.detail.text = "This title has no Roku-compatible video source configured." + Chr(10) + Chr(10) + "Zorvi's catalog provides metadata but not playable HLS/MP4 streams. Browser embeds cannot play in a Roku channel."
    end if
end sub
sub startNativeSource(index as Integer)
    source = m.currentStreams[index]
    url = source.url
    ' Explicit HTTPS direct media only; never send an embedded website to Roku Video.
    if Left(url,8) <> "https://" then return
    path = LCase(url)
    if Instr(1,path,".m3u8") = 0 and Instr(1,path,".mp4") = 0 then return
    c = CreateObject("roSGNode", "ContentNode")
    c.url = url
    if Instr(1,path,".m3u8") > 0 then
        c.streamFormat = "hls"
    else
        c.streamFormat = "mp4"
    end if
    m.video.content = c
    m.video.visible = true
    m.video.control = "play"
    m.playingNative = true
    showPlayerChrome()
    m.video.setFocus(true)
end sub
sub showPlayerChrome()
    if not m.video.visible then return
    m.playerControlsTimer.control = "stop"
    m.playerChrome.visible = true
    m.playerControlsTimer.control = "start"
end sub
sub hidePlayerChrome()
    if m.video.visible then m.playerChrome.visible = false
end sub
sub closeNativePlayer()
    m.video.control = "stop"
    m.video.visible = false
    m.playingNative = false
    m.playerControlsTimer.control = "stop"
    m.playerChrome.visible = false
    m.list.setFocus(true)
end sub
function onKeyEvent(key as String, press as Boolean) as Boolean
    if not press then return false
    if not m.video.visible then return false
    if key = "back" then
        closeNativePlayer()
        return true
    end if
    wasHidden = not m.playerChrome.visible
    showPlayerChrome()
    ' The first press just wakes hidden controls rather than seeking accidentally.
    if wasHidden then return true
    if key = "options" and m.currentStreams.Count() > 1 then
        m.sourceIndex = (m.sourceIndex + 1) Mod m.currentStreams.Count()
        startNativeSource(m.sourceIndex)
        return true
    end if
    if key = "play" or key = "OK" then
        if m.playingNative then
            m.video.control = "pause"
        else
            m.video.control = "resume"
        end if
        m.playingNative = not m.playingNative
        if m.playingNative then
            m.top.findNode("playerStatus").text = "OK Play/Pause · ◀/▶ Seek 10s · * Next Source · Back Exit"
        else
            m.top.findNode("playerStatus").text = "▶ Play · ◀/▶ Seek 10s · Back Exit"
        end if
        return true
    end if
    if key = "left" or key = "right" then
        delta = 10
        if key = "left" then delta = -10
        target = m.video.position + delta
        if target < 0 then target = 0
        m.video.seek = target
        return true
    end if
    return false
end function
