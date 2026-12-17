import { copyFileSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { validateRepo } from './lib/validate.js';
import { catalog } from './lib/archive.js';
import { REPO_ROOT } from './lib/repo.js';
import schema from '../schemas/visual-asset.schema.json';

const result = validateRepo();
if (result.errors) throw Error(JSON.stringify(result.issues));
const { productions, media } = catalog(result.records);
const out = path.join(REPO_ROOT, 'website', 'out');
rmSync(out, { recursive: true, force: true });
mkdirSync(out);
function copy(source: string, name: string) {
  copyFileSync(path.join(REPO_ROOT, source), path.join(out, name));
}
for (const [file, source] of media) {
  const absolute = path.join(REPO_ROOT, source);
  if (realpathSync(absolute) !== absolute) throw Error('Use regular files for archive media');
  copy(source, file);
}
for (const file of ['index.html', 'style.css', 'app.js']) copy('website/' + file, file);
for (const font of ['archivo', 'dm-sans']) {
  const base = 'node_modules/@fontsource-variable/' + font;
  copy(base + '/files/' + font + '-latin-wght-normal.woff2', font + '.woff2');
  copy(base + '/LICENSE', font + '-license.txt');
}
const names =
  'book-open pencil-ruler scan-face trees clapperboard mic archive folder-open layers search sliders-horizontal layout-grid list chevron-down chevron-right arrow-left arrow-right x expand columns-2 check file-text film music image gallery-vertical-end'.split(
    ' ',
  );
const icons = Object.fromEntries(
  names.map((name) => [name, readFileSync('node_modules/lucide-static/icons/' + name + '.svg', 'utf8')]),
);
copy('node_modules/lucide-static/LICENSE', 'icons-license.txt');
const statuses = schema.properties.archive.properties.status.enum;
writeFileSync(path.join(out, 'catalog.json'), JSON.stringify({ productions, icons, statuses }));
console.log('Archive built with', media.size, 'files');
