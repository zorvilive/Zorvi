' Native Roku SceneGraph catalog with posters, detail action panel and 5-second video chrome.
sub init()
    m.grid = m.top.findNode("titles")
    m.tabs = m.top.findNode("tabs")
    m.actions = m.top.findNode("actions")
    m.episodeList = m.top.findNode("episodeList")
    m.episodeList.observeField("itemSelected", "chooseEpisode")
    m.playableEpisodes = []
    m.account = m.top.findNode("account")
    m.accountCode = m.top.findNode("accountCode")
    m.loginPanel = m.top.findNode("loginPanel")
    m.loginButtons = m.top.findNode("loginButtons")
    m.loginMessage = m.top.findNode("loginMessage")
    m.appearancePanel = m.top.findNode("appearancePanel")
    m.appearanceButtons = m.top.findNode("appearanceButtons")
    m.loginButtons.observeField("buttonSelected", "loginAction")
    m.appearanceButtons.observeField("buttonSelected", "appearanceAction")
    m.look = 0
    m.email = ""
    m.starting = true
    m.pairTask = CreateObject("roSGNode", "TVPairTask")
    m.pairTask.observeField("code", "pairStatus")
    m.pairTask.observeField("status", "pairStatus")
    m.pairTask.observeField("email", "pairStatus")
    m.pairTask.observeField("restored", "pairRestored")
    m.pairTask.observeField("savedLook", "restoreLook")
    m.account.observeField("buttonSelected", "connectAccount")
    m.details = m.top.findNode("detail")
    m.detailTitle = m.top.findNode("detailTitle")
    m.availability = m.top.findNode("availability")
    m.video = m.top.findNode("video")
    m.chrome = m.top.findNode("playerChrome")
    m.hideTimer = m.top.findNode("playerControlsTimer")
    m.hideTimer.observeField("fire", "hideChrome")
    m.active = false
    m.isPlaying = false
    m.sourceIndex = 0
    m.streams = []
    m.items = []
    m.section = 0
    m.catalog = invalid
    m.demo = {title:"▶ Test Zorvi TV remote & player", overview:"Original seven-second MP4 video for testing controls. Not a movie.", nativeStreamUrl:"https://zorvi.live/assets/downloads/zorvi-native-video-test.mp4"}
    m.task = CreateObject("roSGNode", "CatalogTask")
    m.task.observeField("catalog", "gotCatalog")
    m.grid.observeField("itemFocused", "focused")
    m.grid.observeField("itemSelected", "chooseTitle")
    m.tabs.observeField("buttonSelected", "switchTab")
    m.actions.observeField("buttonSelected", "chooseAction")
    m.task.control = "RUN"
    buildSection()
    openLogin()
    m.pairTask.operation = "restore"
    m.pairTask.control = "RUN"
end sub

sub runPairTask(operation as String)
    if m.pairTask.state = "run" then m.pairTask.control = "STOP"
    m.pairTask.operation = operation
    m.pairTask.control = "RUN"
end sub
sub connectAccount()
    if m.account.buttonSelected = 1 then
        m.appearancePanel.visible = true
        m.appearanceButtons.focusButton = m.look
        m.appearanceButtons.setFocus(true)
    else
        openLogin()
    end if
end sub
sub openLogin()
    m.loginPanel.visible = true
    m.accountCode.text = ""
    if m.email = "" then
        m.loginMessage.text = "Sign in using your phone, or continue as guest."
        m.loginButtons.buttons = ["Sign in / create account","Continue as guest","Back"]
    else
        m.loginMessage.text = "Connected as " + m.email
        m.loginButtons.buttons = ["Sign out","Back"]
    end if
    m.loginButtons.focusButton = 0
    m.loginButtons.setFocus(true)
end sub
sub closeLogin()
    m.starting = false
    if m.pairTask.state = "run" then m.pairTask.control = "STOP"
    m.loginPanel.visible = false
    m.accountCode.text = ""
    m.account.setFocus(true)
