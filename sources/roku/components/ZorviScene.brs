' Native Roku SceneGraph catalog with posters, detail action panel and 5-second video chrome.
sub init()
    m.grid = m.top.findNode("titles")
    m.navButtons = []
    for each id in ["navHome","navMovies","navSeries","navList","navGenres","navSubscriptions","navSearch","navAppearance","navAccount"]
        m.navButtons.Push(m.top.findNode(id))
    end for
    m.navButtons[0].observeField("buttonSelected","goHome")
    m.navButtons[1].observeField("buttonSelected","goMovies")
    m.navButtons[2].observeField("buttonSelected","goSeries")
    m.navButtons[3].observeField("buttonSelected","goList")
    m.navButtons[4].observeField("buttonSelected","openGenres")
    m.navButtons[5].observeField("buttonSelected","openSubscriptions")
    m.navButtons[6].observeField("buttonSelected","openSearch")
    m.navButtons[7].observeField("buttonSelected","openAppearance")
    m.navButtons[8].observeField("buttonSelected","openAccountMenu")
    m.discoveryPanel = m.top.findNode("discoveryPanel")
    m.discoveryList = m.top.findNode("discoveryList")
    m.discoveryList.observeField("itemSelected","discoverySelected")
    m.discoveryOptions = []
    m.discoveryMode = ""
    m.results = []
    m.savedTitles = []
    m.resultTask = invalid
    m.resultJob = 0
    m.searchQuery = ""
    m.searchDialog = invalid
    m.actions = m.top.findNode("actions")
    m.episodeList = m.top.findNode("episodeList")
    m.episodeList.observeField("itemSelected", "chooseEpisode")
    m.playableEpisodes = []
    m.account = m.navButtons[8]
    m.accountCode = m.top.findNode("accountCode")
    m.loginPanel = m.top.findNode("loginPanel")
    m.loginIndex = 0
    m.loginCount = 4
    m.loginMode = "welcome"
    m.authDialog = invalid
    m.authStep = ""
    m.authEmail = ""
    m.authOperation = ""
    m.pairOperation = ""
    m.pairBusy = false
    m.welcomeTimer = m.top.findNode("welcomeFocusTimer")
    m.welcomeTimer.observeField("fire","welcomeFocus")
    m.pairRefreshTimer = m.top.findNode("pairRefreshTimer")
    m.pairRefreshTimer.observeField("fire","refreshPairIfOpen")
    m.loginMessage = m.top.findNode("loginMessage")
    m.appearancePanel = m.top.findNode("appearancePanel")
    m.appearanceIndex=0
    m.appearanceNames=["Original Zorvi","Netflix style","Prime style","Back"]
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
    m.pairTask = invalid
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
    runPairTask("restore")
    m.welcomeTimer.control = "start"
    m.updateTimer.control = "start"
    checkUpdate()
end sub

sub cancelPair()
    m.pairRefreshTimer.control = "stop"
    if m.pairTask <> invalid then
        for each fieldName in ["code","status","email","restored","savedLook","profileData","state"]
            m.pairTask.unobserveField(fieldName)
        end for
        m.pairTask.control = "STOP"
        m.pairTask = invalid
    end if
    m.pairBusy = false
    m.pairOperation = ""
end sub
sub runPairTask(operation as String)
    cancelPair()
    task = CreateObject("roSGNode","TVPairTask")
    m.pairTask = task
    m.pairOperation = operation
    m.pairBusy = true
    for each fieldName in ["code","status"]
        task.observeField(fieldName,"pairStatus")
    end for
    task.observeField("restored","pairRestored")
    task.observeField("savedLook","restoreLook")
    task.observeField("profileData","profileResult")
    task.observeField("state","pairState")
    task.operation = operation
    task.control = "RUN"
end sub
sub pairState()
    if m.pairTask = invalid then return
    if m.pairTask.state <> "stop" then return
    m.pairBusy = false
    if m.loginPanel.visible and m.loginMode="welcome" and m.authDialog=invalid then
        if (m.pairOperation="login" or m.pairOperation="register") and m.pairTask.email="" then
            m.accountCode.text="— — — — —"
        end if
        if m.pairOperation="pair" and m.pairTask.email="" then
            m.pairRefreshTimer.control="start"
        end if
    end if
