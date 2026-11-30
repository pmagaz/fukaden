// Converts the originals in assets/images (.jpg, .jpeg) to the WebP copies the game loads, in
// assets/webp. Only new and changed ones: those without a copy, or newer than it.
// Usage: pnpm images                  everything
//        pnpm images heroes/ninja     one folder, and the folders in it
//        add --force                  also what is already converted
// Needs cwebp (macOS: brew install webp).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { dirname, join, parse } from 'node:path';
import { fileURLToPath } from 'node:url';

/** The folders of assets/images that the game uses. */
const FOLDERS = ['heroes', 'neutral', 'boards', 'card-backs'];
const WIDTH = 768;
/** Pictures that fill the screen. */
const WIDE = { boards: 2560 };
const QUALITY = 84;

const assets = fileURLToPath(new URL('../assets', import.meta.url));

function fail(message) {
  console.error(message);
  process.exit(1);
}

const args = process.argv.slice(2);
const force = args.includes('--force');
const [folder, ...rest] = args.filter((a) => a !== '--force');
if (rest.length > 0 || (folder !== undefined && !/^[\w-]+(\/[\w-]+)*$/.test(folder))) {
  fail('Usage: pnpm images [folder] [--force]   (a folder of assets/images: heroes/ninja)');
}

const kb = (path) => `${Math.round(statSync(path).size / 1024)} kB`;
const isDone = (source, target) =>
  existsSync(target) && statSync(target).mtimeMs >= statSync(source).mtimeMs;

let converted = 0;
let skipped = 0;

function convertFolder(name) {
  const from = join(assets, 'images', name);
  if (!existsSync(from)) fail(`No such folder: ${from}`);
  const width = WIDE[name.split('/')[0]] ?? WIDTH;
  for (const file of readdirSync(from, { recursive: true })) {
    if (!/\.jpe?g$/i.test(file)) continue;
    const source = join(from, file);
    const target = join(assets, 'webp', name, dirname(file), `${parse(file).name}.webp`);
    if (!force && isDone(source, target)) {
      skipped++;
      continue;
    }
    mkdirSync(dirname(target), { recursive: true });
    const { error, status, stderr } = spawnSync(
      'cwebp',
      ['-quiet', '-q', String(QUALITY), '-resize', String(width), '0', source, '-o', target],
      { encoding: 'utf8' },
    );
    if (error?.code === 'ENOENT') fail('cwebp is not installed (macOS: brew install webp)');
    if (error || status !== 0) {
      // A broken copy must not count as converted the next time.
      rmSync(target, { force: true });
      fail(`${file}: ${error?.message ?? stderr}`);
    }
    converted++;
    console.log(`${name}/${file} (${kb(source)}) -> ${parse(target).base} (${kb(target)})`);
  }
}

for (const name of folder === undefined ? FOLDERS : [folder]) convertFolder(name);
console.log(`${converted} converted, ${skipped} already up to date`);
