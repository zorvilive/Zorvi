' Native Roku SceneGraph catalog with posters, detail action panel and 5-second video chrome.
sub init()
    m.grid = m.top.findNode("titles")
    m.navButtons = []
    for each id in ["navHome","navMovies","navSeries","navSearch","navAppearance","navAccount"]
        m.navButtons.Push(m.top.findNode(id))
    end for
    m.navButtons[0].observeField("buttonSelected","goHome")
    m.navButtons[1].observeField("buttonSelected","goMovies")
    m.navButtons[2].observeField("buttonSelected","goSeries")
    m.navButtons[3].observeField("buttonSelected","openSearch")
    m.navButtons[4].observeField("buttonSelected","openAppearance")
    m.navButtons[5].observeField("buttonSelected","openAccountMenu")
    m.searchQuery = ""
    m.searchDialog = invalid
    m.actions = m.top.findNode("actions")
    m.episodeList = m.top.findNode("episodeList")
    m.episodeList.observeField("itemSelected", "chooseEpisode")
    m.playableEpisodes = []
    m.account = m.navButtons[5]
    m.accountCode = m.top.findNode("accountCode")
    m.loginPanel = m.top.findNode("loginPanel")
    m.loginButtons = m.top.findNode("loginButtons")
    m.loginMessage = m.top.findNode("loginMessage")
    m.appearancePanel = m.top.findNode("appearancePanel")
    m.appearanceButtons = m.top.findNode("appearanceButtons")
    m.loginButtons.observeField("buttonSelected", "loginAction")
    m.appearanceButtons.observeField("buttonSelected", "appearanceAction")
    m.profilesPanel = m.top.findNode("profilesPanel")
    m.profileList = m.top.findNode("profileList")
    m.profileList.observeField("itemSelected","chooseProfile")
    m.profileList.observeField("itemFocused","profileFocus")
    m.profileRows = []
    m.selectedProfile = invalid
    m.wantProfiles = false
    m.themes = []
    m.browseHeadings = ["Trending now","Movies","Series"]
    m.configRevision = 0
    m.updatePending = invalid
    m.updateTask = invalid
    m.updateTimer = m.top.findNode("updateTimer")
    m.updateTimer.observeField("fire","checkUpdate")
    m.look = 0
    m.email = ""
    m.starting = true
    m.pairTask = CreateObject("roSGNode", "TVPairTask")
    m.pairTask.observeField("code", "pairStatus")
    m.pairTask.observeField("status", "pairStatus")
    m.pairTask.observeField("email", "pairStatus")
    m.pairTask.observeField("restored", "pairRestored")
    m.pairTask.observeField("savedLook", "restoreLook")
    m.pairTask.observeField("profileData","profileResult")
    m.details = m.top.findNode("detail")
    m.detailTitle = m.top.findNode("detailTitle")
    m.availability = m.top.findNode("availability")
    m.video = m.top.findNode("video")
    m.video.observeField("state","videoStateChanged")
    m.video.observeField("position","videoPositionChanged")
    m.serverPanel = m.top.findNode("serverPanel")
    m.serverList = m.top.findNode("serverList")
    m.serverList.observeField("itemSelected","chooseServer")
    m.playerButtons = []
    for each id in ["playerPlay","playerRewind","playerForward","playerSources","playerRetry","playerClose"]
        m.playerButtons.Push(m.top.findNode(id))
    end for
    m.playerButtons[0].observeField("buttonSelected","togglePlayback")
    m.playerButtons[1].observeField("buttonSelected","rewindVideo")
    m.playerButtons[2].observeField("buttonSelected","forwardVideo")
    m.playerButtons[3].observeField("buttonSelected","openServers")
    m.playerButtons[4].observeField("buttonSelected","retryVideo")
    m.playerButtons[5].observeField("buttonSelected","closePlayer")
    m.playerIndex = 0
    m.resumeAt = 0
    m.switchingSource = false
    m.triedSources = {}
    m.playbackFailed = false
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

    m.task = CreateObject("roSGNode", "CatalogTask")
    m.task.observeField("catalog", "gotCatalog")
    m.grid.observeField("itemFocused", "focused")
    m.grid.observeField("itemSelected", "chooseTitle")
    m.actions.observeField("buttonSelected", "chooseAction")
    m.task.control = "RUN"
    buildSection()
    openLogin()
    m.pairTask.operation = "restore"
    m.pairTask.control = "RUN"
    m.updateTimer.control = "start"
    checkUpdate()
