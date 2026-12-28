'use strict'
const $=id=>document.getElementById(id)
const message=text=>{$('state').textContent=text}
let db, draft=null, viewing=null, busy=false
const fields=['title','body','group','topic','book','author','page']
// A tour is a separate page load. No persistent store is opened in this mode.
const tour=new URLSearchParams(location.search).has('demo')?new Map():null
function switchMode(open){
  const url=new URL(location.href)
  url.search=open?'?demo':''
  url.hash=''
  location.replace(url)
}
for(const b of document.querySelectorAll('[data-tour]')){
  if(tour)b.hidden=true
  b.onclick=()=>switchMode(true)
}
$('tourBar').hidden=!tour
$('finishTour').onclick=()=>switchMode(false)
if(tour){
  document.body.classList.add('tour')
  $('pick').hidden=true
  $('pickHere').hidden=true
  $('file').disabled=true
  $('save').textContent='見本に保存'
  $('quickSave').textContent='見本に保存'
  $('addPhoto').hidden=true
  queueMicrotask(async()=>{
    try{
      for(const doc of tourEntries(Date.now())){
        if(doc.kind==='scan')doc.image=await imageOf(example())
        tour.set(doc.id,doc)
      }
      await refresh()
      if(!matchMedia('(max-width:860px)').matches&&tour.has('board'))select('board')
    }catch{message('見本を開けませんでした。いったん終了して開き直してください。')}
  })
}else{
  const database=indexedDB.open('snap-ocr-local',1)
  database.onupgradeneeded=()=>database.result.createObjectStore('entries',{keyPath:'id'})
  database.onsuccess=()=>{db=database.result;refresh()}
  database.onerror=()=>message('このブラウザでは保存領域が使えません。通常のウィンドウで開いてください。')
}
function imageOf(canvas){
  return new Promise((resolve,reject)=>canvas.toBlob(image=>image?resolve(image):reject(Error('image')),'image/jpeg',.93))
}

