import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

const root = resolve('dist-studio');
const output = resolve(process.argv[2] ?? 'Liquid Glass Studio.html');
const mediaTypes = { jpg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml' };
const encode = async path => {
  const type = mediaTypes[path.split('.').at(-1)];
  if (!type) throw new Error('Unsupported asset: ' + path);
  return `data:${type};base64,${(await readFile(path)).toString('base64')}`;
};
async function replaceAssets(source, pattern, folder, replacement) {
  const assets = new Map(await Promise.all(
    [...new Set([...source.matchAll(pattern)].map(match => match[1]))].map(async name => [name, await encode(join(folder, name))]),
  ));
  return source.replace(pattern, (_, name) => replacement(assets.get(name)));
}

let html = await readFile(join(root, 'index.html'), 'utf8');
const script = html.match(/<script\b[^>]*\bsrc="([^"]+)"[^>]*><\/script>/);
const stylesheet = html.match(/<link\b[^>]*\brel="stylesheet"[^>]*\bhref="([^"]+)"[^>]*>/);
const icon = html.match(/<link\b[^>]*\brel="icon"[^>]*\bhref="([^"]+)"[^>]*>/);
if (!script || !stylesheet || !icon) throw new Error('Studio build is missing an entry asset.');
const jsPath = join(root, script[1]), cssPath = join(root, stylesheet[1]);
const js = await replaceAssets(await readFile(jsPath, 'utf8'),
  /new URL\("([^"]+\.(?:jpg|svg|webp))",import\.meta\.url\)/g, dirname(jsPath),
  uri => `new URL("${uri}")`);
const css = await replaceAssets(await readFile(cssPath, 'utf8'),
  /url\((\.\/[^)]+)\)/g, dirname(cssPath), uri => `url("${uri}")`);
html = html.replace(script[0], () => '<script type="module">' + js.replace(/<\/script/gi, '<\\/script') + '</script>');
html = html.replace(stylesheet[0], () => '<style>' + css + '</style>');
html = html.replace(icon[0], '<link rel="icon" href="' + await encode(join(root, icon[1])) + '">');
await writeFile(output, html, 'utf8');
console.log(output);
