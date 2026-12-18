import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createWindowState,windowTransition} from '../src/shell/window-state.js';
const act=(state,type,id)=>windowTransition(state,{type,id});
test('open and refocus same app without a duplicate',()=>{let s=act(createWindowState(),'open','notes');s=act(s,'open','calculator');s=act(s,'open','notes');assert.equal(s.windows.length,2);assert.equal(s.activeId,'notes');assert.ok(s.windows.find(w=>w.id==='notes').layer>s.windows.find(w=>w.id==='calculator').layer);});
test('minimize retains window and focuses previous visible one',()=>{let s=act(createWindowState(),'open','notes');s=act(s,'open','calendar');s=act(s,'minimize','calendar');assert.equal(s.windows.length,2);assert.equal(s.activeId,'notes');assert.equal(s.windows.find(w=>w.id==='calendar').hidden,true);s=act(s,'focus','calendar');assert.equal(s.windows.find(w=>w.id==='calendar').hidden,false);});
test('close removes window and chooses top remaining visible window',()=>{let s=act(createWindowState(),'open','notes');s=act(s,'open','calendar');s=act(s,'close','calendar');assert.equal(s.windows.length,1);assert.equal(s.activeId,'notes');s=act(s,'close','notes');assert.deepEqual(s.windows,[]);assert.equal(s.activeId,null);});
test('home hides every window without disposal and can restore',()=>{let s=act(createWindowState(),'open','notes');s=act(s,'open','calendar');s=act(s,'home');assert.equal(s.windows.length,2);assert.ok(s.windows.every(w=>w.hidden));assert.equal(s.activeId,null);s=act(s,'open','notes');assert.equal(s.activeId,'notes');assert.equal(s.windows.length,2);});
test('unknown close or focus is a no-op',()=>{const s=createWindowState();assert.equal(act(s,'close','unknown'),s);assert.equal(act(s,'focus','unknown'),s);});
