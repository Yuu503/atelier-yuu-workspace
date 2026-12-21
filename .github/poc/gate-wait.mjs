const {REPO,HEAD,BRANCH,PR,GITHUB_TOKEN}=process.env;
if(!/^[0-9a-f]{40}$/.test(HEAD??'')||!/^\d+$/.test(PR??'')||!GITHUB_TOKEN)throw Error('Invalid gate input');
const root='https://api.github.com/repos/'+REPO;
async function get(path){
 const r=await fetch(root+path,{headers:{Authorization:'Bearer '+GITHUB_TOKEN,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'}});
 if(!r.ok)throw Error('GitHub API '+r.status);return r.json();
}
const expected=['Check out repository','Classify changes','Set up Node.js','Install dependencies','Test Activity Log issue validator','Build website','Smoke-test production route responses'];
for(let i=0;i<90;i++){
 const p=await get('/pulls/'+PR);
 if(p.head.sha!==HEAD||p.head.ref!==BRANCH||p.state!=='open')throw Error('PR head changed or closed');
 const data=await get('/actions/workflows/gate-poc-normal.yml/runs?event=pull_request&head_sha='+HEAD+'&per_page=30');
 const runs=data.workflow_runs.filter(r=>r.event==='pull_request'&&r.head_sha===HEAD&&r.head_branch===BRANCH&&r.path==='.github/workflows/gate-poc-normal.yml'&&r.head_repository?.full_name===REPO);
 const run=runs.sort((a,b)=>b.id-a.id)[0];
 if(run?.status==='completed'){
  if(run.conclusion!=='success')throw Error('Normal workflow '+run.conclusion+' run '+run.id);
  const j=await get('/actions/runs/'+run.id+'/jobs?per_page=100');
  const job=j.jobs.find(x=>x.name==='poc-normal-build');
  if(!job||job.conclusion!=='success'||!expected.every(n=>job.steps?.some(s=>s.name===n&&s.conclusion==='success')))throw Error('Required normal steps did not all succeed');
  console.log('Verified expected normal workflow run '+run.id+' for '+HEAD);process.exit(0);
 }
 if(i%6===0)console.log('Waiting for normal workflow on '+HEAD);
 await new Promise(r=>setTimeout(r,10000));
}
throw Error('Normal workflow missing or timed out');