end sub
sub welcomeFocus()
    if m.loginPanel.visible and m.authDialog=invalid then
        paintLoginFocus()
        m.top.setFocus(true)
    end if
end sub
sub refreshPairIfOpen()
    if m.loginPanel.visible and m.loginMode="welcome" and m.authDialog=invalid and not m.pairBusy then
        if m.pairOperation="pair" and m.pairTask<>invalid then
            if m.pairTask.status="Code expired. Getting a new code..." then beginPair()
        end if
    end if
end sub
sub beginPair()
    if m.loginMode<>"welcome" or not m.loginPanel.visible then return
    m.starting=false
    m.wantProfiles=true
    m.accountCode.text="— — — — —"
    m.loginMessage.text="Getting your TV code..."
    runPairTask("pair")
end sub
sub openAppearance()
    m.appearancePanel.visible=true
    m.appearanceIndex=m.look
    paintAppearanceFocus()
    m.top.setFocus(true)
end sub
sub paintAppearanceFocus()
    for i=0 to 3
        m.top.findNode("lookChoice"+i.ToStr()).text=m.appearanceNames[i]
        node=m.top.findNode("lookFocus"+i.ToStr())
        node.color="0x37294BFF"
        if i=m.appearanceIndex then node.color="0x9A63D9FF"
    end for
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
    m.resultJob = m.resultJob+1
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
        if idx=3 then idx=6
        if idx=4 then idx=3
        if idx=5 then idx=4
        if idx=6 then idx=5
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
    m.top.dialog=invalid
    m.searchDialog = invalid
    if chosen = 0 then
        m.section = 3
        m.top.findNode("browseHeading").text = "Search results"
        task = CreateObject("roSGNode","CatalogTask")
        task.mode = "search"
        task.query = m.searchQuery
        startResults(task)
    else
        m.navButtons[6].setFocus(true)
    end if
end sub
sub goList()
    m.resultJob = m.resultJob+1
    m.section = 4
    m.top.findNode("browseHeading").text = "My List"
    buildSection()
    focusBrowse()
end sub
sub openGenres()
    m.discoveryMode = "genres"
    m.discoveryOptions = [["Action",28,10759],["Adventure",12,10759],["Animation",16,16],["Comedy",35,35],["Crime",80,80],["Documentaries",0,99],["Drama",18,18],["Family",10751,10751],["Fantasy",14,10765],["History",36,0],["Horror",27,0],["Mystery",9648,9648],["Romance",10749,0],["Science fiction",878,10765],["Thriller",53,0],["Kids",0,10762],["Reality",0,10764],["Western",0,37],["War & politics",0,10768]]
    showDiscovery()
end sub
sub openSubscriptions()
    m.discoveryMode = "subscriptions"
    m.discoveryOptions = [["Netflix",8],["Prime Video",9],["Disney+",337],["Hulu",15],["Apple TV+",350],["Max",1899],["Paramount+",531],["Peacock",387]]
    showDiscovery()
end sub
sub showDiscovery()
    root = CreateObject("roSGNode","ContentNode")
    for each choice in m.discoveryOptions
        row = root.createChild("ContentNode")
        row.title = choice[0]
    end for
    row = root.createChild("ContentNode")
    row.title = "Back"
    m.discoveryList.content = root
    m.top.findNode("discoveryTitle").text = "Genres"
    if m.discoveryMode="subscriptions" then m.top.findNode("discoveryTitle").text="Subscriptions"
    m.discoveryPanel.visible=true
    m.discoveryList.setFocus(true)
end sub
sub closeDiscovery()
    m.discoveryPanel.visible=false
    if m.discoveryMode="subscriptions" then m.navButtons[5].setFocus(true) else m.navButtons[4].setFocus(true)
    applyConfig()
end sub
sub discoverySelected()
    i = m.discoveryList.itemSelected
    if i<0 or i>=m.discoveryOptions.Count() then
        closeDiscovery()
        return
    end if
    choice = m.discoveryOptions[i]
    closeDiscovery()
    task = CreateObject("roSGNode","CatalogTask")
    task.mode = "discovery"
    if m.discoveryMode="genres" then
        m.section=5
        task.movieGenre=choice[1]
        task.tvGenre=choice[2]
    else
        m.section=6
        task.provider=choice[1]
    end if
    m.top.findNode("browseHeading").text=choice[0]
    startResults(task)
