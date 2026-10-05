import { checkContent, type Issue } from "../content/checks";
import { contentBundle } from "../content/bundle";

const MAX_IDS = 10;

function print(label: string, issues: Issue[]) {
  if (!issues.length) return;
  console.log(`\n${label}`);
  for (const i of issues) {
    const shown = i.ids.slice(0, MAX_IDS).join(", ");
    const more = i.ids.length > MAX_IDS ? `, +${i.ids.length - MAX_IDS} more` : "";
    console.log(`  [${i.code}] ${i.ids.length}: ${i.message}`);
    console.log(`    ${shown}${more}`);
  }
}

const { errors, warnings } = checkContent(contentBundle);
print("ERRORS", errors);
print("WARNINGS (backlog)", warnings);
console.log(`\ncheck-content: ${errors.length} error code(s), ${warnings.length} warning code(s)`);
process.exit(errors.length ? 1 : 0);
