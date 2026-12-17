// @ts-check
/**
 * Makes the single-file Vitest HTML report work as a pull request artifact.
 *
 *   node scripts/pr-artifact-html.mjs <input.html> <output.html>
 *
 * The HTML viewer of GitHub's pull request artifacts inserts the page with
 * `innerHTML`, which leaves its `<script>` elements inert but still runs
 * inline event handlers. This appends an image that fails to load, whose
 * `onerror` re-creates the scripts so that they run.
 * See https://github.com/orgs/community/discussions/214960#discussioncomment-20444859
 *
 * The coverage report needs no changes: `@vitest/istanbul-lib-report` already
 * starts its scripts the same way.
 */
import { readFileSync, writeFileSync } from "node:fs";

// `window.HTML_REPORT_METADATA` is set by the first script of the report. When
// it's there, the page was loaded normally and its scripts have already run.
// The viewer's iframe is sandboxed without `allow-same-origin`, so reading
// `localStorage` throws, which the report's app doesn't handle: replace the
// storages with in-memory ones.
// `type` is copied, since the report's app is a `type="module"` script.
const STARTER = `<img hidden alt="" src="data:," onerror="
if (!window.HTML_REPORT_METADATA) {
  for (const name of ['localStorage', 'sessionStorage']) {
    try {
      window[name];
    } catch {
      const items = new Map();
      const storage = {
        get length() { return items.size; },
        key: (index) => [...items.keys()][index] ?? null,
        getItem: (key) => items.get(String(key)) ?? null,
        setItem: (key, value) => void items.set(String(key), String(value)),
        removeItem: (key) => void items.delete(String(key)),
        clear: () => items.clear(),
      };
      Object.defineProperty(window, name, { value: storage, configurable: true });
    }
  }
  for (const script of document.querySelectorAll('script')) {
    if (script.compareDocumentPosition(this) &amp; Node.DOCUMENT_POSITION_FOLLOWING) {
      const copy = document.createElement('script');
      if (script.type) copy.type = script.type;
      copy.textContent = script.textContent;
      script.replaceWith(copy);
    }
  }
}
this.remove();">
`;

/** @param {string} html */
export function toPullRequestArtifact(html) {
  // Publishing rewrites some control character escapes, such as `\u0000` to
  // `\^@`, which breaks the scripts. `\xNN` means the same in JavaScript.
  // An escaped backslash, as in `\\u0000`, is left alone.
  html = html.replace(/(?<!\\)((?:\\\\)*)\\u00([0-9a-fA-F]{2})/g, "$1\\x$2");

  const end = html.lastIndexOf("</body>");
  if (end === -1) throw new Error("No </body> in the report");
  return html.slice(0, end) + STARTER + html.slice(end);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const [input, output] = process.argv.slice(2);
  if (!input || !output) throw new Error("Usage: pr-artifact-html.mjs <input.html> <output.html>");
  writeFileSync(output, toPullRequestArtifact(readFileSync(input, "utf8")));
}
