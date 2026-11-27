sub init()
    m.top.functionName = "getCatalog"
end sub
sub getCatalog()
    transfer = CreateObject("roUrlTransfer")
    transfer.SetUrl("https://zorvi.onrender.com/api/tv/catalog?region=US&language=en")
    transfer.SetCertificatesFile("common:/certs/ca-bundle.crt")
    transfer.InitClientCertificates()
    payload = transfer.GetToString()
    if payload <> invalid and Len(payload) > 0 then
        data = ParseJson(payload)
        if data <> invalid then m.top.catalog = data : return
    end if
    m.top.catalog = {error:"Could not load catalog. Check your connection."}
end sub
