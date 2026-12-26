import { readFile } from 'node:fs/promises';
import { parentPort, workerData } from 'node:worker_threads';
import decode from 'heic-decode';

// libheif applies HEIF orientation transforms while decoding. Transfer the RGBA
// pixels directly, avoiding an intermediate JPEG and its extra quality loss.
const { width, height, data } = await decode({ buffer: await readFile(workerData.path) });
parentPort.postMessage({ width, height, data }, [data.buffer]);
