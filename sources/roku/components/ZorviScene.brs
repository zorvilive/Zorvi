sub init()
    m.list = m.top.findNode("titles")
    m.detail = m.top.findNode("detail")
    m.video = m.top.findNode("video")
    m.items = []
    m.catalogTask = CreateObject("roSGNode", "CatalogTask")
    m.catalogTask.observeField("catalog", "gotCatalog")
    m.list.observeField("itemSelected", "selected")
    m.list.observeField("itemFocused", "focused")
    m.catalogTask.control = "RUN"
    m.list.setFocus(true)
end sub
sub gotCatalog()
    data = m.catalogTask.catalog
    if data = invalid or data.trending = invalid then
        m.detail.text = "Could not fetch movies. Connect to the internet and restart Zorvi."
        return
    end if
    results = data.trending
    root = CreateObject("roSGNode", "ContentNode")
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
    if m.items.Count() > 0 then
        m.detail.text = "Select a title to view information. Playback needs a licensed, directly playable video stream from Zorvi. Embedded website players cannot run in a Roku channel."
    else
        m.detail.text = "No titles found. Try again later."
    end if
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
    ' Direct stream playback is only enabled for explicitly supplied HTTPS HLS streams.
    ' The existing Zorvi catalog is metadata-only and DOES NOT supply nativeStreamUrl.
    stream = item.nativeStreamUrl
    if stream <> invalid and Left(stream, 8) = "https://" and Instr(1, LCase(stream), ".m3u8") > 0 then
        content = CreateObject("roSGNode", "ContentNode")
        content.url = stream
        content.streamFormat = "hls"
        m.video.content = content
        m.video.visible = true
        m.video.control = "play"
        m.video.setFocus(true)
    else
        m.detail.text = "No compatible Roku video stream is available for this title yet." + Chr(10) + Chr(10) + "Zorvi currently has metadata and browser-embedded players. Roku needs a direct HLS/DASH source with appropriate rights." + Chr(10) + Chr(10) + "Web: zorvi.live/tv"
    end if
end sub
function onKeyEvent(key as String, press as Boolean) as Boolean
    if not press then return false
    if key = "back" and m.video.visible then
        m.video.control = "stop"
        m.video.visible = false
        m.list.setFocus(true)
        return true
    end if
    return false
end function