end sub
sub startResults(task as Object)
    if m.resultTask<>invalid then
        m.resultTask.unobserveField("catalog")
        m.resultTask.control="STOP"
    end if
    m.resultTask=task
    m.results=[]
    buildSection()
    m.detailTitle.text="Loading titles..."
    m.details.text="Please wait a moment."
    task.observeField("catalog","resultsReady")
    task.control="RUN"
end sub
sub resultsReady()
    if m.section<>3 and m.section<>5 and m.section<>6 then return
    data=m.resultTask.catalog
    m.results=[]
    if type(data)="roAssociativeArray" then
        if type(data.results)="roArray" then m.results=data.results
    end if
    buildSection()
    if not m.active and not m.loginPanel.visible and not m.profilesPanel.visible and not m.appearancePanel.visible and not m.discoveryPanel.visible then focusBrowse()
end sub
function mediaKey(item as Object) as String
    if item.id=invalid then return ""
    kind="movie"
    if item.media_type="tv" or item.first_air_date<>invalid then kind="tv"
    return kind+":"+item.id.ToStr()
end function
function savedIndex(item as Object) as Integer
    key=mediaKey(item)
    if key="" then return -1
    for i=0 to m.savedTitles.Count()-1
        if mediaKey(m.savedTitles[i])=key then return i
    end for
    return -1
end function
sub saveTitle()
    index=m.grid.itemFocused
    if index<0 or index>=m.items.Count() then return
    item=m.items[index]
    if mediaKey(item)="" then return
    existing=savedIndex(item)
    if existing>=0 then
        m.savedTitles.Delete(existing)
    else if m.savedTitles.Count()<100 then
        m.savedTitles.Push(item)
    end if
    if m.section=4 then
        buildSection()
        focusBrowse()
    else
        showDetails(index)
        m.actions.focusButton=1
        m.actions.setFocus(true)
    end if
end sub
sub openLogin()
    m.loginPanel.visible = true
    m.loginIndex = 0
    m.loginCount = 4
    m.loginMode = "welcome"
    m.accountCode.text = "— — — — —"
    m.loginMessage.text = "Sign in or continue as a guest."
    labels = ["Sign in on TV","Create account on TV","Continue as guest","Refresh code"]
    if m.email <> "" then
        m.loginMode = "account"
        m.loginCount = 2
        labels = ["Sign out","Back","",""]
        m.loginMessage.text = "Signed in as " + m.email
    end if
    for i=0 to 3
        node = m.top.findNode("loginLabel"+i.ToStr())
        node.text = labels[i]
        node.visible = i<m.loginCount
        m.top.findNode("loginFocus"+i.ToStr()).visible = i<m.loginCount
    end for
    paintLoginFocus()
    m.top.setFocus(true)
    if not m.starting and m.loginMode="welcome" then beginPair()
end sub
sub paintLoginFocus()
    for i=0 to 3
        node = m.top.findNode("loginFocus"+i.ToStr())
        node.color="0x37294BFF"
        if i=m.loginIndex then node.color="0x9A63D9FF"
    end for
end sub
sub closeLogin()
    m.starting=false
    m.wantProfiles=false
    cancelPair()
    m.loginPanel.visible=false
    m.accountCode.text=""
    m.authEmail=""
    m.authStep=""
    focusBrowse()
    applyConfig()
end sub
sub enterGuest()
    closeLogin()
    task=CreateObject("roSGNode","TVPairTask")
    task.operation="saveGuest"
    m.guestSaveTask=task
    task.control="RUN"
    openAppearance()
end sub
sub loginAction()
    if m.loginMode="account" then
        if m.loginIndex=0 then
            m.email=""
            m.selectedProfile=invalid
            m.profileRows=[]
            m.savedTitles=[]
            m.account.text="Sign in"
            closeLogin()
            task=CreateObject("roSGNode","TVPairTask")
            task.operation="logout"
            m.logoutTask=task
            task.control="RUN"
            openLogin()
        else
            closeLogin()
        end if
    else if m.loginIndex=2 then
        enterGuest()
    else if m.loginIndex=3 then
        if not m.pairBusy then beginPair()
    else
        m.authOperation="login"
        if m.loginIndex=1 then m.authOperation="register"
        cancelPair()
        m.starting=false
        m.authStep="email"
        m.authEmail=""
        showAuthKeyboard("Email address",false)
    end if
