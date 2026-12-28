import {readFileSync as read, writeFileSync, mkdirSync} from 'node:fs'
import {createHash} from 'node:crypto'
const text = path => read(path,'utf8')
const dep = path => text('node_modules/'+path)
const base64 = path => read('node_modules/'+path).toString('base64')
const worker = dep('tesseract.js-core/tesseract-core-lstm.wasm.js')+'\n;self.TesseractCore=TesseractCore;\n'+dep('tesseract.js/dist/worker.min.js')
const resources = {
  worker: Buffer.from(worker).toString('base64'),
  jpn: base64('@tesseract.js-data/jpn/4.0.0_best_int/jpn.traineddata.gz'),
  eng: base64('@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz')
}
const script = [dep('tesseract.js/dist/tesseract.min.js'), 'const resources='+JSON.stringify(resources),
 text('model.mjs').replaceAll('export function','function'),text('desk.js'),text('app.js')].join('\n;\n')
if (/<\\?\/script/i.test(script)) throw Error('Invalid embedded script')
const hash=createHash('sha256').update(script).digest('base64')
const output=text('template.html').replace('SCRIPT_HASH',hash).replace('/* CODE */',()=>script)
mkdirSync('dist',{recursive:true})
writeFileSync('dist/index.html',output)
console.log('作成しました: dist/index.html')
