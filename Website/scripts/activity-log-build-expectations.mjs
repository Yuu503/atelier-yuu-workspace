import {readdir, readFile} from 'node:fs/promises';
import path from 'node:path';

const monthFilePattern = /^(\d{4})-(\d{2})\.md$/u;
const activityHeadingPattern = /^## \d{1,2}月\d{1,2}日 \{\/\* #(\d{4}-\d{2}-\d{2}) \*\/\}$/u;

function attributeValue(element, name) {
  const match = element.match(new RegExp('\\b' + name + '=(?:"([^"]*)"|\\x27([^\\x27]*)\\x27|([^\\s>]+))', 'iu'));
  return match?.slice(1).find((value) => value !== undefined);
}

/**
 * Derive the homepage's expected recent links directly from the source month files.
 * This intentionally does not use the generated data module or Activity Log loader.
 */
export async function expectedRecentActivityLinks(directory, limit = 3) {
  const records = [];
  const years = await readdir(directory, {withFileTypes: true});

  for (const yearEntry of years) {
    if (!yearEntry.isDirectory() || !/^\d{4}$/u.test(yearEntry.name)) continue;
    const year = yearEntry.name;
    const entries = await readdir(path.join(directory, year), {withFileTypes: true});
    for (const entry of entries) {
      const monthMatch = entry.name.match(monthFilePattern);
      if (!entry.isFile() || !monthMatch || monthMatch[1] !== year) continue;
      const month = monthMatch[2];
      const content = await readFile(path.join(directory, year, entry.name), 'utf8');
      for (const line of content.split(/\r?\n/u)) {
        const heading = line.match(activityHeadingPattern);
        if (!heading || !heading[1].startsWith(year + '-' + month + '-')) continue;
        records.push({
          date: heading[1],
          href: '/docs/activity-log/' + year + '/' + year + '-' + month + '#' + heading[1],
        });
      }
    }
  }

  return records.sort((left, right) => right.date.localeCompare(left.date)).slice(0, limit);
}

/** Return only date/link pairs inside the homepage's Recent Activity section. */
export function recentActivityLinksFromHtml(html) {
  const sections = [...html.matchAll(/<section\b[^>]*>[\s\S]*?<\/section>/giu)]
    .filter(([section]) => attributeValue(section.match(/^<section\b[^>]*>/iu)?.[0] ?? '', 'aria-labelledby') === 'activity-heading');
  if (sections.length !== 1) return null;
  const section = sections[0][0];
  const lists = [...section.matchAll(/<ul\b[^>]*>([\s\S]*?)<\/ul>/giu)];
  if (lists.length === 0) return [];
  if (lists.length !== 1) return null;
  const list = lists[0][1];
  const times = [...list.matchAll(/<time\b[^>]*>[\s\S]*?<\/time>/giu)];
  const links = [...list.matchAll(/<a\b[^>]*>/giu)];
  if (times.length !== links.length) return null;
  const pairs = times.map((time, index) => ({
    date: attributeValue(time[0].match(/^<time\b[^>]*>/iu)?.[0] ?? '', 'dateTime'),
    href: attributeValue(links[index][0], 'href'),
  }));
  if (pairs.some(({date, href}) => !date || !href)) return null;
  return pairs;
}

export function activityYearSectionsFromHtml(html) {
  return [...html.matchAll(/<section\b[^>]*>[\s\S]*?<\/section>/giu)].flatMap(([section]) => {
    const openingTag = section.match(/^<section\b[^>]*>/iu)?.[0] ?? '';
    const id = attributeValue(openingTag, 'aria-labelledby')?.match(/^activity-log-(\d{4})$/u)?.[1];
    return id ? [{year: id, html: section}] : [];
  });
}

export function hrefLinkCount(html, href) {
  return [...html.matchAll(/<a\b[^>]*>/giu)].filter(([link]) => attributeValue(link, 'href') === href).length;
}
