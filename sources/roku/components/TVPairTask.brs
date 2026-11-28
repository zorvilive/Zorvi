' Zorvi native Roku TV device pairing. Must run on SceneGraph Task thread.
sub init()
    m.top.functionName = "runOperation"
    m.top.status = ""
end sub
function request(path as String, body as Object, token = "" as String) as Dynamic
    t=CreateObject("roUrlTransfer")
    port=CreateObject("roMessagePort")
    t.SetMessagePort(port)
    t.SetUrl("https://zorvi.live"+path)
    t.SetCertificatesFile("common:/certs/ca-bundle.crt")
    t.AddHeader("Accept","application/json")
    if token<>"" then t.AddHeader("Authorization","Bearer "+token)
    if body<>invalid then
        t.AddHeader("Content-Type","application/json")
        started=t.AsyncPostFromString(FormatJson(body))
    else
        started=t.AsyncGetToString()
    end if
    if not started then return invalid
    event=wait(15000,port)
    if type(event)<>"roUrlEvent" then
        t.AsyncCancel()
        return invalid
    end if
    data=ParseJson(event.GetString())
    if type(data)<>"roAssociativeArray" then data={}
    data.httpStatus=event.GetResponseCode()
    if path="/api/auth/login" or path="/api/auth/register" then
        if data.httpStatus=200 or data.httpStatus=201 then
            for each header in event.GetResponseHeadersArray()
                for each name in header
                    if LCase(name)="set-cookie" then
                        cookie=header[name]
                        if Left(cookie,10)="zorvi_sid=" then
                            candidate=Mid(cookie,11,64)
                            if validToken(candidate) then data.sessionToken=candidate
                        end if
                    end if
                end for
            end for
        end if
    end if
    return data
end function
function validToken(value as String) as Boolean
    if Len(value)<>64 then return false
    for i=1 to 64
        if Instr(1,"0123456789abcdef",Mid(value,i,1))=0 then return false
    end for
    return true
end function
function requestDevice(path as String, body as Object, token = "" as String) as Dynamic
    return request("/api/tv/device"+path,body,token)
end function
sub runOperation()
    reg = CreateObject("roRegistrySection","Zorvi")
    operation = m.top.operation
    if operation = "saveGuest" then
        reg.Write("guest","1")
        reg.Flush()
        return
    else if operation="login" or operation="register" then
        directAuth(operation)
        return
    else if operation = "saveLook" then
        reg.Write("appearance",m.top.savedLook.ToStr())
        reg.Flush()
        return
    else if operation = "logout" then
        token = reg.Read("tv_account_token")
        reg.Delete("tv_account_token")
        reg.Delete("guest")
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
        m.top.savedGuest=reg.Read("guest")="1"
        token = reg.Read("tv_account_token")
        if token <> "" and not m.top.savedGuest then
            me = requestDevice("/me",invalid,token)
            if me<>invalid then
                if me.user<>invalid then
                    if me.user.email<>invalid then
                        m.top.email=me.user.email
                        loadProfiles(token)
                    end if
                end if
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
sub directAuth(operation as String)
    email=m.top.loginEmail
    password=m.top.loginPassword
    m.top.loginEmail=""
    m.top.loginPassword=""
    result=request("/api/auth/"+operation,{email:email,password:password})
    email=""
    password=""
    if result=invalid then
        m.top.status="Could not connect. Try again or continue as a guest."
        return
    end if
    if result.sessionToken=invalid then
        m.top.status="Could not sign in. Check your details or use your phone."
        if result.httpStatus=409 then m.top.status="This account already exists. Choose Sign in."
        if result.httpStatus=429 then m.top.status="Too many attempts. Try again shortly or use your phone."
        return
    end if
    completeAccount(result.sessionToken)
end sub
sub completeAccount(token as String)
    if not validToken(token) then return
    me=requestDevice("/me",invalid,token)
    if me=invalid then
        m.top.status="Could not confirm your account. Please try again."
        return
    end if
    if me.user=invalid then
        m.top.status="Could not confirm your account. Please try again."
        return
    end if
    if me.user.email=invalid then return
    reg=CreateObject("roRegistrySection","Zorvi")
    reg.Write("tv_account_token",token)
    reg.Delete("guest")
    reg.Flush()
    m.top.email=me.user.email
    m.top.code=""
    m.top.status="Account connected"
    loadProfiles(token)
end sub
sub pair()
    m.top.code = ""
    m.top.status = "Creating secure TV code..."
    result = requestDevice("/start",{deviceName:"Roku TV"})
    if result=invalid then
        m.top.status="Could not connect. Refresh the code or continue as a guest."
        return
    end if
    if result.deviceSecret=invalid or result.code=invalid then
        m.top.status="Could not get a code. Try again or continue as a guest."
        return
    end if
    m.top.code = result.code
    m.top.status = "Go to zorvi.live/tv/activate on your phone."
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
        else if response.status = "expired" or response.httpStatus=410 then
            exit for
        else if response.status = "approved" and response.accessToken <> invalid then
            completeAccount(response.accessToken)
            return
        end if
    end for
    m.top.code = ""
    m.top.status = "Code expired. Getting a new code..."
end sub