end sub
sub showAuthKeyboard(prompt as String, secret as Boolean)
    dialog=CreateObject("roSGNode","KeyboardDialog")
    dialog.title=prompt
    dialog.buttons=["Continue","Cancel"]
    dialog.keyboard.textEditBox.secureMode=secret
    dialog.observeField("buttonSelected","authKeyboardSelected")
    dialog.observeField("wasClosed","authKeyboardClosed")
    m.authDialog=dialog
    m.top.dialog=dialog
end sub
sub authKeyboardClosed()
    if m.authDialog=invalid then return
    if m.authDialog.wasClosed then
        m.authDialog=invalid
        m.top.dialog=invalid
        m.authEmail=""
        m.authStep=""
        if m.loginPanel.visible then
            welcomeFocus()
            beginPair()
        end if
    end if
end sub
sub authKeyboardSelected()
    dialog=m.authDialog
    if dialog=invalid then return
    choice=dialog.buttonSelected
    value=dialog.text
    dialog.text=""
    dialog.unobserveField("wasClosed")
    dialog.unobserveField("buttonSelected")
    m.authDialog=invalid
    dialog.close=true
    m.top.dialog=invalid
    if choice<>0 then
        m.authEmail=""
        m.authStep=""
        welcomeFocus()
        beginPair()
        return
    end if
    if m.authStep="email" then
        m.authEmail=Left(value,254)
        if m.authEmail="" then
            welcomeFocus()
            beginPair()
            return
        end if
        m.authStep="password"
        prompt="Enter your password"
        if m.authOperation="register" then prompt="Create a password (12+ characters)"
        showAuthKeyboard(prompt,true)
        return
    end if
    if m.authStep="password" then
        cancelPair()
        m.wantProfiles=true
        m.loginMessage.text="Signing you in..."
        task=CreateObject("roSGNode","TVPairTask")
        task.operation=m.authOperation
        task.loginEmail=m.authEmail
        task.loginPassword=Left(value,128)
        task.observeField("status","pairStatus")
        task.observeField("profileData","profileResult")
        task.observeField("state","pairState")
        m.pairTask=task
        m.pairOperation=m.authOperation
        m.pairBusy=true
        m.authEmail=""
        m.authStep=""
        value=""
        task.control="RUN"
        welcomeFocus()
    end if
end sub
sub pairRestored()
    if not m.starting or m.pairTask=invalid then return
    m.starting=false
    if m.pairTask.email<>"" then
        m.email=m.pairTask.email
        m.account.text="Profiles"
        m.loginPanel.visible=false
        showProfiles()
    else if m.pairTask.savedGuest then
        closeLogin()
    else
        beginPair()
    end if
end sub
sub pairStatus()
    if m.pairTask=invalid or not m.loginPanel.visible then return
    code=m.pairTask.code
    if code<>invalid and code<>"" then m.accountCode.text=code
    message=m.pairTask.status
    if message<>invalid and message<>"" then m.loginMessage.text=message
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
    if m.pairTask=invalid then return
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
    if m.wantProfiles and (m.pairTask.email<>"" or m.email<>"") then
        if m.pairTask.email<>"" then m.email=m.pairTask.email
        m.account.text="Profiles"
        showProfiles()
    end if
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
        if m.selectedProfile=invalid then
            m.savedTitles=[]
        else if m.selectedProfile.id<>m.profileRows[i].id then
            m.savedTitles=[]
        end if
        m.selectedProfile = m.profileRows[i]
        m.top.findNode("status").text = "Watching as " + m.selectedProfile.name
        m.profilesPanel.visible = false
        openAppearance()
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
    if m.discoveryPanel.visible or m.top.dialog<>invalid then return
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
            if i=0 then m.navButtons[i].text="Home"
        end for
        m.appearanceNames = [m.themes[0].name,m.themes[1].name,m.themes[2].name,"Back"]
        m.hideTimer.duration = data.player.controlsSeconds
        applyPalette()
        if m.section < 3 then m.top.findNode("browseHeading").text = m.browseHeadings[m.section]
        if oldItem >= 0 and oldItem < m.items.Count() then m.grid.jumpToItem = oldItem
    end if
    if data.latestBuild > 6 then
        m.top.findNode("status").text = "A new Zorvi version is available at zorvi.live/get-app."
    else
        m.top.findNode("status").text = "← → Choose title  ·  ↑ ↓ Browse  ·  OK Select  ·  Back Return"
    end if