function access(mode,action) {
  return new Promise((resolve,reject)=>{
    const transaction=db.transaction('entries',mode)
    const request=action(transaction.objectStore('entries'))
    transaction.oncomplete=()=>resolve(request.result)
    transaction.onabort=()=>reject(transaction.error)
  })
}
function element(tag,text){
  const el=document.createElement(tag)
  el.textContent=text
  return el
}
const names={scan:'写真',idea:'アイデア',memo:'メモ',note:'ノート',board:'ボード',article:'記事'}
const places={'':'すべて',books:'本棚',idea:'アイデア',scan:'写真',article:'記事',memo:'メモ',note:'ノート',board:'ボード',pending:'未整理'}
const paths={
 books:'M3 4h5v16H3ZM8 4h5v16H8ZM14 5l4-1 4 15-4 1Z',
 idea:'M9 17h6m-5 4h4M9 14C2 7 8 3 12 3s10 4 3 11',
 all:'M8 6h13M8 12h13M8 18h13M3 6h1m-1 6h1m-1 6h1',
 article:'M4 3h16v18H4zM8 8h8m-8 4h8m-8 4h5',
 pending:'M2 12l4-8h12l4 8v8H2zM2 12h6l2 3h4l2-3h6',
 send:'M12 15V3m-5 5 5-5 5 5M4 13v7h16v-7',
 prefs:'M4 7h6m5 0h5M4 17h10m5 0h1M10 4h5v6h-5zM14 14h5v6h-5z',
 search:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6',
 menu:'M4 12h2m5 0h2m5 0h2',tune:'M2 5h20M6 12h12m-9 7h6'
}
const icons={...paths,
 scan:'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M7 9h10M7 13h10M7 17h6',
 memo:'M14 4H4v16h16V10M9 15l1-4L19 2l3 3-9 9z',
 note:'M5 3h15v18H5zM3 7h4M3 12h4M3 17h4m4-9h6m-6 4h6',
 board:'M2 4h20v14H2zM9 18l-2 4m8-4 2 4M6 8h4v5H6zm8 1h4m-4 4h2'
}
function icon(kind){
  const ns='http://www.w3.org/2000/svg'
  const svg=document.createElementNS(ns,'svg')
  const path=document.createElementNS(ns,'path')
  svg.setAttribute('viewBox','0 0 24 24')
  svg.setAttribute('aria-hidden','true')
  path.setAttribute('d',icons[kind])
  path.setAttribute('fill','none')
  path.setAttribute('stroke','currentColor')
  path.setAttribute('stroke-width','1.7')
  path.setAttribute('stroke-linejoin','round')
  svg.append(path)
  return svg
}
let activeBook=''
let records=[],filter='',stars=false,limit=50,dirty=false,selected=null
let batch=false,cardView=false,commentDirty=false,bin=false
const chosen=new Set()
const desk=makeDesk()
const links=new Map()
function urlFor(doc){
  if(!links.has(doc.id))links.set(doc.id,URL.createObjectURL(doc.image))
  return links.get(doc.id)
}
function loadPrefs(){
  if(tour)return {}
  try{return JSON.parse(localStorage.getItem('snap-local-options'))||{}}catch{return {}}
}
const prefs=loadPrefs()
function storePrefs(){
  if(tour)return
  try{localStorage.setItem('snap-local-options',JSON.stringify(prefs))}
  catch{message('設定を保存できません。ブラウザの保存設定を確認してください。')}
}
const night=matchMedia('(prefers-color-scheme: dark)')
function theme(){
  document.documentElement.dataset.theme=prefs.mode==='dark'||(prefs.mode!=='light'&&night.matches)?'dark':'light'
}
$('mode').value=prefs.mode||'system'
$('mode').onchange=()=>{prefs.mode=$('mode').value;storePrefs();theme()}
night.onchange=theme
theme()
$('prefs').onclick=()=>$('settings').showModal()
$('closeSettings').onclick=()=>$('settings').close()
function button(label,fn){
  const el=element('button',label)
  el.type='button'
  el.onclick=fn
  return el
}
function leave(){
  if(commentDirty&&!confirm('書きかけの考えを破棄しますか？'))return false
  commentDirty=false
  $('comment').hidden=true
  return true
}
function changePlace(kind,trash=false){
  if(!leave())return
  resetSearch()
  bin=trash
  filter=kind
  selected=null
  $('home').classList.remove('selected')
  $('others').hidden=$('filters').hidden=true
  message('')
  drawList();renderDetail()
  $('library').scrollTop=0
}
for(const option of $('group').options)$('category').add(option.cloneNode(true))
for(const [kind,title] of Object.entries(places)){
  const el=button('',()=>changePlace(kind))
  el.dataset.kind=kind
  el.append(icon(kind||'all'),element('span',title),element('small',''))
  $('places').append(el)
}
for(const [id,img] of Object.entries({memo:'memo',pick:'send',pickHere:'scan',prefs:'prefs',tune:'tune',menu:'menu'}))$(id).prepend(icon(img))
document.querySelector('.search').prepend(icon('search'))
$('brand').onclick=()=>changePlace('')
$('trash').onclick=()=>changePlace('',true)
$('tune').onclick=()=>{$('filters').hidden=!$('filters').hidden;$('others').hidden=true}
$('menu').onclick=()=>{$('others').hidden=!$('others').hidden;$('filters').hidden=true}
$('pickHere').onclick=$('addPhoto').onclick=()=>$('pick').click()
$('demo').onclick=()=>$('sample').click()
const localDay=date=>{
  const d=new Date(date)
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
function highlight(el,text){
  const term=$('find').value.trim().split(/\s+/)[0]
  if(!term){el.textContent=text;return}
  const parts=text.split(term)
  el.append(parts.shift())
  for(const part of parts)el.append(element('mark',term),part)
}
function showBook(key){
  if(!leave())return
  resetSearch()
  filter='books';activeBook=key;bin=false
  $('filters').hidden=$('others').hidden=true
  closeDetail()
  $('library').scrollTop=0
}
function showTheme(topic){
  if(!leave())return
  resetSearch()
  $('byTopic').value=topic
  $('filters').hidden=$('others').hidden=true
  closeDetail()
  $('library').scrollTop=0
}
function drawBooks(items){
  const shelf=$('books')
  shelf.hidden=filter!=='books'||bin
  shelf.replaceChildren()
  if(shelf.hidden)return
  const groups=bookshelf(items)
  if(activeBook&&!groups.some(g=>g.key===activeBook))activeBook=''
  if(!groups.length)shelf.append(element('p','写真やメモに書名を入れて保存すると、ここに並びます。'))
  for(const g of groups){
    const b=button('',()=>showBook(g.key===activeBook?'':g.key))
    b.append(icon('books'),element('span',[g.title,g.author].filter(Boolean).join('　')),element('small',g.count+' 件'))
    b.toggleAttribute('aria-current',activeBook===g.key)
    shelf.append(b)
  }
}
function drawList(){
  const rows=records.filter(d=>!!d.deleted===bin)
  drawBooks(rows)
  const inPlace=(d,k)=>k==='books'?!!d.book:k==='pending'?d.group==='未分類':!k||kindOf(d)===k
  for(const el of $('places').children){
    const k=el.dataset.kind
    el.toggleAttribute('aria-current',!bin&&k===filter)
    el.querySelector('small').textContent=records.filter(d=>!d.deleted&&inPlace(d,k)).length
  }
  const found=selectEntries(rows.filter(d=>inPlace(d,filter)&&
    (filter!=='books'||!activeBook||bookKey(d)===activeBook)&&
    (!$('byTopic').value||d.topic===$('byTopic').value)&&
    (!$('when').value||localDay(d.changed)===$('when').value)),
    {kind:'',query:$('find').value,group:$('category').value,star:stars,order:$('order').value})
  $('stars').setAttribute('aria-pressed',stars)
  $('grid').setAttribute('aria-pressed',cardView)
  $('context').replaceChildren(element('span',(bin?'ゴミ箱':places[filter])+'　'+found.length+' 件'))
  if(bin)$('context').append(button('一覧へ',()=>changePlace('')))
  else if(filter==='idea')$('context').append(button('アイデアを書く',()=>start('idea')))
  else if(filter==='books')$('context').append(button('一節を記録する',()=>start('memo')))
  else if(['note','board','article'].includes(filter)){
    $('context').append(button(filter==='article'?'記事を貼り付ける':names[filter]+'を作る',()=>start(filter)))
  }
  if($('byTopic').value)$('context').prepend(element('strong',$('byTopic').value))
  if(stars||$('category').value||$('when').value||$('byTopic').value)$('context').append(button('絞り込みを解除',()=>{resetSearch();drawList()}))
  const firstRun=!tour&&!records.length&&!bin&&!filter
  $('firstRun').hidden=!firstRun
  $('previewBoard').hidden=!firstRun
  $('welcomeHint').hidden=firstRun
  if(firstRun&&!$('coverBoard').dataset.ready){
    const docs=tourEntries(Date.now())
    previewPage($('coverBoard'),docs[0],0,docs)
    $('coverBoard').dataset.ready='true'
  }
  $('empty').hidden=!!found.length||firstRun||(filter==='books'&&!records.some(r=>r.book&&!r.deleted))
  $('empty').textContent=tour&&!records.length?'見本は空です。開き直すと元に戻ります。':bin?'ゴミ箱は空です。':records.length?'条件に合うものはありません。':'「写真を選ぶ」から資料を読み取れます。'
  $('more').hidden=found.length<=limit
  $('list').replaceChildren()
  $('list').classList.toggle('grid',cardView)
  let day
  for(const doc of found.slice(0,limit)){
    const date=localDay(doc.changed)
    if(!cardView&&day!==date&&$('order').value!=='name'){
      day=date
      $('list').append(element('h3',date===localDay(Date.now())?'今日':date.replaceAll('-','/')))
    }
    const row=button('',()=>{
      if(busy)return
      if(batch){
        if(chosen.has(doc.id))chosen.delete(doc.id)
        else chosen.add(doc.id)
        drawList()
      }else if(leave())select(doc.id)
    })
    row.className='row'
    row.dataset.id=doc.id
    row.toggleAttribute('aria-current',batch?chosen.has(doc.id):doc.id===selected)
    const copy=element('span','')
    copy.className='copy'
    const title=element('b',(batch?(chosen.has(doc.id)?'☑ ':'☐ '):'')+(doc.star?'★ ':''))
    const label=element('span','')
    highlight(label,doc.title);title.append(label)
    copy.append(title)
    const body=[doc.body,doc.quote,doc.thought,...(doc.cards||[]).map(c=>c.text)].filter(Boolean).join('　')
    if(body){
      const desc=element('span','')
      desc.className='summary'
      const pos=Math.max(0,body.indexOf($('find').value.trim())-14)
      highlight(desc,body.slice(pos,pos+140));copy.append(desc)
    }
    const time=new Date(doc.changed).toLocaleTimeString('ja-JP',{hour:'2-digit',minute:'2-digit'})
    copy.append(element('small',[time,names[kindOf(doc)],citation(doc)||doc.topic||doc.group].filter(Boolean).join('　')))
    row.append(copy)
    if(doc.image){
      const img=new Image()
      img.alt='';img.loading='lazy';img.src=urlFor(doc)
      row.append(img)
    }else if(doc.pages){
      const thumb=element('canvas','')
      thumb.width=240;thumb.height=149
      thumb.setAttribute('aria-hidden','true')
      previewPage(thumb,doc,0)
      row.append(thumb)
    }
    $('list').append(row)
  }
  $('batch').hidden=!batch
  $('chosen').textContent=chosen.size+' 件を選択中'
  $('batchStar').disabled=$('batchTrash').disabled=!chosen.size
  $('bulk').hidden=bin||batch
  $('toBoard').disabled=!chosen.size||chosen.size>9||records.some(r=>chosen.has(r.id)&&(r.deleted||r.kind==='board'))
}
function select(id){
  if(!selected&&matchMedia('(max-width:860px)').matches)history.pushState({detail:true},'')
  selected=id
  $('home').classList.add('selected')
  $('others').hidden=true
  drawList()
  renderDetail()
  $('detail').scrollTop=0
}
function current(){return records.find(r=>r.id===selected)}
function related(doc){
  return records.filter(r=>!r.deleted&&r.id!==doc.id&&(
    doc.ref===r.id||r.ref===doc.id||r.cards?.some(c=>c.ref===doc.id)||doc.cards?.some(c=>c.ref===r.id)))
}
function renderDetail(){
  const d=current()
  $('reading').hidden=!d
  $('welcome').hidden=!!d
  $('comment').hidden=$('extra').hidden=true
  $('reading').classList.remove('read')
  $('image').replaceChildren()
  $('image').classList.toggle('drawing',!!d?.pages)
  $('connections').replaceChildren()
  if(!d)return
  $('docTitle').textContent=d.title
  $('meta').textContent=[names[kindOf(d)],d.group,localDay(d.changed)].filter(Boolean).join('　')
  $('origins').replaceChildren()
  if(d.book&&!d.deleted)$('origins').append(button(citation(d),()=>showBook(bookKey(d))))
  else if(citation(d))$('origins').append(element('span',citation(d)))
  if(d.topic&&!d.deleted)$('origins').append(button('# '+d.topic,()=>showTheme(d.topic)))
  $('quotation').hidden=!d.quote
  $('quotation').textContent=d.quote||''
  $('ideaTools').hidden=!!d.deleted||!!d.pages||!d.body||d.kind==='idea'
  $('love').textContent=d.star?'★ お気に入り':'☆ お気に入り'
  $('think').hidden=$('love').hidden=$('linkMemo').hidden=!!d.deleted
  $('modify').textContent=d.deleted?'復元':d.pages?'開いて編集':'編集'
  $('trashEntry').textContent=d.deleted?'完全に削除':'ゴミ箱へ'
  $('passage').replaceChildren()
  highlight($('passage'),d.body)
  $('myNote').textContent=d.thought||''
  $('thoughts').hidden=!d.thought
  if(d.image){
    const img=new Image()
    img.alt='元の写真';img.src=urlFor(d)
    const view=button('',()=>showSource(d))
    view.className='openPhoto'
    view.append(img);$('image').append(view)
  }
  if(d.pages){
    const page=element('canvas','')
    page.width=1200;page.height=744
    previewPage(page,d,0)
    const b=button('',()=>d.deleted?showSource(d):edit(structuredClone(d)))
    b.className='openPhoto';b.setAttribute('aria-label','開く')
    b.append(page);$('image').append(b)
    for(const card of d.cards||[]){
      if(!card.ref&&card.text){
        const note=element('p','')
        note.className='stickyText'
        highlight(note,card.text)
        $('passage').append(note)
      }
    }
  }
  const connections=related(d)
  if(connections.length&&!d.deleted){
    $('connections').append(element('h3','関連する記録'))
    for(const r of connections){
      const link=button('',()=>{if(leave())select(r.id)})
      link.append(icon(kindOf(r)),element('span',(d.ref===r.id?'引用元　':'')+r.title))
      $('connections').append(link)
    }
  }
}
function closeDetail(){
  selected=null;$('home').classList.remove('selected');drawList();renderDetail()
}
$('return').onclick=()=>{if(leave()){if(history.state?.detail)history.back();else closeDetail()}}
window.onpopstate=()=>{
  if(draft){
    if(dirty&&!confirm('書きかけの変更を破棄しますか？')){history.pushState({editor:true},'');return}
    closeEditor('')
  }else if(leave())closeDetail()
  else history.pushState({detail:true},'')
}
function resetSearch(){
  activeBook='';filter='';stars=false;batch=false;chosen.clear();limit=50
  $('category').value=$('find').value=$('byTopic').value=$('when').value=''
  $('order').value='new'
}
function search(){
  limit=50
  drawList()
  if(!commentDirty)renderDetail()
}
$('clear').onclick=()=>{resetSearch();search()}
$('stars').onclick=()=>{stars=!stars;search()}
$('grid').onclick=()=>{cardView=!cardView;search()}
$('more').onclick=()=>{limit+=50;drawList()}
for(const id of ['category','order','when','byTopic','find'])$(id).oninput=search
function shelves(){
  $('queries').length=1
  for(const item of prefs.queries||[])$('queries').add(new Option(item.name,item.name))
}
shelves()
$('saveQuery').onclick=()=>{
  const name=prompt('条件の名前')?.trim()
  if(!name)return
  prefs.queries=(prefs.queries||[]).filter(q=>q.name!==name)
  const fields=Object.fromEntries(['find','when','category','order','byTopic'].map(id=>[id,$(id).value]))
  prefs.queries.push({name,fields,stars,filter,activeBook})
  storePrefs();shelves();$('queries').value=name
}
$('queries').onchange=()=>{
  const q=prefs.queries?.find(item=>item.name===$('queries').value)
  if(!q)return
  for(const id of ['find','when','category','order','byTopic'])$(id).value=q.fields[id]||''
  stars=q.stars;filter=q.filter;activeBook=q.activeBook||'';search()
}
$('clearQuery').onclick=()=>{
  if(!$('queries').value)return
  prefs.queries=prefs.queries.filter(item=>item.name!==$('queries').value)
  storePrefs();shelves()
}
async function refresh(){
  if(!db&&!tour)return
  try{
    records=tour?structuredClone([...tour.values()]):await access('readonly',s=>s.getAll())
    records.sort((a,b)=>b.changed-a.changed)
    for(const url of links.values())URL.revokeObjectURL(url)
    links.clear()
    $('titles').replaceChildren()
    for(const title of new Set(bookshelf(records).map(b=>b.title)))$('titles').append(new Option(title,title))
    const old=$('byTopic').value
    $('byTopic').length=1;$('topicsList').replaceChildren()
    const topics=new Set(records.filter(d=>!d.deleted&&d.topic).map(d=>d.topic))
    for(const t of topics){
      $('byTopic').add(new Option(t,t))
      $('topicsList').append(new Option(t,t))
    }
    if(topics.has(old))$('byTopic').value=old
    drawList()
    if(!commentDirty)renderDetail()
  }catch{message('保存した内容を読み込めませんでした。')}
}
// Compare revisions in the same transaction as the write, including deletion.
function update(next,previous){
  if(tour){
    if(next)tour.set(next.id,structuredClone(next))
    else tour.delete(previous.id)
    return Promise.resolve()
  }
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('entries','readwrite')
    const store=tx.objectStore('entries')
    tx.oncomplete=resolve
    tx.onabort=()=>reject(tx.error||Error('conflict'))
    if(!previous.id){store.add(next);return}
    const check=store.get(previous.id)
    check.onsuccess=()=>{
      const current=check.result
      if(!current||current.changed!==previous.changed||current.star!==previous.star){
        tx.abort()
      }else if(next)store.put(next)
      else store.delete(previous.id)
    }
  })
}