end sub

sub runPairTask(operation as String)
    if m.pairTask.state = "run" then m.pairTask.control = "STOP"
    m.pairTask.operation = operation
    m.pairTask.control = "RUN"
end sub
sub openAppearance()
    m.appearancePanel.visible = true
    m.appearanceButtons.focusButton = m.look
    m.appearanceButtons.setFocus(true)
end sub
sub openAccountMenu()
    if m.email = "" then
        openLogin()
    else
        openProfiles()
    end if
end sub
sub goHome()
    goPage(0)
end sub
sub goMovies()
    goPage(1)
end sub
sub goSeries()
    goPage(2)
end sub
sub goPage(pageIndex as Integer)
    m.section = pageIndex
    if pageIndex < 3 then m.top.findNode("browseHeading").text = m.browseHeadings[pageIndex]
    buildSection()
    applyConfig()
    focusBrowse()
end sub
sub focusBrowse()
    if m.items.Count()>0 then
        m.grid.setFocus(true)
    else
        idx = m.section
        if idx>3 then idx=0
        m.navButtons[idx].setFocus(true)
    end if
end sub
sub openSearch()
    dialog = CreateObject("roSGNode","KeyboardDialog")
    dialog.title = "Search movies and series"
    dialog.buttons = ["Search","Cancel"]
    dialog.text = m.searchQuery
    dialog.observeField("buttonSelected","searchSelected")
    m.searchDialog = dialog
    m.top.dialog = dialog
end sub
sub searchSelected()
    dialog = m.searchDialog
    if dialog = invalid then return
    chosen = dialog.buttonSelected
    if chosen = 0 then m.searchQuery = Left(dialog.text,100)
    dialog.close = true
    m.searchDialog = invalid
    if chosen = 0 then
        m.section = 3
        m.top.findNode("browseHeading").text = "Search results"
        buildSection()
        focusBrowse()
    else
        m.navButtons[3].setFocus(true)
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
    applyConfig()
end sub
sub loginAction()
    m.starting = false
    i = m.loginButtons.buttonSelected
    if m.email <> "" then
        if i = 0 then
            m.email = ""
            m.selectedProfile = invalid
            m.profileRows = []
            m.account.text = "Sign in"
            m.pairTask.email = ""
            runPairTask("logout")
            openLogin()
        else
            closeLogin()
        end if
    else if i = 0 then
        m.wantProfiles = true
        m.loginMessage.text = "Creating TV code..."
        runPairTask("pair")
    else
        m.wantProfiles = false
        closeLogin()
        m.appearancePanel.visible = true
        m.appearanceButtons.focusButton = m.look
        m.appearanceButtons.setFocus(true)
    end if
end sub
sub pairRestored()
    if not m.starting then return
    m.starting = false
    if m.pairTask.email <> "" then
        m.email = m.pairTask.email
        m.account.text = "Profiles"
        m.loginPanel.visible = false
        showProfiles()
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
        m.account.text = "Profiles"
        if m.loginPanel.visible and not m.starting then
            m.loginPanel.visible = false
            m.profilesPanel.visible = true
            m.top.findNode("profilesMessage").text = "Loading your viewing profiles..."
            root = CreateObject("roSGNode","ContentNode")
            backRow = root.createChild("ContentNode")
            backRow.title = "Back"
            m.profileList.content = root
            m.profileList.setFocus(true)
        end if
    end if