end sub
sub restoreLook()
    if m.pairTask=invalid then return
    value = m.pairTask.savedLook
    if value >= 0 and value <= 2 then
        m.look = value
        applyLook()
    end if
end sub
sub appearanceAction()
    i = m.appearanceIndex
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
    focusBrowse()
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
    if m.section<3 and not m.active then buildSection()
    if not m.active then m.top.findNode("status").text = "← → Choose title  ·  ↑ ↓ Browse  ·  OK Select  ·  Back Return"
end sub

sub buildSection()
    items = []
    if m.catalog <> invalid or m.section>=3 then
        sectionName = "trending"
        if m.section = 1 then sectionName = "movies"
        if m.section = 2 then sectionName = "series"
        more = []
        if m.catalog<>invalid then more=m.catalog[sectionName]
        if m.section = 3 or m.section = 5 or m.section = 6 then more = m.results
        if m.section = 4 then more = m.savedTitles
        if type(more) = "roArray" then
            for each item in more
                if type(item)="roAssociativeArray" then
                    if item.adult<>true and (item.media_type=invalid or item.media_type="movie" or item.media_type="tv") then items.Push(item)
                end if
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
        if m.section=4 then m.details.text="Add titles to My List while browsing. Your saved titles here last for this session."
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
    playLabel="Play"
    if item.media_type="tv" then playLabel="Episodes"
    listLabel="+ My List"
    if savedIndex(item)>=0 then listLabel="Remove from My List"
    m.actions.buttons=[playLabel,listLabel]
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
    if m.actions.buttonSelected=1 then
        saveTitle()
        return
    end if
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
    focusBrowse()
    applyConfig()
end sub
function onKeyEvent(key as String, press as Boolean) as Boolean
    if not press then return false
    if m.authDialog<>invalid or m.searchDialog<>invalid then return false
    if m.discoveryPanel.visible then
        if key="back" then closeDiscovery():return true
        return false
    end if
    if m.profilesPanel.visible then
        if key = "back" then closeProfiles():return true
        return false
    end if
    if m.loginPanel.visible then
        if key="back" then
            if m.loginMode="account" then closeLogin() else enterGuest()
            return true
        end if
        if key="up" or key="left" then
            m.loginIndex=(m.loginIndex+m.loginCount-1) mod m.loginCount
            paintLoginFocus()
            return true
        end if
        if key="down" or key="right" then
            m.loginIndex=(m.loginIndex+1) mod m.loginCount
            paintLoginFocus()
            return true
        end if
        if LCase(key)="ok" then
            loginAction()
            return true
        end if
        return true
    end if
    if m.appearancePanel.visible then
        if key="back" then
            m.appearancePanel.visible=false
            focusBrowse()
            applyConfig()
            return true
        end if
        if key="up" or key="left" then
            m.appearanceIndex=(m.appearanceIndex+3) mod 4
            paintAppearanceFocus()
        else if key="down" or key="right" then
            m.appearanceIndex=(m.appearanceIndex+1) mod 4
            paintAppearanceFocus()
        else if LCase(key)="ok" then
            appearanceAction()
        end if
        return true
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
        if key = "up" and m.actions.buttonFocused=0 then m.navButtons[0].setFocus(true):return true
        if key = "down" and m.actions.buttonFocused=1 then focusBrowse():return true
        if key = "right" then focusBrowse():return true
    end if
    if m.grid.isInFocusChain() and key = "up" then
        if m.actions.visible then m.actions.setFocus(true) else m.navButtons[0].setFocus(true)
        return true
    end if
    return false
end function
