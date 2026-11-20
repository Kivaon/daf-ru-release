import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createTapTracker,DOUBLE_TAP_MS,DOUBLE_TAP_PX,isDoubleTap} from '../app/doubleTap.ts';

const tap=(t:number,x=100,y=100)=>({t,x,y});

test('два быстрых касания рядом — двойной тап',()=>{
 assert.ok(isDoubleTap(tap(1000),tap(1000+DOUBLE_TAP_MS)));
 assert.ok(isDoubleTap(tap(1000,100,100),tap(1200,100+DOUBLE_TAP_PX-1,100)));
});

test('медленное, далёкое или первое касание — не двойной тап',()=>{
 assert.ok(!isDoubleTap(null,tap(1000)));
 assert.ok(!isDoubleTap(tap(1000),tap(1000+DOUBLE_TAP_MS+1)));
 assert.ok(!isDoubleTap(tap(1000,100,100),tap(1100,100+DOUBLE_TAP_PX+5,100)));
 assert.ok(!isDoubleTap(tap(1000),tap(900)));
});

test('счётчик: одиночное касание ничего не открывает, второе быстрое открывает, третье снова первое',()=>{
 const tracker=createTapTracker();
 assert.equal(tracker.register(tap(1000)),false);
 assert.equal(tracker.register(tap(1200)),true);
 assert.equal(tracker.register(tap(1300)),false);
 assert.equal(tracker.register(tap(2000)),false);
 assert.equal(tracker.register(tap(2100,400,400)),false);
});
