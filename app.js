'use strict'
const $=id=>document.getElementById(id)
const message=text=>{$('state').textContent=text}
let db, draft=null, viewing=null, busy=false
const fields=['title','body','group']
const database=indexedDB.open('snap-ocr-local',1)
database.onupgradeneeded=()=>database.result.createObjectStore('entries',{keyPath:'id'})
database.onsuccess=()=>{db=database.result;refresh()}
database.onerror=()=>message('このブラウザでは保存領域が使えません。通常のウィンドウで開いてください。')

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
function excerpt(doc){
  const q=$('find').value.trim()
  const pos=q?doc.body.indexOf(q):-1
  const summary=element('small',names[kindOf(doc)]+'　')
  if(pos<0) summary.append(doc.body.slice(0,42))
  else summary.append(doc.body.slice(Math.max(0,pos-14),pos),element('mark',q),doc.body.slice(pos+q.length,pos+q.length+24))
  return summary
}
const names={scan:'書類',memo:'メモ',note:'手書きノート',board:'ホワイトボード'}
const icons={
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
let records=[],filter='',stars=false,limit=50,dirty=false
const desk=makeDesk()
for(const option of $('group').options)$('category').add(option.cloneNode(true))
for(const kind of Object.keys(names)){
  $(kind==='scan'?'pick':kind).prepend(icon(kind))
}
function drawList(){
  const found=selectEntries(records,{kind:filter,star:stars,query:$('find').value,
    group:$('category').value,order:$('order').value})
  $('home').classList.toggle('compact',!!records.length)
  $('count').textContent=found.length+'件'
  $('empty').hidden=!!found.length
  $('empty').textContent=records.length?'見つかりませんでした。検索条件を変えてください。':'「見本で試す」から、架空の納品案内を読み取れます。'
  $('more').hidden=found.length<=limit
  $('stars').setAttribute('aria-pressed',stars)
  for(const button of document.querySelectorAll('[data-kind]')){
    button.setAttribute('aria-pressed',button.dataset.kind===filter)
  }
  $('list').replaceChildren()
  for(const doc of found.slice(0,limit)){
    const kind=kindOf(doc)
    const row=element('button','')
    row.className='row'
    const type=element('span','')
    type.className='type '+kind
    type.append(icon(kind))
    type.title=names[kind]
    const copy=element('div','')
    copy.className='copy'
    const summary=excerpt({...doc,body:[doc.body,...(doc.cards||[]).map(c=>c.text)].filter(Boolean).join('　')})
    copy.append(element('b',doc.title),summary)
    const category=element('small',doc.group)
    category.className='category'
    row.append(type,copy,category,element('time',new Date(doc.changed).toLocaleDateString('ja-JP')))
    row.onclick=()=>{if(!busy)edit(structuredClone(doc))}
    const favorite=element('button',doc.star?'★':'☆')
    favorite.className=doc.star?'fav on':'fav'
    favorite.setAttribute('aria-label',doc.title+(doc.star?'をお気に入りから外す':'をお気に入りに追加'))
    favorite.onclick=async()=>{
      if(busy)return
      favorite.disabled=true
      try{
        await update({...doc,star:!doc.star},doc)
        doc.star=!doc.star
        drawList()
      }catch{message('変更できませんでした。ページを再読み込みしてください。')}
      finally{favorite.disabled=false}
    }
    const item=element('div','')
    item.className='record'
    item.append(row,favorite)
    $('list').append(item)
  }
}
function search(){
  limit=50
  drawList()
}
for(const b of document.querySelectorAll('[data-kind]'))b.onclick=()=>{filter=b.dataset.kind;search()}
$('stars').onclick=()=>{stars=!stars;search()}
$('more').onclick=()=>{limit+=50;drawList()}
$('category').onchange=$('order').onchange=$('find').oninput=search

async function refresh(){
  if(!db)return
  try{
    records=await access('readonly',s=>s.getAll())
    records.sort((a,b)=>b.changed-a.changed)
    drawList()
  }catch{message('保存した内容を読み込めませんでした。')}
}

// Compare revisions in the same transaction as the write, including deletion.
function update(next,previous){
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
      paint(canvas.getContext('2d'),src.pages[i])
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

function lock(flag){
  busy=flag
  for(const id of ['pick','sample','memo','note','board','save','quickSave','remove','cancel'])$(id).disabled=flag
  $('fields').inert=flag
}
function edit(doc){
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
  $('heading').textContent=kind==='scan'?'読み取り内容の確認':names[kind]
  $('editLayout').className=kind==='scan'?'scan split':kind
  $('body').scrollTop=0
  $('editor').hidden=false
  $('archive').hidden=$('home').hidden=true
  $('desk').hidden=!['board','note'].includes(kind)
  $('quickSave').hidden=$('desk').hidden
  $('bodyLabel').textContent=$('desk').hidden?'本文':'検索用メモ'
  $('body').placeholder=$('desk').hidden?'':'後で探すための言葉や説明'
  $('title').placeholder=kind==='memo'?'省略すると本文の先頭行を使います':'タイトルを入力'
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
  $('archive').hidden=$('home').hidden=false
  message(status)
}
for(const kind of ['board','note','memo']){
  $(kind).onclick=()=>{
    const doc={kind,group:'未分類',body:'',title:''}
    if(kind!=='memo')doc.pages=[{paper:kind==='note'?'rules':'dots',ink:[]}]
    if(kind==='board')doc.cards=[]
    edit(doc)
    $('title').focus()
  }
}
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
  if(dirty){e.preventDefault();e.returnValue=true}
})
function example(){
  const canvas=document.createElement('canvas')
  canvas.width=980;canvas.height=970
  const ctx=canvas.getContext('2d')
  ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.fillStyle='#111'
  const lines=['年末の納品について','','年内の最終受付は','12月25日 15時です。','','北側の搬入口まで','お持ちください。']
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
  if(busy)return
  lock(true)
  message('画像を開いています…')
  try{
    const canvas=file?await decode(file):example()
    const image=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.93))
    if(!image)throw Error()
    message('端末内で文字を読み取っています…')
    let raw=''
    try{raw=await recognize(canvas)}catch{}
    edit({...guess(raw),image,group:'未分類'})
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
  if(!entry.title && entry.kind==='memo')entry.title=entry.body.split('\n')[0].slice(0,120)
  if(!entry.title){
    message('タイトルを入力してください。')
    $('title').focus()
    return
  }
  lock(true)
  try{
    await update(entry,draft)
    $('find').value=$('category').value=filter=''
    $('order').value='new'
    stars=false;limit=50
    closeEditor('このブラウザに保存しました。')
    await refresh()
  }catch(err){
    message(err?.message==='conflict'?'別の画面で変更されました。内容を控えてからページを再読み込みしてください。':'保存できませんでした。ブラウザの保存設定や空き容量を確認してください。')
  }finally{lock(false)}
}
$('remove').onclick=async()=>{
  if(busy||!draft?.id)return
  const linked=records.filter(d=>d.cards?.some(c=>c.ref===draft.id)).length
  const note=linked?'参照中のボード（'+linked+'件）からも内容が見えなくなります。':''
  if(!confirm('「'+draft.title+'」を削除しますか？ '+note+'元には戻せません。'))return
  lock(true)
  try{
    await update(null,draft)
    closeEditor('削除しました。')
    await refresh()
  }catch{message('削除できませんでした。ページを再読み込みしてください。')}
  finally{lock(false)}
}
