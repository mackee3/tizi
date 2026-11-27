// Run `node scripts/update-aff-links.mjs` after editing Markdown links.
// Run with `--check` to verify without writing. GitHub renders static Markdown,
// so tracking parameters must be generated before publishing.
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const REPO_PAGE = 'https://github.com/mackee3/tizi';
const PLACEMENTS = new Set(['top_banner', 'article_inline', 'sidebar', 'footer']);

export function withAffTracking(shortUrl, sourcePage, placement) {
  if (new URL(shortUrl).hostname !== 'aff.kitdude.com') {
    throw new Error('Expected an aff.kitdude.com short link');
  }
  if (!PLACEMENTS.has(placement)) {
    throw new Error(`Unknown AFF placement: ${placement}`);
  }

  const source = new URL(sourcePage);
  const hashIndex = shortUrl.indexOf('#');
  const hash = hashIndex < 0 ? '' : shortUrl.slice(hashIndex);
  const withoutHash = hashIndex < 0 ? shortUrl : shortUrl.slice(0, hashIndex);
  const queryIndex = withoutHash.indexOf('?');
  const base = queryIndex < 0 ? withoutHash : withoutHash.slice(0, queryIndex);
  const params = new URLSearchParams(queryIndex < 0 ? '' : withoutHash.slice(queryIndex + 1));
  params.set('utm_source', source.hostname.toLowerCase() + source.pathname);
  params.set('utm_content', placement);
  return `${base}?${params.toString()}${hash}`;
}

export function updateMarkdown(markdown, sourcePage) {
  // All current placements are in article tables or body text.
  return markdown.replace(
    /(\]\()(https:\/\/aff\.kitdude\.com\/[^\s)]+)(\))/g,
    (_, open, href, close) => `${open}${withAffTracking(href, sourcePage, 'article_inline')}${close}`,
  );
}

async function docFiles(root, directory = 'docs/') {
  const files = [];
  for (const entry of await readdir(new URL(directory, root), { withFileTypes: true })) {
    const path = directory + encodeURIComponent(entry.name);
    if (entry.isDirectory()) files.push(...await docFiles(root, path + '/'));
    else if (entry.isFile() && entry.name.endsWith('.md')) files.push(path);
  }
  return files;
}

export async function updateRepository(root = new URL('../', import.meta.url), { check = false } = {}) {
  const changed = [];
  for (const path of ['README.md', ...await docFiles(root)]) {
    const sourcePage = path === 'README.md' ? REPO_PAGE : `${REPO_PAGE}/blob/main/${path}`;
    const file = new URL(path, root);
    const original = await readFile(file, 'utf8');
    const updated = updateMarkdown(original, sourcePage);
    if (updated !== original) {
      changed.push(path);
      if (!check) await writeFile(file, updated);
    }
  }
  return changed;
}

if (typeof process !== 'undefined' && process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const check = process.argv.includes('--check');
  const changed = await updateRepository(undefined, { check });
  if (check && changed.length) {
    console.error(`AFF links need updating in: ${changed.join(', ')}. Run node scripts/update-aff-links.mjs`);
    process.exitCode = 1;
  }
}