let referenceURL
function showSource(src){
  $('readTitle').textContent=src.title
  $('readBody').textContent=src.body
  const host=$('readPages')
  host.replaceChildren()
  if(src.image){
    referenceURL=URL.createObjectURL(src.image)
    const image=new Image()
    image.src=referenceURL
    image.alt='元の書類'
    host.append(image)
  }
  if(src.pages){
    let i=0
    const canvas=element('canvas','')
    canvas.width=2000;canvas.height=1240
    canvas.style.cssText='width:100%;height:auto;cursor:default'
    const next=element('button','')
    function show(){
      previewPage(canvas,src,i)
      next.textContent=(i+1)+' / '+src.pages.length+'　次へ'
    }
    next.onclick=()=>{i=(i+1)%src.pages.length;show()}
    host.append(canvas)
    if(src.pages.length>1)host.append(next)
    show()
  }
  $('reader').showModal()
}
$('dismiss').onclick=()=>$('reader').close()
$('reader').onclose=()=>{
  if(referenceURL)URL.revokeObjectURL(referenceURL)
  $('readPages').replaceChildren()
  $('readBody').textContent=$('readTitle').textContent=''
}

async function changeEntry(patch){
  if(!current()||busy)return
  lock(true)
  try{
    const d=current()
    await update(patch?{...d,...patch,changed:Date.now()}:null,d)
    commentDirty=false
    if(!patch||'deleted' in patch)closeDetail()
    await refresh()
  }catch{message('保存できませんでした。内容を控えて再読み込みしてください。')}
  finally{lock(false)}
}
$('love').onclick=()=>{if(leave())changeEntry({star:!current().star})}
$('think').onclick=()=>{
  if(!commentDirty)$('thought').value=current().thought||''
  $('thoughts').hidden=$('comment').hidden=false
  $('thought').focus()
}
$('thought').oninput=()=>{commentDirty=true}
$('comment').onsubmit=e=>{e.preventDefault();changeEntry({thought:$('thought').value.trim()})}
$('stopThought').onclick=()=>{if(leave())renderDetail()}
$('modify').onclick=()=>{
  if(!leave())return
  if(bin)changeEntry({deleted:false})
  else edit(structuredClone(current()))
}
$('moreDetail').onclick=()=>$('extra').hidden=!$('extra').hidden
$('enlarge').onclick=()=>$('reading').classList.toggle('read')
$('inspire').prepend(icon('idea'))
function selectedPassage(){
  const selection=window.getSelection()
  if(!selection?.rangeCount||selection.isCollapsed)return ''
  return $('passage').contains(selection.getRangeAt(0).commonAncestorContainer)?selection.toString():''
}
$('inspire').onmousedown=e=>e.preventDefault()
$('inspire').onclick=()=>{
  const source=current()
  const selection=selectedPassage()
  if(!source||!leave())return
  edit(ideaFor(source,selection))
  $('body').focus()
}
$('linkMemo').onclick=()=>{
  const d=current()
  if(!leave())return
  edit({kind:'memo',group:d.group,topic:d.topic,book:d.book,author:d.author,page:d.page,ref:d.id,title:'「'+d.title.slice(0,108)+'」のメモ',
    body:'> '+d.body.slice(0,500).replaceAll('\n','\n> ')+'\n\n'})
  dirty=true
  $('body').focus()
}
$('trashEntry').onclick=()=>{
  if(!leave()||!confirm(bin?'完全に削除しますか？ 元には戻せません。':'ゴミ箱に移動しますか？'))return
  changeEntry(bin?null:{deleted:true})
}
$('bulk').onclick=()=>{
  if(!leave())return
  batch=true;$('others').hidden=true;drawList()
}
$('toBoard').onclick=()=>{
  if(!leave())return
  const selectedDocs=new Map(records.map(d=>[d.id,d]))
  const doc=boardFrom([...chosen].map(id=>selectedDocs.get(id)).filter(Boolean))
  if(!doc||doc.cards.length!==chosen.size)return
  edit(doc)
  dirty=true
  $('title').focus()
}
$('done').onclick=()=>{batch=false;chosen.clear();drawList()}
async function applyBatch(trash){
  if(!chosen.size||busy||!leave())return
  if(trash&&!confirm(chosen.size+'件をゴミ箱に移動しますか？'))return
  lock(true)
  try{
    const docs=records.filter(d=>chosen.has(d.id)&&!d.deleted)
    if(tour){
      for(const doc of docs)tour.set(doc.id,{...doc,...(trash?{deleted:true}:{star:true}),changed:Date.now()})
    }else await new Promise((resolve,reject)=>{
      const tx=db.transaction('entries','readwrite')
      tx.oncomplete=resolve
      tx.onabort=reject
      const store=tx.objectStore('entries')
      for(const doc of docs){
        const get=store.get(doc.id)
        get.onsuccess=()=>{
          if(get.result?.changed!==doc.changed||get.result?.star!==doc.star){tx.abort();return}
          store.put({...doc,...(trash?{deleted:true}:{star:true}),changed:Date.now()})
        }
      }
    })
    if(trash&&chosen.has(selected))closeDetail()
    chosen.clear();batch=false
    await refresh()
  }catch{message('一括変更できませんでした。一覧を再読み込みしてください。')}
  finally{lock(false)}
}
$('batchStar').onclick=()=>applyBatch(false)
$('batchTrash').onclick=()=>applyBatch(true)
function lock(flag){
  busy=flag
  for(const id of ['pick','sample','memo','newNote','newBoard','save','quickSave','remove','cancel'])$(id).disabled=flag
  $('fields').inert=flag
  $('home').inert=flag
}
function edit(doc){
  if(!leave())return
  doc.kind=kindOf(doc)
  const kind=doc.kind
  draft=doc
  dirty=false
  $('photo').hidden=kind!=='scan'
  if(doc.image){
    viewing=URL.createObjectURL(doc.image)
    $('preview').src=viewing
  }
  for(const id of fields)$(id).value=doc[id]??''
  $('remove').hidden=!doc.id
  $('templates').hidden=kind!=='memo'
  $('bookFields').hidden=!!doc.pages
  $('inspiration').hidden=!doc.quote
  $('inspiration').textContent=doc.quote||''
  $('heading').textContent=kind==='scan'?'読み取り内容の確認':names[kind]
  $('editLayout').className=kind==='scan'?'scan split':kind
  $('body').scrollTop=0
  $('editor').hidden=false
  $('home').hidden=true
  $('others').hidden=true
  $('desk').hidden=!['board','note'].includes(kind)
  $('quickSave').hidden=$('desk').hidden
  $('bodyLabel').textContent=$('desk').hidden?'本文':'検索用メモ'
  if(kind==='idea')$('bodyLabel').textContent='自分のアイデア'
  $('body').placeholder=kind==='idea'?'この一節から、何を試してみたいですか？':$('desk').hidden?'':'後で探すための言葉や説明'
  $('title').placeholder=['memo','article','idea'].includes(kind)?'省略すると本文の先頭行を使います':'タイトルを入力'
  $('body').rows=kind==='memo'?11:7
  if(!$('desk').hidden)desk.open(doc)
  message('')
  window.scrollTo(0,0)
}
function closeEditor(status){
  draft=null;dirty=false
  desk.close()
  if(viewing)URL.revokeObjectURL(viewing)
  $('preview').removeAttribute('src')
  $('fields').reset()
  $('editor').hidden=true
  $('home').hidden=false
  message(status)
}
function start(kind){
    if(!leave())return
    const doc={kind,group:'未分類',body:'',title:'',topic:$('byTopic').value}
    if(filter==='books'&&kind==='memo'){
      const book=records.find(r=>!r.deleted&&activeBook&&bookKey(r)===activeBook)
      Object.assign(doc,{book:book?.book,author:book?.author,group:'本・資料'})
    }
    if(['note','board'].includes(kind))doc.pages=[{paper:kind==='note'?'rules':'dots',ink:[]}]
    if(kind==='board')doc.cards=[]
    edit(doc)
    $(filter==='books'&&kind==='memo'&&!doc.book?'book':'title').focus()
}
$('newNote').onclick=()=>start('note')
$('newBoard').onclick=()=>start('board')
$('memo').onclick=()=>start('memo')
$('article').onclick=()=>start('article')
function insertText(value){
  const field=$('body')
  field.setRangeText(value,field.selectionStart,field.selectionStart,'end')
  field.focus()
  dirty=true
}
$('meeting').onclick=()=>insertText('議題\n\n決まったこと\n\n次にすること\n')
$('tasks').onclick=()=>insertText('□ \n□ \n□ ')
$('fields').oninput=e=>{if(fields.includes(e.target.id))dirty=true}
window.addEventListener('beforeunload',e=>{
  if(dirty||commentDirty){e.preventDefault();e.returnValue=true}
})
function example(){
  const canvas=document.createElement('canvas')
  canvas.width=980;canvas.height=970
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.fillStyle='#111'
  const lines=['まちの余白','','立ち止まる場所が','あると、通り道は','居場所になる。','','42']
  lines.forEach((line,n)=>{
    ctx.font=(n===0?'bold 72px':'60px')+' sans-serif'
    ctx.fillText(line,84,124+n*120)
  })
  return canvas
}
async function decode(file){
  if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>16*1024*1024)throw Error()
  const bitmap=await createImageBitmap(file)
  const canvas=document.createElement('canvas')
  const ratio=Math.min(1,2100/Math.max(bitmap.width,bitmap.height))
  canvas.width=Math.max(1,Math.round(bitmap.width*ratio))
  canvas.height=Math.max(1,Math.round(bitmap.height*ratio))
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.drawImage(bitmap,0,0,canvas.width,canvas.height)
  bitmap.close()
  return canvas
}
const bytes=encoded=>Uint8Array.from(atob(encoded),v=>v.charCodeAt(0))
async function recognize(canvas){
  // v6 expects data objects when loading dictionaries but language codes on init.
  const setup=`self.addEventListener('message',({data})=>{
    if(data.action==='initialize')data.payload.langs='jpn+eng'
  });\n`
  const workerPath=URL.createObjectURL(new Blob([setup,bytes(resources.worker)],{type:'text/javascript'}))
  let worker,timeout,fail
  const failure=new Promise((_,reject)=>{
    fail=reject
    timeout=setTimeout(()=>reject(Error('OCR timeout')),90000)
  })
  async function scan(){
    const langs=['jpn','eng'].map(code=>({code,data:bytes(resources[code])}))
    worker=await Tesseract.createWorker(langs,1,{workerPath,workerBlobURL:false,cacheMethod:'none',errorHandler:fail})
    await worker.setParameters({tessedit_pageseg_mode:'6'})
    return (await worker.recognize(canvas)).data.text
  }
  try {return await Promise.race([scan(),failure])}
  finally{
    clearTimeout(timeout)
    if(worker)await worker.terminate()
    URL.revokeObjectURL(workerPath)
  }
}
async function read(file){
  if(tour&&file)return
  if(busy||!leave())return
  lock(true)
  message('画像を開いています…')
  try{
    const canvas=file?await decode(file):example()
    const image=await imageOf(canvas)
    if(!image)throw Error()
    message('端末内で文字を読み取っています…')
    let raw=''
    try{raw=await recognize(canvas)}catch{}
    const book=records.find(r=>!r.deleted&&filter==='books'&&activeBook&&bookKey(r)===activeBook)
    edit({...guess(raw),image,group:book?'本・資料':'未分類',topic:$('byTopic').value,book:book?.book,author:book?.author})
    message('')
    if(!raw.trim())message('文字を読み取れませんでした。画像を見ながら入力できます。')
  }catch{message('画像を開けませんでした。16MB以下のJPEG、PNG、WebPを選んでください。')}
  finally{lock(false)}
}
$('pick').onclick=()=>$('file').click()
$('file').onchange=()=>{
  const file=$('file').files[0]
  $('file').value=''
  if(file)read(file)
}
$('sample').onclick=()=>read(null)
$('cancel').onclick=()=>{
  if(!dirty||confirm('保存していない変更を破棄しますか？'))closeEditor('')
}
$('fields').onsubmit=async e=>{
  e.preventDefault()
  if(busy||!draft)return
  const entry={...draft,changed:Date.now(),id:draft.id||crypto.randomUUID()}
  for(const id of fields)entry[id]=$(id).value.trim()
  if(!entry.title && ['memo','article','idea'].includes(entry.kind))entry.title=entry.body.split('\n')[0].slice(0,120)
  if(!entry.book&&(entry.page||entry.author)){
    message('著者やページと一緒に書名を入力してください。')
    $('book').focus()
    return
  }
  if(!entry.title){
    message('タイトルを入力してください。')
    $('title').focus()
    return
  }
  lock(true)
  try{
    await update(entry,draft)
    resetSearch();bin=false
    closeEditor('')
    await refresh()
    select(entry.id)
  }catch(err){
    message(err?.message==='conflict'?'別の画面で変更されました。内容を控えてからページを再読み込みしてください。':'保存できませんでした。ブラウザの保存設定や空き容量を確認してください。')
  }finally{lock(false)}
}
$('remove').onclick=async()=>{
  if(busy||!draft?.id)return
  if(!confirm('この記録をゴミ箱に移動しますか？'))return
  lock(true)
  try{
    await update({...draft,deleted:true,changed:Date.now()},draft)
    closeEditor('');closeDetail();await refresh()
  }catch{message('変更できませんでした。ページを再読み込みしてください。')}
  finally{lock(false)}
}
