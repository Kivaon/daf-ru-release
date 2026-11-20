import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_DICT,DICT_KEY,DICT_OPTIONS,loadDict,normalizeDict,saveDict} from '../app/dictSettings.ts';

test('по умолчанию клик двумя пальцами (первым слева), три способа на выбор',()=>{
 assert.deepEqual(DEFAULT_DICT,{open:'twoFinger'});
 assert.deepEqual(DICT_OPTIONS.map(o=>o.value),['twoFinger','click','double']);
 assert.deepEqual(normalizeDict(undefined),DEFAULT_DICT);
 assert.deepEqual(loadDict(null),DEFAULT_DICT);
});

test('повреждённые, неполные и старые данные заменяются значением по умолчанию',()=>{
 assert.deepEqual(normalizeDict('x'),DEFAULT_DICT);
 assert.deepEqual(normalizeDict([true]),DEFAULT_DICT);
 assert.deepEqual(normalizeDict({open:'triple'}),DEFAULT_DICT);
 assert.deepEqual(normalizeDict({open:1}),DEFAULT_DICT);
 assert.deepEqual(normalizeDict({single:false,double:true,twoFinger:true}),DEFAULT_DICT);
 assert.deepEqual(loadDict({getItem:()=>'{плохой json'}),DEFAULT_DICT);
 assert.deepEqual(loadDict({getItem:()=>{throw new Error('нет доступа');}}),DEFAULT_DICT);
});

test('допустимые значения сохраняются как есть',()=>{
 for(const open of ['click','double','twoFinger'] as const) assert.deepEqual(normalizeDict({open}),{open});
});

test('сохранение и чтение возвращают то же',()=>{
 const store=new Map<string,string>();
 const storage={getItem:(k:string)=>store.get(k)??null,setItem:(k:string,v:string)=>{store.set(k,v);}};
 saveDict(storage,{open:'twoFinger'});
 assert.ok(store.has(DICT_KEY));
 assert.deepEqual(loadDict(storage),{open:'twoFinger'});
 saveDict({setItem:()=>{throw new Error('полно');}},DEFAULT_DICT);
});
