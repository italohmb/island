// npm run translate:status [-- --ci] [-- --json]  (Spec 003 contracts/scripts.md)
// Offline and AI-free: compares each PT hash with the sourceHash stored with its EN.
import {
  ciReport,
  formatStatusTable,
  getStatus,
  parseStatusArgs,
  statusToJson,
} from "../src/lib/translation/status.ts";

const args = parseStatusArgs(process.argv.slice(2));
if (!args.ok) {
  console.error(args.message);
  process.exit(1);
}
const result = getStatus(process.cwd());

if (args.json) {
  console.log(JSON.stringify(statusToJson(result), null, 2));
} else if (args.ci) {
  const report = ciReport(result);
  for (const line of report.lines) console.log(line);
  process.exit(report.exitCode);
} else {
  console.log(formatStatusTable(result));
  for (const e of result.errors) console.error(`error: ${e}`);
}
if (result.errors.length > 0) process.exit(1);
