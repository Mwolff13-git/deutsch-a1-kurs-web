import test from 'node:test';
import assert from 'node:assert/strict';
import {setClockAngle} from '../uhr/modules/free-clock-model.js';
import {readClockJSON} from '../uhr/modules/clock-fetch.js';

test('hour hand drags follow the displayed minute offset; taps keep numeral selection',()=>{
 assert.deepEqual(setClockAngle(8,45,'hour',262.5),{hour:8,minute:45});
 assert.deepEqual(setClockAngle(8,45,'hour',292.5),{hour:9,minute:45});
 // Keep established chosen AM/PM half; dial wraps within that half.
 assert.deepEqual(setClockAngle(23,45,'hour',22.5),{hour:12,minute:45});
 assert.deepEqual(setClockAngle(11,59,'hour',359.5),{hour:11,minute:59});
 assert.deepEqual(setClockAngle(8,45,'hour',270,{tap:true}),{hour:9,minute:45});
 assert.deepEqual(setClockAngle(8,45,'minute',90),{hour:8,minute:15});
});
test('clock timeout bounds both fetch and body; retry and parent cancellation are independent',async()=>{
 let firstSignal;
 await assert.rejects(readClockJSON('local',{timeoutMs:10,fetcher:(_,{signal})=>{firstSignal=signal;return new Promise(()=>{});}}),/timed out/);
 assert.equal(firstSignal.aborted,true);
 await assert.rejects(readClockJSON('local',{timeoutMs:10,fetcher:async()=>({ok:true,json:()=>new Promise(()=>{})})}),/timed out/);
 assert.deepEqual(await readClockJSON('local',{timeoutMs:100,fetcher:async()=>({ok:true,json:async()=>({ok:true})})}),{ok:true});
 const parent=new AbortController();let request;
 const pending=readClockJSON('local',{signal:parent.signal,timeoutMs:2000,fetcher:(_,{signal})=>{request=signal;return new Promise(()=>{});}});
 await Promise.resolve();parent.abort();
 await assert.rejects(pending,/cancelled/);assert.equal(request.aborted,true);
 let calls=0;
 await assert.rejects(readClockJSON('local',{signal:parent.signal,fetcher:()=>{calls++;}}),/cancelled/);
 assert.equal(calls,0);
});
