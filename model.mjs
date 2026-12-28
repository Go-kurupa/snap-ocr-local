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
  const parts=[doc.title,doc.body,doc.group,doc.topic,doc.thought,...(doc.cards||[]).map(c=>c.text)]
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

// A board refers to the same records shown in the library.
export function tourEntries(now){
  const topic='冬の展示会'
  const line=(points,color='#145549')=>({points,color,width:4})
  const arrow=points=>line(points,'#cf4b23')
  const note={paper:'dots',ink:[
    line([[138,221],[424,221],[424,81],[801,81],[801,244],[589,244],[589,362],[824,362],[824,469],[138,469],[138,221]]),
    line([[226,222],[226,324],[306,324],[306,222]]),
    arrow([[203,389],[515,389],[515,161],[666,161]]),arrow([[626,125],[666,161],[629,192]])
  ]}
  const board={paper:'dots',ink:[
    arrow([[183,222],[188,249],[197,267],[219,280],[254,285],[375,285],[412,291],[441,310],[458,352]]),
    arrow([[435,332],[458,352],[469,323]]),
    arrow([[634,432],[758,432],[800,426],[826,405],[839,380],[845,238]]),
    arrow([[819,265],[845,238],[866,266]])
  ]}
  return [
    {kind:'board',id:'board',title:'冬の展示会　搬入の準備',pages:[board],cards:[
      {ref:'notice',x:40,y:36},{ref:'list',x:368,y:36},{ref:'map',x:696,y:36},
      {text:'前日までに\n守衛室に車両番号を伝える',x:352,y:388}]},
    {kind:'note',id:'map',title:'会場の見取り図',pages:[note],body:'北側から入って、展示室へ。'},
    {kind:'article',id:'article',title:'会場の利用案内',body:'展示ホールへは北側からお入りください。\n受付は午前9時からです。'},
    {kind:'memo',id:'list',title:'搬入前に確認すること',body:'搬入口の鍵を借りる。\n台車を2台予約する。\n\n当日、受付で入館証を受け取る。'},
    {kind:'scan',id:'notice',title:'年末の納品について',body:'年末の納品について\n\n年内の最終受付は\n12月25日 15時です。\n\n北側の搬入口まで\nお持ちください。',thought:'当日の連絡は受付に。',star:true}
  ].map((doc,i)=>({changed:now-60000*i,topic,body:'',group:'仕事',...doc}))
}
