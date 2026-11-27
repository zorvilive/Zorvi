' Zorvi native Roku TV device pairing. Must run on SceneGraph Task thread.
sub init()
    m.top.functionName = "runOperation"
    m.top.status = "Ready to connect TV"
end sub
function requestDevice(path as String, body as Object, token = "" as String) as Dynamic
    t = CreateObject("roUrlTransfer")
    t.SetUrl("https://zorvi.onrender.com/api/tv/device" + path)
    t.SetCertificatesFile("common:/certs/ca-bundle.crt")
    t.InitClientCertificates()
    t.AddHeader("Accept", "application/json")
    if token <> "" then t.AddHeader("Authorization", "Bearer " + token)
    if body <> invalid then
        t.AddHeader("Content-Type", "application/json")
        payload = t.PostFromString(FormatJson(body))
    else
        payload = t.GetToString()
    end if
    if payload = invalid or payload = "" then return invalid
    return ParseJson(payload)
end function
sub runOperation()
    reg = CreateObject("roRegistrySection","Zorvi")
    operation = m.top.operation
    if operation = "saveLook" then
        reg.Write("appearance",m.top.savedLook.ToStr())
        reg.Flush()
        return
    else if operation = "logout" then
        token = reg.Read("tv_account_token")
        reg.Delete("tv_account_token")
        reg.Flush()
        m.top.email = ""
        m.top.code = ""
        if token <> "" then requestDevice("/logout",{},token)
        m.top.status = "Signed out. Sign in or continue as guest."
        return
    else if operation = "profiles" then
        token = reg.Read("tv_account_token")
        if token <> "" then loadProfiles(token)
        return
    else if operation = "restore" then
        look = reg.Read("appearance")
        if look = "1" or look = "2" then m.top.savedLook = Val(look)
        token = reg.Read("tv_account_token")
        if token <> "" then
            me = requestDevice("/me",invalid,token)
            if me <> invalid and me.user <> invalid and me.user.email <> invalid then
                m.top.email = me.user.email
                loadProfiles(token)
            end if
        end if
        m.top.restored = true
        return
    end if
    pair()
end sub
sub loadProfiles(token as String)
    data = requestDevice("/profiles",invalid,token)
    if data = invalid then data = {profiles:[]}
    if type(data) <> "roAssociativeArray" then data = {profiles:[]}
    m.top.profileData = data
end sub
sub pair()
    m.top.code = ""
    m.top.status = "Creating secure TV code..."
    result = requestDevice("/start",{deviceName:"Roku TV"})
    if result = invalid or result.deviceSecret = invalid or result.code = invalid then
        m.top.status = "Cannot contact Zorvi. Check network."
        return
    end if
    m.top.code = result.code
    m.top.status = "Go to zorvi.onrender.com/tv/activate on your phone."
    secret = result.deviceSecret
    maxPoll = 75
    if result.expiresIn <> invalid then maxPoll = Int(result.expiresIn / 4)
    if maxPoll < 1 then maxPoll = 1
    if maxPoll > 150 then maxPoll = 150
    for i = 0 to maxPoll-1
        sleep(4000)
        response = requestDevice("/poll",{deviceSecret:secret})
        if response = invalid then
            m.top.status = "Connection interrupted. Retrying while the code is valid."
        else if response.status = "expired" then
            exit for
        else if response.status = "approved" and response.accessToken <> invalid then
            token = response.accessToken
            me = requestDevice("/me",invalid,token)
            if me <> invalid and me.user <> invalid and me.user.email <> invalid then
                reg=CreateObject("roRegistrySection","Zorvi")
                reg.Write("tv_account_token",token)
                reg.Flush()
                m.top.email = me.user.email
                m.top.code = ""
                m.top.status = "Account connected"
                loadProfiles(token)
                return
            end if
        end if
    end for
    m.top.code = ""
    m.top.status = "Pairing expired. Retry Sign in."
end sub
