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
  const summary=element('small',doc.group+'　')
  if(pos<0) summary.append(doc.body.slice(0,42))
  else summary.append(doc.body.slice(Math.max(0,pos-14),pos),element('mark',q),doc.body.slice(pos+q.length,pos+q.length+24))
  return summary
}
async function refresh(){
  if(!db)return
  try {
    const all=await access('readonly',s=>s.getAll())
    all.sort((a,b)=>b.changed-a.changed)
    const found=all.filter(d=>matches(d,$('find').value))
    $('count').textContent=found.length+'件'
    $('empty').hidden=!!found.length
    $('empty').textContent=all.length?'見つかりませんでした。検索条件を変えてください。':'「見本で試す」から、架空の書類を読み取れます。'
    $('list').replaceChildren()
    for(const doc of found){
      const row=element('button','')
      row.className='row'
      const copy=element('div','')
      copy.className='copy'
      copy.append(element('b',doc.title),excerpt(doc))
      row.append(copy,element('span','開く'))
      row.onclick=()=>{if(!busy)edit(doc)}
      $('list').append(row)
    }
  } catch { message('保存した内容を読み込めませんでした。') }
}
function lock(flag){
  busy=flag
  for(const id of ['pick','sample','save','remove','cancel'])$(id).disabled=flag
}
function edit(doc){
  draft=doc
  viewing=URL.createObjectURL(doc.image)
  $('preview').src=viewing
  for(const id of fields)$(id).value=doc[id]??''
  $('remove').hidden=!doc.id
  $('body').scrollTop=0
  $('editor').hidden=false
  $('archive').hidden=$('home').hidden=true
  message('')
  window.scrollTo(0,0)
}
function closeEditor(status){
  draft=null
  URL.revokeObjectURL(viewing)
  $('preview').removeAttribute('src')
  $('fields').reset()
  $('editor').hidden=true
  $('archive').hidden=$('home').hidden=false
  message(status)
}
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
$('cancel').onclick=()=>closeEditor('')
$('find').oninput=refresh
$('fields').onsubmit=async e=>{
  e.preventDefault()
  if(busy||!draft)return
  const entry={...draft,changed:Date.now(),id:draft.id||crypto.randomUUID()}
  for(const id of fields)entry[id]=$(id).value.trim()
  if(!entry.title){message('タイトルを入力してください。');$('title').focus();return}

  lock(true)
  try{
    await access('readwrite',s=>s.put(entry))
    $('find').value=''
    closeEditor('このブラウザに保存しました。')
    await refresh()
  }catch{message('保存できませんでした。ブラウザの保存設定や空き容量を確認してください。')}
  finally{lock(false)}
}
$('remove').onclick=async()=>{
  if(busy||!draft?.id||!confirm('この画像と記録を削除しますか？ 元には戻せません。'))return
  lock(true)
  try{
    await access('readwrite',s=>s.delete(draft.id))
    closeEditor('削除しました。')
    await refresh()
  }catch{message('削除できませんでした。')}
  finally{lock(false)}
}
