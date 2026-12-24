import test from 'node:test';
import assert from 'node:assert/strict';
import {classify} from './classify-quality-route.mjs';
const report = {type:'A',mode:'100644',path:'Docs/reports/ai-driven-development-gap-check/2026-12-24-weekly.md'};
const bot = {id:362804681,login:'atelier-yuu-task-automation[bot]',type:'Bot'};
const month = {type:'M',mode:'100644',path:'Website/content/activity-log/2026/2026-12.md'};
const category = {type:'A',mode:'100644',path:'Website/content/activity-log/2026/_category_.json'};
test('lightweight: exact single new regular report only',()=>{
  assert.equal(classify([report]),'light');
  for (const c of [{...report,type:'M'},{...report,type:'D'},{...report,mode:'100755'},{...report,mode:'120000'},{...report,path:'Docs/reports/other.md'},{...report,path:'Docs/reports/ai-driven-development-gap-check/2026-12-24-invalid_NAME.md'}]) assert.equal(classify([c]),'normal');
  assert.equal(classify([report,month]),'normal');
  assert.equal(classify([]),'normal');
});
test('activity: authenticated App and exact paths only',()=>{
  assert.equal(classify([month],bot),'activity');
  assert.equal(classify([{...month,type:'A'},category],bot),'activity');
  for(const user of [undefined,{...bot,id:1},{...bot,type:'User'},{...bot,login:'other[bot]'}]) assert.equal(classify([month],user),'normal');
  assert.equal(classify([month,category],bot),'normal');
  assert.equal(classify([month,report],bot),'normal');
  assert.equal(classify([{...month,path:'Website/content/activity-log/2025/2026-12.md'}],bot),'normal');
});