end sub
sub loginAction()
    m.starting = false
    i = m.loginButtons.buttonSelected
    if m.email <> "" then
        if i = 0 then
            m.email = ""
            m.account.buttons = ["Sign in","Appearance"]
            m.pairTask.email = ""
            runPairTask("logout")
            openLogin()
        else
            closeLogin()
        end if
    else if i = 0 then
        m.loginMessage.text = "Creating TV code..."
        runPairTask("pair")
    else
        closeLogin()
    end if
end sub
sub pairRestored()
    if not m.starting then return
    m.starting = false
    if m.pairTask.email <> "" then
        m.email = m.pairTask.email
        m.account.buttons = ["Account","Appearance"]
        m.loginPanel.visible = false
        m.tabs.setFocus(true)
    end if
end sub
sub pairStatus()
    code = m.pairTask.code
    if code = invalid then code = ""
    message = m.pairTask.status
    if message = invalid then message = ""
    if m.loginPanel.visible then
        m.accountCode.text = code
        m.loginMessage.text = message
    end if
    if m.pairTask.email <> invalid and m.pairTask.email <> "" then
        m.email = m.pairTask.email
        m.account.buttons = ["Account","Appearance"]
        if m.loginPanel.visible and not m.starting then
            m.loginPanel.visible = false
            m.tabs.setFocus(true)
        end if
    end if
end sub
sub restoreLook()
    value = m.pairTask.savedLook
    if value >= 0 and value <= 2 then
        m.look = value
        applyLook()
    end if
end sub
sub appearanceAction()
    i = m.appearanceButtons.buttonSelected
    if i >= 0 and i <= 2 then
        m.look = i
        applyLook()
        m.pairTask.savedLook = i
        runPairTask("saveLook")
    end if
    m.appearancePanel.visible = false
    m.account.setFocus(true)
end sub
sub applyLook()
    bg = "0x100A20FF"
    panel = "0x1A1129FF"
    detail = "0x281938FF"
    accent = "0xDCA9FFFF"
    label = "ORIGINAL ZORVI"
    m.grid.numColumns = 4
    m.grid.basePosterSize = [160,212]
    if m.look = 1 then
        bg = "0x121212FF"
        panel = "0x1B1B1BFF"
        detail = "0x252525FF"
        accent = "0xE50914FF"
        label = "NETFLIX STYLE"
        m.grid.numColumns = 5
        m.grid.basePosterSize = [130,188]
    else if m.look = 2 then
        bg = "0x0B1422FF"
        panel = "0x152437FF"
        detail = "0x20364CFF"
        accent = "0x8FD5FFFF"
        label = "PRIME STYLE"
        m.grid.numColumns = 3
        m.grid.basePosterSize = [225,130]
    end if
    m.top.findNode("background").color = bg
    m.top.findNode("framePanel").color = panel
    m.top.findNode("detailPanel").color = detail
    m.top.findNode("brandLabel").color = accent
    m.top.findNode("lookLabel").text = label
    m.top.findNode("lookLabel").color = accent
    buildSection()
end sub
function labelOf(item as Object) as String
    title = item.title
    if title = invalid or title = "" then title = item.name
    if title = invalid then title = "Untitled"
    return title
end function

sub gotCatalog()
    m.catalog = m.task.catalog
    buildSection()
    m.top.findNode("status").text = "◀ ▲ ▼ ▶ Navigate  ·  OK Select  ·  Back Return"
end sub

sub switchTab()
    m.section = m.tabs.buttonSelected
    buildSection()
    m.grid.setFocus(true)
end sub

