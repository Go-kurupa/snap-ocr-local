import test from 'node:test'
import assert from 'node:assert/strict'
import {guess,matches} from './model.mjs'
const doc={title:'ご案内',group:'仕事',body:'搬 入 口は北側です。ＡＢＣ'}
for(const [q,ok] of [['搬入口',true],['仕事',true],['北側',true],['abc',true],['ご案内',true],['南側',false],['',true]])test('検索 '+q,()=>assert.equal(matches(doc,q),ok))
test('空白の画像',()=>assert.equal(guess('  ').title,''))
test('改行を保持',()=>assert.equal(guess('件名\n本文').body,'件名\n本文'))
