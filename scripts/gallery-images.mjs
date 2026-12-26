import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import sharp from 'sharp';

const watermarkPath = fileURLToPath(new URL('../public/pictures/watermark.png', import.meta.url));

const imageSource = async (path) => {
  if (!/\.hei[cf]$/i.test(extname(path))) return { input: path, options: {} };

  const image = await new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./decode-heic-worker.mjs', import.meta.url), {
      workerData: { path },
    });
    worker.once('message', resolve);
    worker.once('error', (error) =>
      reject(
        new Error(`HEIC/HEIF decode failed: ${error.message}. Try exporting this photo as JPEG.`, {
          cause: error,
        }),
      ),
    );
    worker.once('exit', (code) =>
      reject(new Error(`HEIC decoder exited before returning an image (${code}).`)),
    );
  });
  return {
    input: Buffer.from(image.data.buffer, image.data.byteOffset, image.data.byteLength),
    options: { raw: { width: image.width, height: image.height, channels: 4 } },
  };
};

const watermarkBuffer = async (width, scale, opacity) => {
  const resized = await sharp(watermarkPath)
    .resize({ width: Math.max(24, Math.round(width * scale)), withoutEnlargement: true })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (opacity >= 0.999) return sharp(resized.data, { raw: resized.info }).png().toBuffer();
  for (let index = 3; index < resized.data.length; index += 4) {
    resized.data[index] = Math.round(resized.data[index] * opacity);
  }
  return sharp(resized.data, { raw: resized.info }).png().toBuffer();
};

export const makeDerivatives = async (path, options) => {
  const source = await imageSource(path);
  const displayBase = await sharp(source.input, { ...source.options, failOn: 'none' })
    .rotate()
    .resize({ width: 2560, height: 2560, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 88, effort: 5 })
    .toBuffer();
  const displayInfo = await sharp(displayBase).metadata();
  let display = displayBase;

  if (options.watermark && displayInfo.width && displayInfo.height) {
    const mark = await watermarkBuffer(
      displayInfo.width,
      options.watermarkScale,
      options.watermarkOpacity,
    );
    const markInfo = await sharp(mark).metadata();
    const margin = Math.max(18, Math.round(displayInfo.width * 0.018));
    display = await sharp(displayBase)
      .composite([
        {
          input: mark,
          left: Math.max(0, displayInfo.width - (markInfo.width || 0) - margin),
          top: Math.max(0, displayInfo.height - (markInfo.height || 0) - margin),
        },
      ])
      .webp({ quality: 88, effort: 5 })
      .toBuffer();
  }

  const thumb = await sharp(source.input, { ...source.options, failOn: 'none' })
    .rotate()
    .resize({ width: 720, height: 720, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82, effort: 5 })
    .toBuffer();
  return { display, thumb, width: displayInfo.width, height: displayInfo.height };
};
