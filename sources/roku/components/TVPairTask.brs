' Zorvi native Roku TV device pairing. Must run on SceneGraph Task thread.
sub init()
    m.top.functionName = "pair"
    m.top.status = "Ready to connect TV"
end sub
function requestDevice(path as String, body as Object, token = "" as String) as Dynamic
    t = CreateObject("roUrlTransfer")
    t.SetUrl("https://zorvi.live/api/tv/device" + path)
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
sub pair()
    m.top.status = "Creating secure TV code..."
    result = requestDevice("/start",{deviceName:"Roku TV"})
    if result = invalid or result.deviceSecret = invalid or result.code = invalid then
        m.top.status = "Cannot contact Zorvi. Check network."
        return
    end if
    m.top.code = result.code
    m.top.status = "Go to zorvi.live/tv/activate on your phone."
    secret = result.deviceSecret
    for i = 0 to 149
        sleep(4000)
        response = requestDevice("/poll",{deviceSecret:secret})
        if response = invalid then
            m.top.status = "Connection failed. Retry Connect TV."
            return
        end if
        if response.status = "approved" and response.accessToken <> invalid then
            token = response.accessToken
            me = requestDevice("/me",invalid,token)
            if me <> invalid and me.user <> invalid and me.user.email <> invalid then
                reg=CreateObject("roRegistrySection","Zorvi")
                reg.Write("tv_account_token",token)
                reg.Flush()
                m.top.email = me.user.email
                m.top.code = ""
                m.top.status = "Account connected"
                return
            end if
            m.top.status = "Could not confirm linked account."
            return
        end if
    end for
    m.top.status = "Pairing expired. Retry Connect TV."
end sub
