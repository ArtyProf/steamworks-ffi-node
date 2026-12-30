#!/usr/bin/env node

/**
 * Syncs docs/*.md into a checked-out GitHub wiki, renaming each file to the
 * wiki's Title-Case-With-Hyphens convention and rewriting cross-links between
 * docs (both repo-relative links and full GitHub blob URLs) to point at the
 * corresponding wiki page instead.
 *
 * Used both for one-off manual syncs and by .github/workflows/sync-wiki.yml,
 * which clones the wiki repo and calls this script against that checkout.
 *
 * Usage:
 *   node scripts/sync-docs-to-wiki.js <path-to-wiki-checkout>
 */

const fs = require('fs');
const path = require('path');

const REPO_SLUG = 'ArtyProf/steamworks-ffi-node';
const DOCS_DIR = path.join(__dirname, '..', 'docs');

// docs/<file> -> wiki page filename. Order doesn't matter; link rewriting
// below runs every entry against every file's content.
const PAGE_MAP = {
  'ACHIEVEMENT_MANAGER.md': 'Achievement-Manager.md',
  'APPS_MANAGER.md': 'Apps-Manager.md',
  'CLOUD_MANAGER.md': 'Cloud-Manager.md',
  'FRIENDS_MANAGER.md': 'Friends-Manager.md',
  'INPUT_MANAGER.md': 'Input-Manager.md',
  'LEADERBOARD_MANAGER.md': 'Leaderboard-Manager.md',
  'MATCHMAKING_MANAGER.md': 'Matchmaking-Manager.md',
  'NETWORKING_SOCKETS_MANAGER.md': 'Networking-Sockets-Manager.md',
  'NETWORKING_UTILS_MANAGER.md': 'Networking-Utils-Manager.md',
  'OVERLAY_MANAGER.md': 'Overlay-Manager.md',
  'RICH_PRESENCE_MANAGER.md': 'Rich-Presence-Manager.md',
  'SCREENSHOT_MANAGER.md': 'Screenshot-Manager.md',
  'STATS_MANAGER.md': 'Stats-Manager.md',
  'STEAM_API_CORE.md': 'Core-Manager.md',
  'USER_MANAGER.md': 'User-Manager.md',
  'UTILS_MANAGER.md': 'Utils-Manager.md',
  'WORKSHOP_MANAGER.md': 'Workshop-Manager.md',
  'STEAMWORKS_SDK_SETUP.md': 'SDK-Setup.md',
  'STEAM_OVERLAY_INTEGRATION.md': 'Overlay-Integration.md',
  'PROJECTS_USING_THIS_LIBRARY.md': 'Projects-Using-This-Library.md',
  'README.md': 'Home.md',
};

const BANNER = (sourceDocName) =>
  `> ⚠️ **Auto-generated from [\`docs/${sourceDocName}\`](https://github.com/${REPO_SLUG}/blob/main/docs/${sourceDocName}) in the main repo.** ` +
  `Edit the source file there, not here — changes made directly on the wiki are overwritten on the next sync.\n\n`;

/**
 * Rewrites every link to another synced doc (relative form or full GitHub
 * blob URL) so it points at that doc's wiki page instead.
 */
function rewriteLinks(content) {
  let out = content;
  for (const [docName, wikiName] of Object.entries(PAGE_MAP)) {
    // README.md's basename is too generic to safely pattern-match as a link
    // target (every doc links things like "../README.md" meaning the repo
    // root README, not docs/README.md) -- Home.md is reachable via the wiki
    // sidebar instead, so no doc needs to link to it by name.
    if (docName === 'README.md') continue;

    const base = docName.replace(/\.md$/, '');
    // GitHub wiki only resolves extension-less links (Page-Name) to the page
    // view; a ".md" suffix falls through to a raw-file link instead
    // (https://raw.githubusercontent.com/wiki/...), not the rendered page.
    const wikiTarget = wikiName.replace(/\.md$/, '');
    // ](./DOC_NAME.md) or ](DOC_NAME.md)
    out = out.replace(new RegExp(`\\]\\((?:\\./)?${base}\\.md\\)`, 'g'), `](${wikiTarget})`);
    // ](https://github.com/<repo>/blob/main/docs/DOC_NAME.md)
    out = out.replace(
      new RegExp(`\\]\\(https://github\\.com/${REPO_SLUG}/blob/main/docs/${base}\\.md\\)`, 'g'),
      `](${wikiTarget})`,
    );
  }
  return out;
}

// The wiki is a separate repo with no assets/ folder, so relative image paths
// like ../assets/X.jpg (resolved from docs/ on GitHub) would be broken there.
function rewriteAssetPaths(content) {
  return content.replace(/\.\.\/assets\//g, `https://raw.githubusercontent.com/${REPO_SLUG}/main/assets/`);
}

function main() {
  const wikiDir = process.argv[2];
  if (!wikiDir) {
    console.error('Usage: node scripts/sync-docs-to-wiki.js <path-to-wiki-checkout>');
    process.exit(1);
  }
  if (!fs.existsSync(wikiDir)) {
    console.error(`Wiki checkout not found at: ${wikiDir}`);
    process.exit(1);
  }

  let changed = 0;
  let unchanged = 0;

  for (const [docName, wikiName] of Object.entries(PAGE_MAP)) {
    const srcPath = path.join(DOCS_DIR, docName);
    if (!fs.existsSync(srcPath)) {
      console.warn(`skip: docs/${docName} not found`);
      continue;
    }

    const raw = fs.readFileSync(srcPath, 'utf8');
    const rewritten = BANNER(docName) + rewriteAssetPaths(rewriteLinks(raw));

    const destPath = path.join(wikiDir, wikiName);
    const existing = fs.existsSync(destPath) ? fs.readFileSync(destPath, 'utf8') : null;

    if (existing !== rewritten) {
      fs.writeFileSync(destPath, rewritten);
      console.log(`updated:   ${wikiName}`);
      changed++;
    } else {
      console.log(`unchanged: ${wikiName}`);
      unchanged++;
    }
  }

  console.log(`\n${changed} page(s) updated, ${unchanged} unchanged.`);
}

main();
