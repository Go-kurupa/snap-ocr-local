// The sheet has the same logical size on every device. Ink is stored as paths.
function paint(ctx,page){
  const scale=ctx.canvas.width/1000
  ctx.setTransform(scale,0,0,scale,0,0)
  ctx.fillStyle='#fff'
  ctx.fillRect(0,0,1000,620)
  ctx.fillStyle='#ccd9d2'
  if(page.paper==='dots'){
    for(let x=20;x<1000;x+=24)for(let y=18;y<620;y+=24)ctx.fillRect(x,y,1.6,1.6)
  }else if(page.paper==='rules'){
    for(let y=48;y<620;y+=36)ctx.fillRect(0,y,1000,1)
  }
  for(const stroke of page.ink) trace(ctx,stroke)
}

// Paint a read-only board at the same coordinates as its editable cards.
function previewPage(canvas,doc,index,items=records){
  const ctx=canvas.getContext('2d')
  paint(ctx,doc.pages[index])
  for(const card of doc.cards||[]){
    const source=card.ref&&items.find(d=>d.id===card.ref&&!d.deleted)
    const kind=source&&kindOf(source)
    ctx.save()
    ctx.translate(card.x,card.y)
    ctx.fillStyle=({scan:'#e2f3ec',memo:'#fde8db',article:'#fce7d8',note:'#e4edff'})[kind]||'#fff1bd'
    ctx.fillRect(0,0,264,166)
    ctx.beginPath();ctx.rect(12,8,240,149);ctx.clip()
    ctx.fillStyle='#171819'
    ctx.font='bold 15px sans-serif'
    ctx.fillText(card.ref?(source?names[kind]:'削除済み'):'付箋',12,28)
    ctx.font='bold 18px sans-serif'
    if(source)ctx.fillText(source.title,12,57)
    if(source?.pages){
      const mini=document.createElement('canvas')
      mini.width=400;mini.height=248
      paint(mini.getContext('2d'),source.pages[0])
      ctx.drawImage(mini,65,67,134,83)
    }else{
      let y=source?84:56,line=''
      ctx.font='17px sans-serif'
      const excerpt=source?source.body.replaceAll('\r','').split('\n').filter(line=>line&&line!==source.title).join('\n'):card.text
      for(const ch of (excerpt||'')+'\n'){
        if(ch==='\n'||ctx.measureText(line+ch).width>240){
          ctx.fillText(line,12,y);line='';y+=25
          if(y>156)break
        }
        if(ch!=='\n')line+=ch
      }
    }
    ctx.restore()
  }
}

function trace(ctx,{color,width,points}){
  ctx.beginPath()
  ctx.strokeStyle=color
  ctx.lineWidth=width
  ctx.lineJoin=ctx.lineCap='round'
  ctx.moveTo(...points[0])
  for(const p of points)ctx.lineTo(...p)
  ctx.stroke()
}

