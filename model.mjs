export function normalize(value) {
  return String(value).normalize('NFKC').replace(/\s/g,'').toLowerCase()
}

export function guess(raw) {
  // OCR sometimes adds word breaks inside Japanese words. Keep Latin word boundaries.
  raw=raw.replace(/([\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー])[ \t]+(?=[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー。、])/gu,'$1')
  const lines=raw.normalize('NFKC').split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
  const title=(lines.find(s=>!/^領\s*収\s*書$/.test(s))||'').slice(0,120)
  return {title,body:raw.slice(0,50000)}
}

export function matches(doc,query) {
  if(!query.trim())return true
  const fold=v=>normalize(v).replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96))
  const parts=[doc.title,doc.body,doc.group,doc.topic,doc.book,doc.author,doc.page,doc.quote,doc.thought,...(doc.cards||[]).map(c=>c.text)]
    .filter(Boolean).map(fold)
  return query.trim().split(/\s+/).every(q=>parts.some(v=>v.includes(fold(q))))
}

export function kindOf(record) {
  return record.kind || 'scan'
}

export function selectEntries(records,{kind='',query='',group='',star=false,order='new'}) {
  const result=records.filter(item=>
    (!kind || kindOf(item)===kind) && (!star || item.star) &&
    (!group || item.group===group) && matches(item,query))
  return result.sort((a,b)=>order==='name' ? a.title.localeCompare(b.title,'ja')
    : order==='old' ? a.changed-b.changed : b.changed-a.changed)
}

// Coordinates are in a 1000 × 620 drawing area. Cards are 264 × 166.
export function cardPosition(x,y) {
  return {x:Math.min(736,Math.max(0,x)),y:Math.min(454,Math.max(0,y))}
}

export function touching(points,[x,y]) {
  return points.some(([ax,ay],i)=>{
    const [bx,by]=points[i+1]||points[i]
    const dx=bx-ax,dy=by-ay
    const t=Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy||1)))
    return Math.hypot(ax+t*dx-x,ay+t*dy-y)<=12
  })
}

// A book can have many excerpts and ideas. Never infer a book from old topic labels.
export function bookKey(doc){
  return doc.book?JSON.stringify([doc.book,doc.author||'']):''
}
export function bookshelf(items){
  const books=new Map()
  for(const d of items){
    const key=bookKey(d)
    if(!key||d.deleted)continue
    if(!books.has(key))books.set(key,{key,title:d.book,author:d.author,count:0})
    books.get(key).count++
  }
  return [...books.values()]
}
export function citation(doc){
  return [doc.book&&'『'+doc.book+'』',doc.author,doc.page&&(/^\d+$/.test(doc.page)?'p. '+doc.page:doc.page)].filter(Boolean).join('　')
}
export function ideaFor(source,selection=''){
  return {kind:'idea',title:'',body:'',ref:source.id,topic:source.topic||'',
    group:source.group,book:source.book||'',author:source.author||'',page:source.page||'',
    quote:(selection.trim()||source.body).slice(0,500)}
}
export function boardFrom(items){
  if(!items.length||items.length>9||items.some(d=>!d.id||d.deleted||d.kind==='board'))return null
  const common=items[0].topic
  const topic=common&&items.every(d=>d.topic===common)?common:''
  return {kind:'board',title:topic,topic,group:'未分類',body:'',pages:[{paper:'dots',ink:[]}],
    cards:items.map((d,i)=>({ref:d.id,x:40+(i%3)*328,y:36+Math.floor(i/3)*192}))}
}
export function tourEntries(now){
  const topic='まちの居場所'
  const line=(points,color='#185849')=>({points,color,width:4})
  const arrow=points=>line(points,'#cf4b23')
  const sketch={paper:'dots',ink:[
    line([[120,220],[360,63],[644,63],[894,220],[120,220],[120,242],[894,242],[894,220]]),
    line([[201,242],[201,548],[240,548],[240,242]]),line([[756,242],[756,548],[797,548],[797,242]]),
    line([[240,433],[756,433],[756,460],[240,460],[240,433]]),
    line([[278,431],[278,309],[315,309],[315,431],[315,286],[356,286],[356,431],[356,322],[393,322],[393,431]]),
    line([[395,312],[431,298],[474,418],[439,430],[395,312]]),
    arrow([[677,296],[665,321],[628,348],[511,364]]),arrow([[541,341],[511,364],[545,375]])
  ]}
  const board={paper:'dots',ink:[
    arrow([[166,216],[169,256],[186,286],[237,309],[329,313],[368,308]]),arrow([[343,294],[368,308],[350,329]]),
    arrow([[819,216],[816,246],[798,281],[763,302],[650,308]]),arrow([[673,286],[650,308],[675,326]]),
    line([[501,409],[501,451],[526,477],[640,489]]),line([[618,470],[640,489],[614,502]])
  ]}
  const passage={kind:'scan',id:'excerpt',title:'立ち止まれる場所',book:'まちの余白',author:'青葉 澪',page:'42',
    body:'立ち止まる場所があると、\n通り道は居場所になる。',thought:'雨がやむまでの数分も、まちで過ごす時間だ。',star:true,group:'本・資料',topic}
  return [
    {kind:'board',id:'board',title:'雨宿りの本棚',pages:[board],cards:[
      {ref:'excerpt',x:36,y:32},{ref:'article',x:693,y:32},{ref:'idea',x:372,y:228},
      {ref:'sketch',x:656,y:422},{text:'試すこと\nまずは一冊、軒先へ。\nしおりに感想を書けるように。',x:54,y:407}]},
    passage,
    {kind:'article',id:'article',title:'雨の日の商店街',body:'軒先で雨宿りをする人が、\n店主と話し始めた。\n屋根の下に小さな輪ができた。'},
    {...ideaFor(passage),id:'idea',title:'一冊だけの図書館',body:'雨の日だけ軒先に本を置く。\n待つ時間が読書に変わる。'},
    {kind:'note',id:'sketch',title:'軒先のスケッチ',pages:[sketch],body:'雨にぬれない高さに棚をつける。'},
    {kind:'memo',id:'memo',title:'次に聞きたいこと',body:'近所の人なら、どんな一冊を置くだろう。'},
    {kind:'memo',id:'second',title:'しおりを回す',book:'紙と対話',author:'森野 文',page:'18',topic:'読書会',body:'次の読者に、一行だけ手紙を書く。'}
  ].map((doc,i)=>({changed:now-i*60000,topic,body:'',group:'本・資料',...doc}))
}
