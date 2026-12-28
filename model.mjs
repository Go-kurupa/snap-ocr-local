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
  const q=normalize(query)
  if(!q)return true
  return [doc.title,doc.body,doc.group].some(v=>normalize(v).includes(q))
}