end sub
sub openProfiles()
    if m.email = "" then return
    m.wantProfiles = true
    m.profilesPanel.visible = true
    m.top.findNode("profilesMessage").text = "Loading your viewing profiles..."
    root = CreateObject("roSGNode","ContentNode")
    item = root.createChild("ContentNode")
    item.title = "Back"
    m.profileList.content = root
    m.profileRows = []
    m.profileList.setFocus(true)
    runPairTask("profiles")
end sub
sub profileResult()
    data = m.pairTask.profileData
    if data = invalid then return
    m.profileRows = []
    if type(data.profiles) = "roArray" then
        for each row in data.profiles
            if type(row) = "roAssociativeArray" then
                if shortText(row.id,16) and shortText(row.name,24) then m.profileRows.Push(row)
            end if
            if m.profileRows.Count() >= 5 then exit for
        end for
    end if
    if m.wantProfiles and m.email <> "" then showProfiles()
end sub
sub showProfiles()
    m.wantProfiles = false
    m.loginPanel.visible = false
    m.profilesPanel.visible = true
    root = CreateObject("roSGNode","ContentNode")
    for each row in m.profileRows
        item = root.createChild("ContentNode")
        item.title = row.name
    end for
    item = root.createChild("ContentNode")
    item.title = "Account settings"
    backRow = root.createChild("ContentNode")
    backRow.title = "Back"
    m.profileList.content = root
    m.profileList.jumpToItem = 0
    if m.profileRows.Count() = 0 then
        m.top.findNode("profilesMessage").text = "Could not load your profiles. Please try again."
    else
        m.top.findNode("profilesMessage").text = "Choose your viewing profile"
    end if
    m.profileList.setFocus(true)
    profileFocus()
end sub
sub profileFocus()
    i = m.profileList.itemFocused
    photo = m.top.findNode("profilePhoto")
    photo.visible = false
    if i >= 0 and i < m.profileRows.Count() then
        url = m.profileRows[i].avatarUrl
        if url <> invalid and Left(url,8) = "https://" then
            photo.uri = url
            photo.visible = true
        end if
    end if
end sub
sub chooseProfile()
    i = m.profileList.itemSelected
    if i >= 0 and i < m.profileRows.Count() then
        m.selectedProfile = m.profileRows[i]
        m.top.findNode("status").text = "Watching as " + m.selectedProfile.name
        m.profilesPanel.visible = false
        m.appearancePanel.visible = true
        m.appearanceButtons.focusButton = m.look
        m.appearanceButtons.setFocus(true)
    else if i = m.profileRows.Count() then
        closeProfiles()
        openLogin()
    else
        closeProfiles()
    end if
end sub
sub closeProfiles()
    m.wantProfiles = false
    m.profilesPanel.visible = false
    m.account.setFocus(true)
    applyConfig()
end sub
sub checkUpdate()
    if m.updateTask <> invalid then
        if m.updateTask.state = "run" then return
    end if
    m.updateTask = CreateObject("roSGNode","RokuConfigTask")
    m.updateTask.observeField("config","configReady")
    m.updateTask.control = "RUN"
end sub
sub configReady()
    data = m.updateTask.config
    if data = invalid then return
    if data.schema <> 1 or data.revision = invalid then return
    if type(data.themes) <> "roArray" then return
    if data.themes.Count() <> 3 then return
    if data.revision < m.configRevision then return
    if not validConfig(data) then return
    m.updatePending = data
    if not m.active and not m.loginPanel.visible and not m.appearancePanel.visible and not m.profilesPanel.visible then applyConfig()
end sub
function safeColor(value as Dynamic) as Boolean
    if type(value) <> "roString" and type(value) <> "String" then return false
    if Len(value) <> 10 or Left(value,2) <> "0x" then return false
    for i = 3 to 10
        if Instr(1,"0123456789ABCDEF",UCase(Mid(value,i,1))) = 0 then return false
    end for
    return true
