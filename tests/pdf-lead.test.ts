import {test} from 'node:test';
import assert from 'node:assert/strict';
import {belowFirstLine,ownOpening,stripStrayLead} from '../app/pdfLead.ts';

const box=(left:number,top:number,width:number,height:number)=>({left,top,width,height});

test('Бехорот 53а: крупное «מעשר» на первой строке справа от «בהמה» — собственное слово реплики',()=>{
 const first=box(526.7,165.1,31.5,21.5), display=box(583,164,50,24);
 assert.ok(ownOpening(display,first,1.5));
 assert.ok(!belowFirstLine(display,first));
});

test('Бехорот 53а: метка «מתני׳» внизу страницы (T355) не может быть началом реплики и не «собственная»',()=>{
 const first=box(526.7,165.1,31.5,21.5), sign=box(517,355,39,21.5);
 assert.ok(belowFirstLine(sign,first));
 assert.ok(!ownOpening(sign,first,1.5));
});

test('слово дибура Раши в правой колонке на другой строке не считается собственным',()=>{
 const first=box(526.7,165.1,31.5,21.5);
 assert.ok(!ownOpening(box(635,131,40,17),first,1.5));
 assert.ok(!ownOpening(box(785,77,40,22),first,1.5));
});

const w=(word:string,top:number,height=22)=>({word,top,height});

test('Бехорот 53а: чужие «מעשר» и «גמ׳» над мишной отбрасываются, строка мишны остаётся',()=>{
 const block=[w('מעשר',77),w('גמ׳',110),w('בהמה',165),w('נוהג',165),w('בארץ',165),w('ובחוצה',165),w('לארץ',165),w('בפני',187)];
 assert.deepEqual(stripStrayLead(block).map(x=>x.word),['בהמה','נוהג','בארץ','ובחוצה','לארץ','בפני']);
});

test('обычный блок без разрывов не меняется',()=>{
 const block=[w('אחד',100),w('שני',100),w('שלישי',122),w('רביעי',122),w('חמישי',144)];
 assert.equal(stripStrayLead(block),block);
});

test('отрезаются только первые три слова, разрыв глубже в блоке не трогается',()=>{
 const block=[w('א',100),w('ב',100),w('ג',100),w('ד',100),w('ה',300),w('ו',300)];
 assert.equal(stripStrayLead(block),block);
});

test('короткие блоки не ломаются',()=>{
 const one=[w('א',100)];
 assert.equal(stripStrayLead(one),one);
 assert.deepEqual(stripStrayLead([]),[]);
});
