const activityLogRoot = 'content/activity-log';

function completeListing(listing) {
  return listing?.status === 'complete'
    && Array.isArray(listing.entries)
    && listing.entries.length < 1000
    && listing.entries.every((entry) => typeof entry?.name === 'string' && typeof entry?.type === 'string');
}

function entryFor(entries, name) {
  return entries.find((entry) => entry.name === name);
}

export async function resolveActivityLogMonth(date, {readFile, listDirectory}, source = 'ChatGPT') {
  const match = typeof date === 'string' && date.match(/^(\d{4})-(\d{2})-\d{2}$/u);
  if (!match) return {status: 'unavailable', reason: 'INVALID_DATE'};
  const [, year, month] = match;
  const fileName = `${year}-${month}.md`;
  const filePath = `${activityLogRoot}/${year}/${fileName}`;
  const file = await readFile(filePath);
  if (file?.status === 'present' && typeof file.content === 'string') {
    return {status: 'present', yearExists: true, dateExists: monthRecordContainsDate(file.content, date), sourceExists: monthRecordContainsSource(file.content, date, source), content: file.content};
  }
  if (file?.status !== 'not_found') return {status: 'unavailable', reason: 'MONTH_FILE_READ_FAILED'};

  const yearListing = await listDirectory(`${activityLogRoot}/${year}`);
  if (completeListing(yearListing)) {
    const target = entryFor(yearListing.entries, fileName);
    if (!target) return {status: 'absent', yearExists: true, dateExists: false, sourceExists: false, content: null};
    if (target.type !== 'file') return {status: 'unavailable', reason: 'MONTH_PATH_TYPE_MISMATCH'};
    const retry = await readFile(filePath);
    if (retry?.status === 'present' && typeof retry.content === 'string') {
      return {status: 'present', yearExists: true, dateExists: monthRecordContainsDate(retry.content, date), sourceExists: monthRecordContainsSource(retry.content, date, source), content: retry.content};
    }
    return {status: 'unavailable', reason: 'LISTED_MONTH_FILE_UNREADABLE'};
  }
  if (yearListing?.status !== 'not_found') return {status: 'unavailable', reason: 'YEAR_DIRECTORY_LIST_INCOMPLETE'};

  const rootListing = await listDirectory(activityLogRoot);
  if (!completeListing(rootListing)) return {status: 'unavailable', reason: 'ACTIVITY_LOG_DIRECTORY_LIST_INCOMPLETE'};
  const yearEntry = entryFor(rootListing.entries, year);
  if (!yearEntry) return {status: 'absent', yearExists: false, dateExists: false, sourceExists: false, content: null};
  if (yearEntry.type !== 'dir') return {status: 'unavailable', reason: 'YEAR_PATH_TYPE_MISMATCH'};
  return {status: 'unavailable', reason: 'YEAR_DIRECTORY_LIST_INCOMPLETE'};
}

export function monthRecordContainsDate(content, date) {
  const [, month, day] = date.match(/^\d{4}-(\d{2})-(\d{2})$/u) ?? [];
  if (!month || !day) return false;
  const heading = `## ${Number(month)}月${Number(day)}日 {/* #${date} */}`;
  return content.split(/\r?\n/u).includes(heading);
}

export function monthRecordContainsSource(content, date, source = 'ChatGPT') {
  const lines = content.split(/\r?\n/u);
  const heading = `## ${Number(date.slice(5, 7))}月${Number(date.slice(8, 10))}日 {/* #${date} */}`;
  const start = lines.indexOf(heading);
  if (start < 0) return false;
  let currentSource = 'ChatGPT';
  for (let index = start + 1; index < lines.length && !lines[index].startsWith('## '); index += 1) {
    const sourceHeading = lines[index].match(/^### (.+)$/u);
    if (sourceHeading) {
      currentSource = sourceHeading[1];
    } else if (lines[index].startsWith('- ') && currentSource === source) {
      return true;
    }
  }
  return false;
}
