import {test,mock} from 'node:test';
import assert from 'node:assert/strict';
import {createOpenGate,OPEN_DELAY_MS} from '../app/openGate.ts';

test('одиночный клик открывает карточку только через задержку',()=>{
 mock.timers.enable({apis:['setTimeout']});
 try{
  let opened=0; const gate=createOpenGate();
  gate.click(()=>{opened++;});
  assert.equal(opened,0); assert.ok(gate.pending);
  mock.timers.tick(OPEN_DELAY_MS-1); assert.equal(opened,0);
  mock.timers.tick(1); assert.equal(opened,1); assert.ok(!gate.pending);
 } finally { mock.timers.reset(); }
});

test('второй клик за время ожидания отменяет открытие (двойной клик)',()=>{
 mock.timers.enable({apis:['setTimeout']});
 try{
  let opened=0; const gate=createOpenGate();
  gate.click(()=>{opened++;}); mock.timers.tick(100); gate.click(()=>{opened++;});
  mock.timers.tick(1000); assert.equal(opened,0); assert.ok(!gate.pending);
  gate.click(()=>{opened++;}); mock.timers.tick(OPEN_DELAY_MS); assert.equal(opened,1);
 } finally { mock.timers.reset(); }
});

test('выделение в момент клика или к моменту срабатывания блокирует открытие',()=>{
 mock.timers.enable({apis:['setTimeout']});
 try{
  let opened=0, selected=true; const gate=createOpenGate();
  gate.click(()=>{opened++;},()=>selected);
  assert.ok(!gate.pending); mock.timers.tick(1000); assert.equal(opened,0);
  selected=false; gate.click(()=>{opened++;},()=>selected); selected=true; mock.timers.tick(OPEN_DELAY_MS);
  assert.equal(opened,0);
  selected=false; gate.click(()=>{opened++;},()=>selected); mock.timers.tick(OPEN_DELAY_MS); assert.equal(opened,1);
 } finally { mock.timers.reset(); }
});

test('cancel снимает ожидающее открытие',()=>{
 mock.timers.enable({apis:['setTimeout']});
 try{
  let opened=0; const gate=createOpenGate();
  gate.click(()=>{opened++;}); gate.cancel(); mock.timers.tick(1000); assert.equal(opened,0);
 } finally { mock.timers.reset(); }
});
