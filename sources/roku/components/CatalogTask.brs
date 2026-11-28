sub init()
    m.top.functionName = "getCatalog"
end sub
function getJson(path as String) as Dynamic
    transfer = CreateObject("roUrlTransfer")
    transfer.SetUrl("https://zorvi.live"+path)
    transfer.SetCertificatesFile("common:/certs/ca-bundle.crt")
    transfer.InitClientCertificates()
    payload = transfer.GetToString()
    if payload = invalid or Len(payload) = 0 then return invalid
    return ParseJson(payload)
end function
sub getCatalog()
    mode = m.top.mode
    if mode="extras" then
        collections=getJson("/api/collections")
        released=getJson("/api/just-released")
        rows=[]
        if type(collections)="roAssociativeArray" then
            if type(collections.collections)="roArray" then rows=collections.collections
        end if
        if type(released)<>"roAssociativeArray" then released={}
        m.top.catalog={collections:rows,released:released}
        return
    else if mode = "search" then
        transfer = CreateObject("roUrlTransfer")
        query = transfer.Escape(Left(m.top.query,100))
        data = getJson("/api/search?q="+query)
        if type(data)="roAssociativeArray" then
            m.top.catalog = {results:data.results}
            return
        end if
    else if mode = "discovery" then
        rows = []
        for i = 0 to 1
            kind = "movies"
            media = "movie"
            genre = m.top.movieGenre
            if i=1 then
                kind = "series"
                media = "tv"
                genre = m.top.tvGenre
            end if
            if m.top.provider>0 or genre>0 then
                filter = "&genre="+genre.ToStr()
                if m.top.provider>0 then filter = "&provider="+m.top.provider.ToStr()+"&region=US"
                data = getJson("/api/browse/"+kind+"?page=1&sort=popular"+filter)
                if type(data)="roAssociativeArray" then
                    if type(data.results)="roArray" then
                        for each item in data.results
                            if type(item)="roAssociativeArray" then
                                item.media_type = media
                                rows.Push(item)
                            end if
                        end for
                    end if
                end if
            end if
        end for
        m.top.catalog = {results:rows}
        return
    else
        data = getJson("/api/tv/catalog?region=US&language=en")
        if type(data)="roAssociativeArray" then
            m.top.catalog = data
            return
        end if
    end if
    m.top.catalog = {error:"Could not load titles. Please try again.",results:[]}
end sub
