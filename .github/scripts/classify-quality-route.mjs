import {execFileSync} from 'node:child_process';
import {appendFileSync, readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const reportPath = /^Docs\/reports\/ai-driven-development-gap-check\/\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*\.md$/u;
const activityMonth = /^Website\/content\/activity-log\/(\d{4})\/\1-(?:0[1-9]|1[0-2])\.md$/u;
const activityBot = {id: 362804681, login: 'atelier-yuu-task-automation[bot]'};
const git = (...args) => execFileSync('git', args, {encoding: 'utf8', maxBuffer: 10 * 1024 * 1024});
const validSha = value => /^[0-9a-f]{40}$/u.test(value ?? '');

export function classify(changes, user) {
  if (changes.length === 1 && changes[0].type === 'A' && changes[0].mode === '100644' && reportPath.test(changes[0].path)) return 'light';
  const months = changes.filter(c => activityMonth.test(c.path) && ['A','M'].includes(c.type) && c.mode === '100644');
  if (user?.id === activityBot.id && user?.login === activityBot.login && user?.type === 'Bot' && months.length === 1) {
    const year = activityMonth.exec(months[0].path)[1];
    if (changes.length === 1 || (changes.length === 2 && months[0].type === 'A' &&
      changes.some(c => c.path === 'Website/content/activity-log/' + year + '/_category_.json' && c.type === 'A' && c.mode === '100644'))) return 'activity';
  }
  return 'normal';
}

export function changesBetween(base, head) {
  if (![base, head].every(validSha)) throw new Error('Expected full SHA');
  git('merge-base', '--is-ancestor', base, head);
  const raw = git('diff','--name-status','-z','--no-renames',base,head,'--').split('\0');
  if (raw.pop() !== '' || raw.length % 2) throw new Error('Invalid diff');
  const changes = [];
  for (let i=0; i<raw.length; i+=2) {
    const [type,path] = [raw[i],raw[i+1]];
    const mode = git('--literal-pathspecs','ls-tree',head,'--',path).split(' ')[0];
    changes.push({type,path,mode});
  }
  return changes;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [base,head] = process.argv.slice(2);
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH,'utf8'));
  const route = classify(changesBetween(base,head),event.pull_request?.user);
  console.log('Quality route: ' + route);
  appendFileSync(process.env.GITHUB_OUTPUT,'route=' + route + '\n');
}