sub buildSection()
    items = []
    items.Push(m.demo)
    if m.catalog <> invalid then
        sectionName = "trending"
        if m.section = 1 then sectionName = "movies"
        if m.section = 2 then sectionName = "series"
        more = m.catalog[sectionName]
        if more <> invalid then
            for each item in more
                if item <> invalid then items.Push(item)
                if items.Count() >= 60 then exit for
            end for
        end if
    end if
    m.items = items
    root = CreateObject("roSGNode", "ContentNode")
    for each item in items
        node = root.createChild("ContentNode")
        node.title = labelOf(item)
        node.shortDescriptionLine1 = labelOf(item)
        node.shortDescriptionLine2 = "Zorvi"
        imagePath = item.poster_path
        if m.look = 2 and item.backdrop_path <> invalid then imagePath = item.backdrop_path
        if imagePath <> invalid and Left(imagePath,1) = "/" and Instr(1,imagePath,"..")=0 then
            if m.look = 2 then
                node.hdPosterUrl = "https://image.tmdb.org/t/p/w500" + imagePath
            else
                node.hdPosterUrl = "https://image.tmdb.org/t/p/w342" + imagePath
            end if
            node.sdPosterUrl = node.hdPosterUrl
        else
            node.hdPosterUrl = "pkg:/images/logo_fhd.jpg"
            node.sdPosterUrl = "pkg:/images/logo_hd.jpg"
        end if
    end for
    m.grid.content = root
    m.grid.jumpToItem = 0
    showDetails(0)
end sub

sub focused()
    showDetails(m.grid.itemFocused)
end sub

sub showDetails(index as Integer)
    if index < 0 or index >= m.items.Count() then return
    item = m.items[index]
    m.detailTitle.text = labelOf(item)
    overview = item.overview
    if overview = invalid or overview = "" then overview = "No description available."
    m.details.text = overview
    if item.media_type = "tv" then
        m.top.findNode("type").text = "TV SERIES"
    else
        m.top.findNode("type").text = "MOVIE / SERIES"
    end if
    streams = streamsFor(item)
    if streams.Count() = 0 then
        m.availability.text = "No native playable source for this title yet."
    else
        m.availability.text = "Ready for compatible MP4/HLS playback."
    end if
end sub

sub chooseTitle()
    m.actions.setFocus(true)
end sub

sub chooseAction()
    if m.actions.buttonSelected = 2 then
        showEpisodes()
    else if m.actions.buttonSelected = 1 then
        startItem(m.demo)
    else
        index = m.grid.itemFocused
        if index < 0 or index >= m.items.Count() then return
        startItem(m.items[index])
    end if
end sub

sub showEpisodes()
    index = m.grid.itemFocused
    if index < 0 or index >= m.items.Count() then return
    item = m.items[index]
    m.playableEpisodes = []
    list = CreateObject("roSGNode", "ContentNode")
    episodes = item.episodes
    if episodes <> invalid then
        for each e in episodes
            if e <> invalid and streamsFor(e).Count()>0 then
                m.playableEpisodes.Push(e)
                entry = list.createChild("ContentNode")
                season = e.season_number
                number = e.episode_number
                if season = invalid then season = 1
                if number = invalid then number = m.playableEpisodes.Count()
                entry.title = "S" + season.ToStr() + " E" + number.ToStr() + " · " + labelOf(e)
            end if
        end for
    end if
    if m.playableEpisodes.Count()=0 then
        m.availability.text="No playable native episode streams are configured for this series."
        return
    end if
    m.episodeList.content = list
    m.episodeList.visible = true
    m.actions.visible = false
    m.episodeList.setFocus(true)
end sub
sub chooseEpisode()
    index = m.episodeList.itemSelected
    if index<0 or index>=m.playableEpisodes.Count() then return
    startItem(m.playableEpisodes[index])
    m.episodeList.visible = false
    m.actions.visible = true
end sub
function streamsFor(item as Object) as Object
    list = []
    if item.nativeStreamUrl <> invalid and isDirect(item.nativeStreamUrl) then list.Push({name:"Zorvi", url:item.nativeStreamUrl})
    extras = item.nativeStreams
    if extras <> invalid then
        for each s in extras
            if s.url <> invalid and isDirect(s.url) then list.Push({name:s.name,url:s.url})
        end for
    end if
    return list
end function

