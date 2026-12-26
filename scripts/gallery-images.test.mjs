import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { makeDerivatives } from './gallery-images.mjs';

test('folder imports preserve originals and orient display images and thumbnails', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'gallery 照片 '));
  assert.ok(resolve(directory).startsWith(`${resolve(tmpdir())}${sep}`));
  t.after(() => rm(directory, { recursive: true, force: true, maxRetries: 3 }));
  const path = join(directory, 'portrait.jpg');
  const original = await sharp({
    create: { width: 900, height: 600, channels: 3, background: '#ae735b' },
  })
    .jpeg()
    .withMetadata({ orientation: 6 })
    .toBuffer();
  await writeFile(path, original);
  const result = await makeDerivatives(path, {
    watermark: true,
    watermarkScale: 0.065,
    watermarkOpacity: 0.5,
  });
  assert.deepEqual([result.width, result.height], [600, 900]);
  assert.equal((await sharp(result.display).metadata()).format, 'webp');
  const thumbnail = await sharp(result.thumb).metadata();
  assert.deepEqual([thumbnail.width, thumbnail.height], [480, 720]);
  assert.deepEqual(await readFile(path), original);
});

test('an invalid HEIC fails in its worker with an actionable message and preserves the original', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'gallery HEIC '));
  assert.ok(resolve(directory).startsWith(`${resolve(tmpdir())}${sep}`));
  t.after(() => rm(directory, { recursive: true, force: true, maxRetries: 3 }));
  const path = join(directory, 'invalid.HEIC');
  const original = Buffer.from('not a HEIC image');
  await writeFile(path, original);
  await assert.rejects(
    makeDerivatives(path, { watermark: false }),
    /HEIC\/HEIF decode failed:.*JPEG/,
  );
  assert.deepEqual(await readFile(path), original);
});
