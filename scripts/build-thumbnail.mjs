import { basename, dirname, extname, join } from 'node:path';
import { parseArgs } from 'node:util';
import sharp from 'sharp';

const SIZE = 124;

const QUALITY = 80;

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: { crop: { type: 'string' } },
});
const poster = positionals[0];

if (!poster) {
  console.error('usage: node scripts/build-thumbnail.mjs <poster> [--crop <px>]');
  process.exit(1);
}

const output = join(dirname(poster), `${basename(poster, extname(poster))}.thumb.webp`);
let image = sharp(poster);

if (values.crop) {
  const side = Number.parseInt(values.crop, 10);
  const { width, height } = await image.metadata();

  if (!(side > 0 && side <= width && side <= height)) {
    console.error(`--crop ${values.crop} does not fit the ${width}x${height} poster ${poster}`);
    process.exit(1);
  }

  image = image.extract({
    left: Math.floor((width - side) / 2),
    top: Math.floor((height - side) / 2),
    width: side,
    height: side,
  });
}

await image
  .resize(SIZE, SIZE, { fit: 'cover', position: 'centre' })
  .webp({ quality: QUALITY })
  .toFile(output);

console.log(`    thumbnail ${output}`);
