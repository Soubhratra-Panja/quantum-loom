// Bundle the static application into one file that works offline from a file URL.
const { readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const read = name => readFileSync(join(__dirname, name), 'utf8');
const html = read('index.html')
  .replace('<link rel="stylesheet" href="style.css">', () => '<style>\n' + read('style.css') + '\n</style>')
  .replace(/<script src="([a-z]+\.js)"><\/script>/g, (_, file) =>
    '<script>\n' + read(file) + '\n</script>');

if (/<script src=|<link rel="stylesheet"/.test(html)) {
  throw new Error('The offline bundle still has external dependencies.');
}
writeFileSync('quantum-loom.html', html);
console.log('Wrote quantum-loom.html');