end function
function boundedInteger(value as Dynamic, low as Integer, high as Integer) as Boolean
    if type(value) <> "Integer" and type(value) <> "roInt" and type(value) <> "LongInteger" and type(value) <> "roLongInteger" then return false
    return value >= low and value <= high
end function
function shortText(value as Dynamic, maxLength as Integer) as Boolean
    if type(value) <> "roString" and type(value) <> "String" then return false
    return Len(value) > 0 and Len(value) <= maxLength
end function
function validConfig(data as Object) as Boolean
    if not boundedInteger(data.revision,1,2147483647) then return false
    if not boundedInteger(data.latestBuild,4,999999) then return false
    if type(data.browse) <> "roAssociativeArray" or type(data.player) <> "roAssociativeArray" then return false
    if type(data.browse.labels) <> "roArray" or type(data.browse.headings) <> "roArray" then return false
    if data.browse.labels.Count() <> 3 or data.browse.headings.Count() <> 3 then return false
    for each label in data.browse.labels
        if not shortText(label,18) then return false
    end for
    for each heading in data.browse.headings
        if not shortText(heading,48) then return false
    end for
    if not boundedInteger(data.player.controlsSeconds,3,15) then return false
    for each theme in data.themes
        if type(theme) <> "roAssociativeArray" then return false
        if not shortText(theme.name,24) then return false
        if not safeColor(theme.background) or not safeColor(theme.panel) or not safeColor(theme.detail) or not safeColor(theme.accent) then return false
        if not boundedInteger(theme.columns,3,5) then return false
        if not boundedInteger(theme.posterWidth,110,225) or not boundedInteger(theme.posterHeight,110,220) then return false
        if theme.columns * theme.posterWidth + (theme.columns-1)*15 > 720 then return false
    end for
    return true
end function
sub applyConfig()
    if m.updatePending = invalid then return
    if m.active or m.loginPanel.visible or m.appearancePanel.visible or m.profilesPanel.visible or m.episodeList.visible then return
    data = m.updatePending
    m.updatePending = invalid
    if not validConfig(data) or data.revision < m.configRevision then return
    if data.revision > m.configRevision then
        oldItem = m.grid.itemFocused
        oldTab = m.section
        m.themes = data.themes
        m.configRevision = data.revision
        m.browseHeadings = data.browse.headings
        for i = 0 to 2
            m.navButtons[i].text = data.browse.labels[i]
        end for
        m.appearanceButtons.buttons = [m.themes[0].name,m.themes[1].name,m.themes[2].name,"Back"]
        m.hideTimer.duration = data.player.controlsSeconds
        applyPalette()
        if m.section < 3 then m.top.findNode("browseHeading").text = m.browseHeadings[m.section]
        if oldItem >= 0 and oldItem < m.items.Count() then m.grid.jumpToItem = oldItem
    end if
    if data.latestBuild > 4 then
        m.top.findNode("status").text = "New Roku package available. Check zorvi.live/get-app on your phone."
    else
        m.top.findNode("status").text = "← → Choose title  ·  ↑ ↓ Browse  ·  OK Select  ·  Back Return"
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
        saveTask = CreateObject("roSGNode","TVPairTask")
        saveTask.savedLook = i
        saveTask.operation = "saveLook"
        m.lookSaveTask = saveTask
        saveTask.control = "RUN"
    end if
    m.appearancePanel.visible = false
    m.account.setFocus(true)
    applyConfig()
