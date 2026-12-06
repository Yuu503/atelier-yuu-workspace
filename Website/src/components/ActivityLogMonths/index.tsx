import type {ReactNode} from 'react';
import Link from '@docusaurus/Link';
import {activityLogMonths} from '@site/src/generated/activity-log';
import styles from './styles.module.css';

const monthsByYear = activityLogMonths.reduce((groups, month) => {
  (groups[month.year] ??= []).push(month);
  return groups;
}, {} as Record<string, Array<(typeof activityLogMonths)[number]>>);

export default function ActivityLogMonths(): ReactNode {
  return (
    <div className={styles.months}>
      {Object.entries(monthsByYear).map(([year, months]) => (
        <section key={year} aria-labelledby={`activity-log-${year}`}>
          <h3 id={`activity-log-${year}`}>{year}年</h3>
          <ul>
            {months.map((month) => (
              <li key={month.href}><Link to={month.href}>{month.title}</Link></li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
