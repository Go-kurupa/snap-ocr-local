import test from 'node:test'
import assert from 'node:assert/strict'
import {boardFrom,bookshelf,bookKey,citation,ideaFor,tourEntries,guess,matches} from './model.mjs'
const doc={title:'ご案内',group:'仕事',body:'搬 入 口は北側です。ＡＢＣ'}
for(const [q,ok] of [['搬入口',true],['仕事',true],['北側',true],['abc',true],['ご案内',true],['南側',false],['',true]])test('検索 '+q,()=>assert.equal(matches(doc,q),ok))
test('空白の画像',()=>assert.equal(guess('  ').title,''))
test('改行を保持',()=>assert.equal(guess('件名\n本文').body,'件名\n本文'))

import {selectEntries, kindOf, cardPosition, touching} from './model.mjs'
const book=[
 {...doc,id:'1',changed:3},
 {kind:'memo',title:'朝礼',group:'仕事',body:'搬入口の鍵',changed:4,star:true},
 {kind:'board',title:'配置',group:'仕事',body:'',cards:[{text:'台車を用意'}, {ref:'1'}],changed:5},
 {kind:'note',title:'下見',body:'',group:'暮らし',changed:1}
]
test('旧版の書類を引き継ぐ',()=>assert.equal(kindOf(book[0]),'scan'))
test('お気に入りと分類を組み合わせる',()=>{
 assert.deepEqual(selectEntries(book,{group:'仕事',star:true}),[book[1]])
 assert.deepEqual(selectEntries(book,{kind:'memo',query:'搬入口'}),[book[1]])
})
test('付箋も検索する',()=>assert.deepEqual(selectEntries(book,{query:'台 車'}),[book[2]]))
test('古い順にしても元の配列は変えない',()=>{
 assert.equal(selectEntries(book,{order:'old'})[0],book[3])
 assert.equal(selectEntries(book,{})[0],book[2])
 assert.equal(book[0].id,'1')
})
test('書類番号にかかわらず本文を探す',()=>assert.equal(selectEntries(book,{query:'搬入口'}).length,2))
test('ボードの外へはみ出さない',()=>{
 assert.deepEqual(cardPosition(-2,3000),{x:0,y:454})
 assert.deepEqual(cardPosition(2000,-3),{x:736,y:0})
})
test('消しゴムは点の間を通っても線を消す',()=>{
 assert.ok(touching([[0,0],[100,0]],[50,5]))
 assert.ok(!touching([[0,0],[100,0]],[150,0]))
 assert.ok(touching([[5,5]],[6,7]))
})

test('読みと複数の語で横断検索',()=>{
 assert.ok(matches({title:'カメラ',body:'設定の記録'},'かめら 記録'))
 assert.ok(!matches({title:'カメラ',body:'設定の記録'},'かめら 旅行'))
 assert.ok(matches({topic:'写真術',thought:'光の向き'},'写真 光'))
})

test('書名と著者でまとめ、削除済みと旧テーマを本棚に加えない',()=>{
  const a={book:'本',author:'甲'}
  assert.deepEqual(bookshelf([a,a,{...a,author:'乙'},{...a,deleted:true},{topic:'本'}]).map(x=>x.count),[2,1])
  assert.notEqual(bookKey({book:'a/b'}),bookKey({book:'a',author:'b'}))
})
test('引用と考えを分け、書名、著者、ページ、テーマ、元の記録を引き継ぐ',()=>{
  const a={id:'a',book:'本',author:'甲',page:'42',topic:'窓',body:'前後の文章'}
  const idea=ideaFor(a,'選択範囲')
  assert.equal(idea.body,'')
  assert.equal(idea.quote,'選択範囲')
  assert.equal(idea.ref,'a')
  assert.equal(idea.topic,a.topic)
  assert.equal(citation(idea),'『本』　甲　p. 42')
  assert.ok(matches(idea,'本 甲 ４２ 選択'))
  assert.equal(ideaFor({...a,body:'あ'.repeat(600)}).quote.length,500)
})
test('見本は書籍から記事、発想、手書きにたどれる',()=>{
  const docs=tourEntries(100000)
  assert.equal(new Set(docs.map(d=>d.id)).size,docs.length)
  assert.deepEqual(docs[0].cards.filter(c=>c.ref).map(c=>docs.find(d=>d.id===c.ref).kind),['scan','article','idea','note'])
  assert.equal(docs.filter(d=>matches(d,'通り道')).length,2)
  assert.equal(bookshelf(docs).length,2)
  assert.ok(matches(docs[0],'しおり'))
})

test('選んだ資料の並びと共通テーマを保ち、異なるテーマを混ぜた時は空にする',()=>{
 const docs=tourEntries(1).slice(1)
 const b=boardFrom(docs.slice(0,3))
 assert.equal(b.topic,'まちの居場所')
 assert.deepEqual(b.cards.map(c=>c.ref),['excerpt','article','idea'])
 assert.equal(boardFrom(docs).topic,'')
 assert.equal(boardFrom([{id:'x',deleted:true}]),null)
 assert.equal(boardFrom([b]),null)
})
test('9件まで重ならずに配置でき、空と10件以上は追加しない',()=>{
 const items=Array.from({length:10},(_,id)=>({id:String(id)}))
 assert.equal(boardFrom([]),null)
 assert.equal(boardFrom(items),null)
 const cards=boardFrom(items.slice(0,9)).cards
 for(const c of cards){
   assert.deepEqual(cardPosition(c.x,c.y),{x:c.x,y:c.y})
   assert.ok(cards.every(v=>v===c||Math.abs(v.x-c.x)>=264||Math.abs(v.y-c.y)>=166))
 }
})