function isDirect(url as Dynamic) as Boolean
    if type(url) <> "roString" and type(url) <> "String" then return false
    if Left(url,8) <> "https://" then return false
    lower = LCase(url)
    return Instr(1,lower,".m3u8") > 0 or Instr(1,lower,".mp4") > 0
end function

sub startItem(item as Object)
    m.streams = streamsFor(item)
    if m.streams.Count()=0 then
        m.availability.text = "Playback unavailable. Zorvi needs direct authorized HLS/MP4 streams; iframe embeds cannot play on Roku."
        m.grid.setFocus(true)
        return
    end if
    m.currentTitle = labelOf(item)
    m.sourceIndex = 0
    startSource()
end sub

sub startSource()
    src = m.streams[m.sourceIndex]
    c = CreateObject("roSGNode", "ContentNode")
    c.url = src.url
    c.title = m.currentTitle
    if Instr(1,LCase(src.url),".m3u8") > 0 then
        c.streamFormat = "hls"
    else
        c.streamFormat = "mp4"
    end if
    m.video.content = c
    m.video.visible = true
    m.video.control = "play"
    m.active = true
    m.isPlaying = true
    m.top.findNode("playerTitle").text = m.currentTitle + " · " + src.name
    showChrome()
    m.video.setFocus(true)
end sub

sub showChrome()
    m.hideTimer.control = "stop"
    m.chrome.visible = true
    m.hideTimer.control = "start"
end sub
sub hideChrome()
    if m.active then m.chrome.visible = false
end sub
sub closePlayer()
    m.video.control = "stop"
    m.video.visible = false
    m.active = false
    m.hideTimer.control = "stop"
    m.chrome.visible = false
    m.grid.setFocus(true)
end sub
function onKeyEvent(key as String, press as Boolean) as Boolean
    if not press then return false
    if m.loginPanel.visible then
        if key = "back" then closeLogin():return true
        return false
    end if
    if m.appearancePanel.visible then
        if key = "back" then m.appearancePanel.visible=false:m.account.setFocus(true):return true
        return false
    end if
    if m.active then
        if key = "back" then closePlayer():return true
        wasHidden = not m.chrome.visible
        showChrome()
        if wasHidden then return true
        if key = "options" then
            if m.streams.Count()>1 then
                m.sourceIndex=(m.sourceIndex+1) mod m.streams.Count()
                startSource()
            end if
            return true
        end if
        if key = "play" or key = "OK" then
            if m.isPlaying then
                m.video.control = "pause"
            else
                m.video.control = "resume"
            end if
            m.isPlaying = not m.isPlaying
            return true
        end if
        if key = "left" or key = "right" then
            delta=10
            if key="left" then delta=-10
            position=m.video.position + delta
            if position < 0 then position=0
            m.video.seek=position
            return true
        end if
        return true
    end if
    if key = "back" then
        if m.episodeList.visible then m.episodeList.visible=false:m.actions.visible=true:m.actions.setFocus(true):return true
        if m.account.isInFocusChain() then m.tabs.setFocus(true):return true
        if m.actions.isInFocusChain() then m.grid.setFocus(true):return true
        if m.grid.isInFocusChain() then m.tabs.setFocus(true):return true
    end if
    if key = "right" and (m.tabs.isInFocusChain() or m.account.isInFocusChain()) then m.grid.setFocus(true):return true
    if key = "down" and m.tabs.isInFocusChain() and m.tabs.buttonFocused = 2 then m.account.setFocus(true):return true
    if key = "up" and m.account.isInFocusChain() and m.account.buttonFocused = 0 then m.tabs.setFocus(true):return true
    if key = "left" and m.grid.isInFocusChain() and (m.grid.itemFocused mod m.grid.numColumns) = 0 then m.tabs.setFocus(true):return true
    if key = "right" and m.grid.isInFocusChain() and ((m.grid.itemFocused mod m.grid.numColumns) = m.grid.numColumns-1 or m.grid.itemFocused=m.items.Count()-1) then m.actions.setFocus(true):return true
    if key = "left" and m.actions.isInFocusChain() then m.grid.setFocus(true):return true
    return false
end function
