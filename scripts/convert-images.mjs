// Converts the originals in assets/images/<folder> (.jpg, .jpeg) to the WebP copies the game loads,
// in assets/webp/<folder>. Usage: pnpm images <folder>, for example: pnpm images heroes
// Needs cwebp (macOS: brew install webp).
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join, parse } from 'node:path';
import { fileURLToPath } from 'node:url';

const WIDTH = 768;
/** Pictures that fill the screen. */
const WIDE = { boards: 2560 };
const QUALITY = 84;

const assets = fileURLToPath(new URL('../assets', import.meta.url));

function fail(message) {
  console.error(message);
  process.exit(1);
}

const folder = process.argv[2];
if (!folder || !/^[\w-]+$/.test(folder)) {
  fail('Usage: pnpm images <folder>   (a folder of assets/images, for example: heroes)');
}

const from = join(assets, 'images', folder);
const to = join(assets, 'webp', folder);
if (!existsSync(from)) fail(`No such folder: ${from}`);

const files = readdirSync(from).filter((f) => /\.jpe?g$/i.test(f));
if (files.length === 0) fail(`No .jpg or .jpeg files in ${from}`);

mkdirSync(to, { recursive: true });
for (const file of files) {
  const source = join(from, file);
  const target = join(to, `${parse(file).name}.webp`);
  const args = [
    '-quiet',
    '-q',
    String(QUALITY),
    '-resize',
    String(WIDE[folder] ?? WIDTH),
    '0',
    source,
    '-o',
    target,
  ];
  const { error, status, stderr } = spawnSync('cwebp', args, { encoding: 'utf8' });
  if (error?.code === 'ENOENT') fail('cwebp is not installed (macOS: brew install webp)');
  if (error || status !== 0) fail(`${file}: ${error?.message ?? stderr}`);
  const kb = (path) => `${Math.round(statSync(path).size / 1024)} kB`;
  console.log(
    `${folder}/${file} (${kb(source)}) -> ${folder}/${parse(target).base} (${kb(target)})`,
  );
}
