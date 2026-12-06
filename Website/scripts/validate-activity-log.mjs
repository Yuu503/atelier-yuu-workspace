import process from 'node:process';
import {loadActivityLog} from './activity-log-data.mjs';

const {errors, records, monthFiles} = await loadActivityLog();
if (errors.length > 0) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
} else {
  console.log(`${monthFiles.length} か月、${records.length} 日分の Activity Log を確認しました。`);
}
