// npm run translate:stamp -- <path...> [--reviewed] | --baseline  (Spec 003 contracts/scripts.md)
// The only writer of sourceHash; validates each EN item before stamping it.
import {
  baseline,
  formatOutcomes,
  stamp,
  type StampOutcome,
} from "../src/lib/translation/stamp.ts";

const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith("--")));
const paths = args.filter((a) => !a.startsWith("--"));
const root = process.cwd();

let outcomes: StampOutcome[];
if (flags.has("--baseline")) {
  if (paths.length > 0) {
    console.error("--baseline takes no paths");
    process.exit(1);
  }
  outcomes = baseline(root);
} else {
  if (paths.length === 0) {
    console.error("usage: npm run translate:stamp -- <path...> [--reviewed] | --baseline");
    process.exit(1);
  }
  outcomes = stamp(root, paths, { reviewed: flags.has("--reviewed") });
}
console.log(formatOutcomes(outcomes));
if (outcomes.some((o) => o.result === "refused")) process.exit(1);