end sub
sub applyPalette()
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
    if m.themes.Count() = 3 then
        theme = m.themes[m.look]
        bg = theme.background
        panel = theme.panel
        detail = theme.detail
        accent = theme.accent
        m.grid.numColumns = theme.columns
        m.grid.basePosterSize = [theme.posterWidth,theme.posterHeight]
        label = UCase(theme.name)
    end if
    m.top.findNode("background").color = bg
    m.top.findNode("framePanel").color = panel
    m.top.findNode("detailPanel").color = detail
    m.top.findNode("brandLabel").color = accent
    m.top.findNode("lookLabel").text = label
    m.top.findNode("lookLabel").color = accent
    availableWidth = 1720
    posterSize = m.grid.basePosterSize
    m.grid.numColumns = Int((availableWidth+15)/(posterSize[0]+15))
    if m.look = 1 then m.top.findNode("framePanel").color = "0x141414FF"
    if m.look = 2 then m.top.findNode("brandLabel").color = "0xFFFFFFFF"
end sub
sub applyLook()
    applyPalette()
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

sub buildSection()
    items = []
    if m.catalog <> invalid then
        sectionName = "trending"
        if m.section = 1 then sectionName = "movies"
        if m.section = 2 then sectionName = "series"
        more = m.catalog[sectionName]
        if m.section = 3 then
            more = []
            seen = {}
            for each category in ["trending","movies","series"]
                group = m.catalog[category]
                if type(group) = "roArray" then
                    for each entry in group
                        if type(entry) = "roAssociativeArray" then
                            if m.searchQuery <> "" and Instr(1,LCase(labelOf(entry)),LCase(m.searchQuery))>0 then
                                key = labelOf(entry)
                                if not seen.DoesExist(key) then more.Push(entry):seen[key]=true
                            end if
                        end if
                    end for
                end if
            end for
        end if
        if type(more) = "roArray" then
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
    m.actions.visible = items.Count() > 0
    if items.Count() > 0 then
        m.grid.jumpToItem = 0
        showDetails(0)
    else
        m.detailTitle.text = "Nothing to show yet"
        m.details.text = "Try another title or check your connection."
        m.availability.text = ""
        m.top.findNode("heroArt").visible = false
    end if
end sub

sub focused()
    showDetails(m.grid.itemFocused)
end sub

sub showDetails(index as Integer)
    if index < 0 or index >= m.items.Count() then return
    item = m.items[index]
    m.detailTitle.text = labelOf(item)
    art = m.top.findNode("heroArt")
    art.visible = false
    path = item.backdrop_path
    if shortText(path,200) then
        if Left(path,1)="/" and Instr(1,path,"..")=0 then
            art.uri = "https://image.tmdb.org/t/p/w1280"+path
            art.visible = true
        end if
    end if
    overview = item.overview
    if overview = invalid or overview = "" then overview = "No description available."
    m.details.text = overview
    if item.media_type = "tv" then
        m.top.findNode("type").text = "TV SERIES"
    else
        m.top.findNode("type").text = "MOVIE / SERIES"
    end if
    streams = streamsFor(item)
    m.actions.buttons = ["Play"]
    if item.media_type = "tv" then m.actions.buttons = ["Episodes"]
    if streams.Count() = 0 then
        m.availability.text = "Not currently available on Roku."
    else
        m.availability.text = ""
    end if
end sub

sub chooseTitle()
    m.actions.setFocus(true)
end sub

sub chooseAction()
    index = m.grid.itemFocused
    if index < 0 or index >= m.items.Count() then return
    item = m.items[index]
    if item.media_type = "tv" and item.episodes <> invalid then
        showEpisodes()
    else
        startItem(item)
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
        m.availability.text="Episodes are not currently available on Roku."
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
        m.availability.text = "This title is not currently available on Roku. Please try another title."
        m.grid.setFocus(true)
        return
    end if
    m.currentTitle = labelOf(item)
    m.sourceIndex = 0
    m.resumeAt = 0
    m.triedSources = {}
    m.playerIndex = 0
    startSource()
end sub

