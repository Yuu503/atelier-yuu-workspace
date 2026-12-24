import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
const headings=['概要','確認範囲','判定結果','公開状況','Issue','未確認事項','点検中に分かったこと','前回との差','次の対象'];
const categories=['守る','目指す','調べる','展望'];
const reportPath=/^Docs\/reports\/ai-driven-development-gap-check\/(\d{4}-\d{2}-\d{2})-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/u;
const git=(args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:10*1024*1024});
function cells(line){return line.trim().slice(1,-1).split(/(?<!\\)\|/u).map(x=>x.trim());}
export function validate(path,source){
 const errors=[], match=reportPath.exec(path);
 if(!match)return ['not an eligible report path'];
 const sections=new Map();let current=null;
 for(const line of source.replace(/\r\n/g,'\n').split('\n')){
   const h=/^## (.+)$/u.exec(line);
   if(h){current=h[1].trim(); if(sections.has(current))errors.push('duplicate heading: '+current);sections.set(current,[]);}
   else if(current)sections.get(current).push(line);
 }
 for(const h of headings){if(!sections.get(h)?.some(x=>x.trim()))errors.push('missing or empty heading: '+h);}
 const overview=(sections.get('概要')??[]).join('\n');
 for(const label of ['種類','対象','方針の版','実行日','担い手']){
   if(!new RegExp('^[-*] \\*\\*'+label+':\\*\\*\\s*\\S','mu').test(overview))errors.push('missing metadata: '+label);
 }
 if(!new RegExp('^[-*] \\*\\*実行日:\\*\\*\\s*'+match[1]+'(?:\\s|$)','mu').test(overview))errors.push('date mismatch');
 if(!/\*\*方針の版:\*\*\s*`[0-9a-f]{7,40}`/iu.test(overview))errors.push('missing policy commit SHA');
 const ids=new Set(), counts=new Map(categories.map(x=>[x,0])), statuses=new Map(categories.map(x=>[x,new Map()]));
 const summary=new Map();
 for(const line of sections.get('判定結果')??[]){
   if(!line.trim().startsWith('|')||!line.trim().endsWith('|'))continue;
   const c=cells(line);
   if(/^\d+(?:\.\d+)+-\d+$/u.test(c[0])){
     if(ids.has(c[0]))errors.push('duplicate ID: '+c[0]);ids.add(c[0]);
     if(!counts.has(c[2])||!c[1]||!c[5]||!c[6]){errors.push('incomplete item: '+c[0]);continue;}
     counts.set(c[2],counts.get(c[2])+1);
     const status=c[5].replace(/（.*$/u,'').trim();
     const m=statuses.get(c[2]);m.set(status,(m.get(status)??0)+1);
   }else if(categories.includes(c[0])||c[0]==='合計'){
     if(summary.has(c[0]))errors.push('duplicate summary: '+c[0]);summary.set(c[0],c);
   }
 }
 if(!ids.size)errors.push('no item rows');
 for(const [cat,count] of counts){
   const c=summary.get(cat);
   if(!c||!/^\d+$/u.test(c[1])||Number(c[1])!==count)errors.push('count mismatch: '+cat);
   const observed=new Map();
   for(const part of (c?.[2]??'').split('、').map(x=>x.trim()).filter(Boolean)){
     const m=/^(.+?)(\d+)$/u.exec(part);
     if(!m||observed.has(m[1])){errors.push('invalid status summary: '+cat);continue;}
     observed.set(m[1],Number(m[2]));
   }
   const actual=statuses.get(cat);
   if(observed.size!==actual.size||[...actual].some(([k,v])=>observed.get(k)!==v))errors.push('status mismatch: '+cat);
 }
 const total=summary.get('合計')?.[1];
 if(!/^\d+$/u.test(total??'')||Number(total)!==ids.size)errors.push('total mismatch');
 return errors;
}
export function classify(base,head){
 for(const x of [base,head])if(!/^[0-9a-f]{40}$/u.test(x))throw Error('full SHA required');
 const diff=git(['diff','--name-status','-z','--no-renames',base,head,'--']).split('\0');diff.pop();
 if(diff.length!==2||diff[0]!=='A'||!reportPath.test(diff[1]))throw Error('not eligible: '+JSON.stringify(diff));
 const path=diff[1];const mode=git(['ls-tree',head,'--',path]).split(' ')[0];
 if(mode!=='100644')throw Error('not regular non-executable file');
 const errors=validate(path,git(['show',head+':'+path]));
 if(errors.length)throw Error(errors.join('\n'));
 return path;
}
if(import.meta.url===pathToFileURL(process.argv[1]??'').href){
 try{console.log(JSON.stringify({result:'pass',base:process.argv[2],head:process.argv[3],path:classify(process.argv[2],process.argv[3])}));}
 catch(e){console.error(e.message);process.exitCode=1;}
}