function makeDesk(){
  const ctx=$('ink').getContext('2d')
  let doc, page, index, erasing, fit, gesture, pan, origin
  let undo=[],redo=[]
  function controls(){
    $('undo').disabled=!undo.length
    $('redo').disabled=!redo.length
    $('back').disabled=!index
    $('next').disabled=index===doc.pages.length-1
    $('number').textContent=(index+1)+' / '+doc.pages.length
    $('paper').value=page.paper
    $('pen').setAttribute('aria-pressed',!erasing && !pan && !fit)
    $('eraser').setAttribute('aria-pressed',erasing)
    $('pan').setAttribute('aria-pressed',pan)
    $('fit').setAttribute('aria-pressed',fit)
    $('color').style.color=$('color').value
  }
  function resize(){
    if(!doc)return
    const width=$('viewport').clientWidth
    const scale=Math.min(1,fit ? Math.min(width/1000,window.innerHeight*0.66/620) : Math.max(0.82,width/1000))
    $('sheet').style.transform='scale('+scale+')'
    $('surface').style.width=scale*1000+'px'
    $('surface').style.height=scale*620+'px'
    $('sheet').classList.toggle('pan',pan)
    $('sheet').classList.toggle('overview',fit)
  }
  function changePage(i){
    gesture=null
    index=i
    page=doc.pages[index]
    undo=[];redo=[]
    paint(ctx,page)
    controls()
    $('viewport').scrollTo(0,0)
  }
  function point(e){
    const r=$('ink').getBoundingClientRect()
    return [Math.round((e.clientX-r.left)*1000/r.width),Math.round((e.clientY-r.top)*620/r.height)]
  }
  function draw(e){
    if(origin?.id===e.pointerId){
      $('viewport').scrollTo(origin.x-e.clientX,origin.y-e.clientY)
      return
    }
    if(gesture?.id!==e.pointerId)return
    const p=point(e)
    if(erasing){
      const keep=page.ink.filter(line=>!touching(line.points,p))
      if(keep.length!==page.ink.length){
        page.ink=keep
        paint(ctx,page)
      }
    }else{
      const line=page.ink.at(-1)
      const last=line.points.at(-1)
      line.points.push(p)
      trace(ctx,{...line,points:[last,p]})
    }
  }
  $('ink').onpointerdown=e=>{
    if(gesture || origin || e.button!==0)return
    if(fit)return
    if(pan){
      origin={id:e.pointerId,x:e.clientX+$('viewport').scrollLeft,y:e.clientY+$('viewport').scrollTop}
      $('ink').setPointerCapture(e.pointerId)
      return
    }
    $('ink').setPointerCapture(e.pointerId)
    gesture={id:e.pointerId,before:page.ink.slice()}
    if(!erasing)page.ink.push({width:Number($('width').value),color:$('color').value,points:[point(e)]})
    draw(e)
  }
  $('ink').onpointermove=draw
  function end(e){
    if(origin?.id===e.pointerId)origin=null
    if(gesture?.id!==e.pointerId)return
    if(gesture.before.length!==page.ink.length){
      undo.push(gesture.before)
      if(undo.length>60)undo.shift()
      redo=[]
      dirty=true
    }
    gesture=null
    controls()
  }
  $('ink').onlostpointercapture=end
  function restore(from,to){
    if(!from.length||gesture)return
    to.push(page.ink)
    page.ink=from.pop()
    paint(ctx,page)
    dirty=true
    controls()
  }
  $('undo').onclick=()=>restore(undo,redo)
  $('redo').onclick=()=>restore(redo,undo)
  $('pen').onclick=$('color').onchange=$('width').onchange=()=>{
    erasing=false;pan=false;fit=false;resize();controls()
  }
  $('eraser').onclick=()=>{erasing=true;pan=false;fit=false;resize();controls()}
  $('pan').onclick=()=>{pan=!pan;erasing=false;fit=false;resize();controls()}
  $('fit').onclick=()=>{fit=!fit;pan=false;erasing=false;resize();controls()}
  $('paper').onchange=()=>{
    page.paper=$('paper').value
    paint(ctx,page)
    dirty=true
  }
  $('back').onclick=()=>changePage(index-1)
  $('next').onclick=()=>changePage(index+1)
  $('addPage').onclick=()=>{
    doc.pages.push({paper:page.paper,ink:[]})
    dirty=true
    changePage(doc.pages.length-1)
  }
  window.addEventListener('resize',resize)

  // Links store only ids. Opening a board resolves the current library contents.
  function renderCard(card){
    const linked=!!card.ref
    const source=linked && records.find(d=>!d.deleted&&d.id===card.ref)
    const el=element('div','')
    el.className='slip'+(linked?' ref '+kindOf(source||{}):'')
    const top=element('div','')
    top.className='bar'
    const grip=element('button',linked?(source?names[kindOf(source)]:'削除済み'):'付箋')
    grip.type='button'
    grip.className='grip'
    grip.title='ドラッグまたは矢印キーで移動'
    const drop=element('button','×')
    drop.className='drop'
    drop.type='button'
    drop.setAttribute('aria-label','ボードから外す')
    drop.onclick=()=>{
      if(card.text && !confirm('付箋を削除しますか？'))return
      doc.cards=doc.cards.filter(c=>c!==card)
      el.remove();dirty=true
    }
    top.append(grip,drop)
    el.append(top)
    let content
    if(linked){
      content=element('button','')
      content.className='peek'
      content.type='button'
      content.disabled=!source
      if(source){
        content.append(element('b',source.title))
        if(source.pages){
          const mini=element('canvas','')
          mini.width=500;mini.height=310
          paint(mini.getContext('2d'),source.pages[0])
          content.append(mini)
        }else{
          const lines=source.body.split('\n').map(line=>line.trim()).filter(Boolean)
          if(lines[0]===source.title)lines.shift()
          content.append(element('span',lines.slice(0,2).join('\n')))
        }
        content.onclick=()=>showSource(source)
      }else content.textContent='元の資料は削除されました。'
    }else{
      content=element('textarea','')
      content.placeholder='ここに書き込む'
      content.spellcheck=false
      content.maxLength=2000
      content.setAttribute('aria-label','付箋の内容')
      content.value=card.text
      content.oninput=()=>{card.text=content.value;dirty=true}
    }
    el.append(content)
    $('cards').append(el)
    function position(){
      el.style.left=card.x+'px'
      el.style.top=card.y+'px'
    }
    function move(x,y){
      Object.assign(card,cardPosition(x,y))
      position()
      dirty=true
    }
    position()
    let drag
    grip.onpointerdown=e=>{
      if(e.button!==0 || fit)return
      const [x,y]=point(e)
      drag={id:e.pointerId,x:x-card.x,y:y-card.y}
      doc.cards=doc.cards.filter(c=>c!==card).concat(card)
      $('cards').append(el)
      dirty=true
      grip.setPointerCapture(e.pointerId)
    }
    grip.onpointermove=e=>{
      if(drag?.id!==e.pointerId)return
      const [x,y]=point(e)
      move(x-drag.x,y-drag.y)
    }
    grip.onlostpointercapture=()=>{drag=null}
    grip.onkeydown=e=>{
      const delta={ArrowUp:[0,-10],ArrowDown:[0,10],ArrowLeft:[-10,0],ArrowRight:[10,0]}[e.key]
      if(delta){e.preventDefault();move(card.x+delta[0],card.y+delta[1])}
    }
    return content
  }
  function add(card){
    fit=false;pan=false;resize();controls()
    const n=doc.cards.length%9
    const shift=Math.floor(doc.cards.length/9)%5*9
    Object.assign(card,{x:40+n%3*328+shift,y:36+Math.floor(n/3)*192+shift})
    doc.cards.push(card)
    const content=renderCard(card)
    dirty=true
    content.scrollIntoView({block:'nearest',inline:'nearest'})
    if(!card.ref)content.focus()
  }
  $('toolsRight').onclick=()=>add({text:''})
  $('insert').onclick=()=>{
    $('shelf').hidden=!$('shelf').hidden
    if(!$('shelf').hidden)$('source').focus()
  }
  $('attach').onclick=()=>{
    if(!$('source').value)return
    add({ref:$('source').value})
    $('shelf').hidden=true
  }
  return {
    open(record){
      doc=record;fit=false;erasing=false;pan=false;origin=null
      const board=doc.kind==='board'
      $('cards').replaceChildren()
      $('shelf').hidden=true
      $('toolsRight').hidden=$('insert').hidden=!board
      $('pagebar').hidden=board
      $('source').replaceChildren()
      if(board){
        for(const src of records.filter(d=>!d.deleted&&kindOf(d)!=='board')){
          $('source').add(new Option(names[kindOf(src)]+'　'+src.title,src.id))
        }
        $('attach').disabled=!$('source').length
        if(!$('source').length)$('source').add(new Option('先に本の一節やメモを保存してください',''))
        doc.cards.forEach(renderCard)
      }
      resize()
      changePage(0)
    },
    close(){
      doc=null;gesture=null;page=null;undo=[];redo=[]
      $('cards').replaceChildren()
      $('source').replaceChildren()
      ctx.clearRect(0,0,1000,620)
    }
  }
}