sub startSource()
    if m.sourceIndex < 0 or m.sourceIndex >= m.streams.Count() then return
    src = m.streams[m.sourceIndex]
    m.switchingSource = true
    m.video.control = "stop"
    c = CreateObject("roSGNode", "ContentNode")
    c.url = src.url
    c.title = m.currentTitle
    if Instr(1,LCase(src.url),".m3u8") > 0 then
        c.streamFormat = "hls"
    else
        c.streamFormat = "mp4"
    end if
    if m.resumeAt > 0 then c.playStart = m.resumeAt
    m.video.content = c
    m.video.visible = true
    m.active = true
    m.playbackFailed = false
    m.isPlaying = false
    m.triedSources[m.sourceIndex.ToStr()] = true
    m.top.findNode("playerTitle").text = m.currentTitle + " · " + src.name
    m.top.findNode("playerStatus").text = "Loading video..."
    m.serverPanel.visible = false
    m.switchingSource = false
    m.video.control = "play"
    showChrome()
    m.playerButtons[m.playerIndex].setFocus(true)
end sub
sub videoStateChanged()
    if not m.active or m.switchingSource then return
    state = m.video.state
    if state = "playing" then
        m.isPlaying = true
        m.playbackFailed = false
        m.playerButtons[0].text = "Pause"
        videoPositionChanged()
    else if state = "paused" then
        m.isPlaying = false
        m.playerButtons[0].text = "Play"
        showChrome()
    else if state = "buffering" then
        m.top.findNode("playerStatus").text = "Buffering..."
    else if state = "finished" then
        closePlayer()
    else if state = "error" then
        m.isPlaying = false
        m.playbackFailed = true
        m.playerButtons[0].text = "Play"
        if m.video.position <> invalid and m.video.position > 0 then m.resumeAt = m.video.position
        ' Try each supplied authorized source once. Never infer stream URLs.
        for i = 0 to m.streams.Count()-1
            if not m.triedSources.DoesExist(i.ToStr()) then
                m.sourceIndex = i
                startSource()
                return
            end if
        end for
        m.top.findNode("playerStatus").text = "Playback unavailable. Choose a server or Retry."
        m.playerIndex = 4
        showChrome()
        m.playerButtons[4].setFocus(true)
    end if
end sub
sub videoPositionChanged()
    if not m.active or m.playbackFailed then return
    playPosition = m.video.position
    duration = m.video.duration
    if playPosition = invalid then return
    if duration = invalid or duration <= 0 then return
    m.top.findNode("playerStatus").text = formatTime(playPosition) + " / " + formatTime(duration)
end sub
function formatTime(seconds as Dynamic) as String
    total = Int(seconds)
    if total < 0 then total = 0
    mins = Int(total/60)
    secs = total mod 60
    suffix = secs.ToStr()
    if secs < 10 then suffix = "0" + suffix
    return mins.ToStr() + ":" + suffix
end function
sub togglePlayback()
    if not m.active then return
    if m.playbackFailed then
        retryVideo()
    else if m.video.state = "paused" then
        m.video.control = "resume"
    else if m.video.state = "playing" then
        m.video.control = "pause"
    end if
    showChrome()
end sub
sub seekBy(delta as Integer)
    if not m.active or m.playbackFailed then return
    if m.video.position = invalid or m.video.duration <= 0 then return
    position = m.video.position + delta
    if position < 0 then position = 0
    if position > m.video.duration-1 then position = m.video.duration-1
    if position < 0 then position = 0
    m.video.seek = position
    showChrome()
end sub
sub rewindVideo()
    seekBy(-10)
end sub
sub forwardVideo()
    seekBy(10)
end sub
sub retryVideo()
    if not m.active then return
    if m.video.position <> invalid and m.video.position > 0 then m.resumeAt = m.video.position
    m.triedSources = {}
    startSource()
end sub
sub openServers()
    if not m.active then return
    m.hideTimer.control = "stop"
    root = CreateObject("roSGNode","ContentNode")
    for each source in m.streams
        row = root.createChild("ContentNode")
        row.title = source.name
    end for
    row = root.createChild("ContentNode")
    row.title = "Back to player"
    m.serverList.content = root
    m.serverPanel.visible = true
    m.serverList.jumpToItem = m.sourceIndex
    m.serverList.setFocus(true)
