import test from 'node:test'
import assert from 'node:assert/strict'
import {tourEntries,guess,matches} from './model.mjs'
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

test('見本のボードはすべての資料にリンクし、本文と付箋で検索できる',()=>{
  const docs=tourEntries(1000000)
  const cards=docs[0].cards
  assert.equal(new Set(docs.map(d=>d.id)).size,5)
  assert.deepEqual(cards.filter(c=>c.ref).map(c=>docs.find(d=>d.id===c.ref).kind),['scan','memo','note'])
  assert.equal(docs.filter(d=>matches(d,'搬入口')).length,2)
  assert.ok(matches(docs[0],'守衛室'))
  cards[3].text='書き換え'
  assert.notEqual(tourEntries(1000000)[0].cards[3].text,cards[3].text)
})
