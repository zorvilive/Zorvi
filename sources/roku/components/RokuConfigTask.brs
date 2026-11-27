sub init()
    m.top.functionName = "fetchConfig"
end sub
sub fetchConfig()
    transfer = CreateObject("roUrlTransfer")
    transfer.SetUrl("https://zorvi.onrender.com/api/tv/roku/config")
    transfer.SetCertificatesFile("common:/certs/ca-bundle.crt")
    transfer.InitClientCertificates()
    transfer.AddHeader("Accept","application/json")
    payload = transfer.GetToString()
    if payload = invalid or payload = "" then return
    if Len(payload)>16384 then return
    data = ParseJson(payload)
    if type(data) = "roAssociativeArray" then m.top.config = data
end sub