end sub
sub closeServers()
    m.serverPanel.visible = false
    m.playerIndex = 3
    showChrome()
    m.playerButtons[3].setFocus(true)
end sub
sub chooseServer()
    i = m.serverList.itemSelected
    if i < 0 or i >= m.streams.Count() then
        closeServers()
        return
    end if
    if i = m.sourceIndex and not m.playbackFailed then
        closeServers()
        return
    end if
    if m.video.position <> invalid and m.video.position > 0 then m.resumeAt = m.video.position
    m.sourceIndex = i
    m.triedSources = {}
    startSource()
end sub
sub showChrome()
    m.hideTimer.control = "stop"
    m.chrome.visible = true
    if not m.serverPanel.visible and not m.playbackFailed and m.video.state <> "paused" then m.hideTimer.control = "start"
end sub
sub hideChrome()
    if m.active and not m.serverPanel.visible and not m.playbackFailed and m.video.state <> "paused" then
        m.chrome.visible = false
        m.video.setFocus(true)
    end if
end sub
sub closePlayer()
    m.active = false
    m.video.control = "stop"
    m.video.visible = false
    m.hideTimer.control = "stop"
    m.chrome.visible = false
    m.serverPanel.visible = false
    m.grid.setFocus(true)
    applyConfig()
end sub
function onKeyEvent(key as String, press as Boolean) as Boolean
    if not press then return false
    if m.profilesPanel.visible then
        if key = "back" then closeProfiles():return true
        return false
    end if
    if m.loginPanel.visible then
        if key = "back" then closeLogin():return true
        return false
    end if
    if m.appearancePanel.visible then
        if key = "back" then m.appearancePanel.visible=false:m.account.setFocus(true):applyConfig():return true
        return false
    end if
    if m.active then
        if m.serverPanel.visible then
            if key = "back" then closeServers():return true
            return false
        end if
        if key = "back" then closePlayer():return true
        if key = "play" then togglePlayback():return true
        if key = "rewind" then rewindVideo():return true
        if key = "fastforward" then forwardVideo():return true
        if key = "options" then openServers():return true
        if not m.chrome.visible then
            showChrome()
            m.playerButtons[m.playerIndex].setFocus(true)
            return true
        end if
        showChrome()
        if key = "left" or key = "right" then
            delta = 1
            if key = "left" then delta = -1
            m.playerIndex = (m.playerIndex + delta + m.playerButtons.Count()) mod m.playerButtons.Count()
            m.playerButtons[m.playerIndex].setFocus(true)
            return true
        end if
        return false
    end if
    if key = "back" then
        if m.episodeList.visible then m.episodeList.visible=false:m.actions.visible=true:m.actions.setFocus(true):return true
        if m.actions.isInFocusChain() then focusBrowse():return true
        if m.grid.isInFocusChain() then m.navButtons[0].setFocus(true):return true
    end if
    for i = 0 to m.navButtons.Count()-1
        if m.navButtons[i].isInFocusChain() then
            if key = "left" and i>0 then m.navButtons[i-1].setFocus(true):return true
            if key = "right" and i<m.navButtons.Count()-1 then m.navButtons[i+1].setFocus(true):return true
            if key = "down" then
                if m.actions.visible then m.actions.setFocus(true) else focusBrowse()
                return true
            end if
        end if
    end for
    if m.actions.isInFocusChain() then
        if key = "up" then m.navButtons[0].setFocus(true):return true
        if key = "down" then focusBrowse():return true
    end if
    if m.grid.isInFocusChain() and key = "up" then
        if m.actions.visible then m.actions.setFocus(true) else m.navButtons[0].setFocus(true)
        return true
    end if
    return false
end function
