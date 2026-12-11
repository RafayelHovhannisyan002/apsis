// Single-file offline copy for sharing or a buildless static host.
// Modules here use unique top-level names and single-line named imports.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
const read = path => readFileSync(path, 'utf8');
const names = ['planets','orbit','mission','report','scene','charts','app'];
const script = names.map(name => read('src/' + name + '.js')
  .replace(/^import .*$/gm, '')
  .replace(/^export /gm, '')
).join('\n');
const html = read('index.html')
  .replace('<link rel="stylesheet" href="style.css">', () => '<style>' + read('style.css') + '</style>')
  .replace('<script type="module" src="src/app.js"></script>', () => '<script type="module">\n' + script + '</script>');
mkdirSync('dist', {recursive:true});
writeFileSync('dist/index.html',html);
