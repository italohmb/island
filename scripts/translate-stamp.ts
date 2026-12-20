// npm run translate:stamp -- <path...> [--reviewed | --confirm-reviewed] | --baseline
// (Spec 003 contracts/scripts.md). The only writer of sourceHash; validates each EN item first.
import {
  baseline,
  formatOutcomes,
  parseStampArgs,
  stamp,
  type StampOutcome,
} from "../src/lib/translation/stamp.ts";

const args = parseStampArgs(process.argv.slice(2));
const root = process.cwd();

if (args.mode === "error") {
  console.error(args.message);
  process.exit(1);
}
let outcomes: StampOutcome[];
if (args.mode === "baseline") {
  outcomes = baseline(root);
} else {
  outcomes = stamp(root, args.paths, {
    reviewed: args.reviewed,
    confirmReviewed: args.confirmReviewed,
  });
}
console.log(formatOutcomes(outcomes));
if (outcomes.some((o) => o.result === "refused")) process.exit(1);
