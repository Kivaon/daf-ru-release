import {test} from 'node:test';
import assert from 'node:assert/strict';
import {isOnlyWordUnderPointer} from '../app/selectionGuard.ts';

const word=[{left:100,right:140,top:50,bottom:70}];

test('нет выделения — можно открывать карточку',()=>{
 assert.ok(isOnlyWordUnderPointer('',[],{x:120,y:60},'מעשר'));
 assert.ok(isOnlyWordUnderPointer('  ',[],{x:120,y:60},'מעשר'));
});

test('Mac: правый клик выделил слово под курсором — это не повод оставлять меню браузера',()=>{
 assert.ok(isOnlyWordUnderPointer('מַעְשַׂר',word,{x:120,y:60},'מעשר'));
 assert.ok(isOnlyWordUnderPointer('מעשר',word,{x:120,y:60},'מעשר'));
});

test('выделена фраза из нескольких слов — меню браузера остаётся',()=>{
 assert.ok(!isOnlyWordUnderPointer('מעשר בהמה נוהג',word,{x:120,y:60},'מעשר'));
 assert.ok(!isOnlyWordUnderPointer('מעשר\nבהמה',word,{x:120,y:60},'מעשר'));
});

test('выделено другое слово, не под курсором — меню остаётся',()=>{
 assert.ok(!isOnlyWordUnderPointer('בהמה',[{left:300,right:340,top:50,bottom:70}],{x:120,y:60},'מעשר'));
});

test('слово под курсором, даже если прямоугольники не вернулись, сверяется по буквам',()=>{
 assert.ok(isOnlyWordUnderPointer('בהמה',[],{x:120,y:60},'בְּהֵמָה'));
});
