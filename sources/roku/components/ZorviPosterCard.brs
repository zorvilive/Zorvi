sub init()
    m.edge=m.top.findNode("edge")
    m.well=m.top.findNode("well")
    m.art=m.top.findNode("art")
    m.caption=m.top.findNode("caption")
end sub
sub paint()
    w=m.top.width
    h=m.top.height
    if w<=0 or h<=42 then return
    m.edge.width=w
    m.edge.height=h-36
    m.well.translation=[3,3]
    m.well.width=w-6
    m.well.height=h-42
    m.art.translation=[3,3]
    m.art.width=w-6
    m.art.height=h-42
    m.caption.translation=[4,h-34]
    m.caption.width=w-8
    m.caption.height=34
    data=m.top.itemContent
    if data<>invalid then
        if m.art.uri<>data.hdPosterUrl then m.art.uri=data.hdPosterUrl
        m.caption.text=data.title
    else
        m.art.uri=""
        m.caption.text=""
    end if
    paintFocus()
end sub
sub paintFocus()
    m.edge.visible=m.top.rowListHasFocus and m.top.rowHasFocus and (m.top.itemHasFocus or m.top.focusPercent>0.5)
    m.edge.opacity=m.top.focusPercent
    if m.top.itemHasFocus then m.edge.opacity=1
end sub
