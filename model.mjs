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
