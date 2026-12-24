import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {validate} from './validate-gap-report.mjs';
const dir='Docs/reports/ai-driven-development-gap-check/';
const file='2026-12-21-poc-fixture.md';
const fixture=readFileSync(new URL('gap-report.fixture.md',import.meta.url),'utf8');
const tests=[
 ['synthetic valid',file,fixture,true],
 ['missing heading',file,fixture.replace('## 未確認事項','## その他'),false],
 ['duplicate ID',file,fixture.replace('1.1-02','1.1-01'),false],
 ['invalid count',file,fixture.replace('| 合計 | 2','| 合計 | 3'),false],
 ['invalid status count',file,fixture.replace('充足1','充足2'),false],
 ['missing author',file,fixture.replace(/^- \*\*担い手:.*$/mu,''),false],
 ['date mismatch',file,fixture.replace('**実行日:** 2026-12-21','**実行日:** 2026-12-20'),false],
 ['README','README.md',fixture,false],
 ['empty records',file,fixture.replace(/^\| 1\.1-.*\n/gmu,''),false],
];
for(const [name,path,body,pass] of tests){
 const t=performance.now();const errors=validate(dir+path,body);assert.equal(errors.length===0,pass,name+': '+errors.join('; '));
 console.log(JSON.stringify({name,pass,errors,ms:Math.round((performance.now()-t)*100)/100}));
}

