import sharp from 'sharp';

// The API runs on a small instance: one image at a time, nothing held in memory.
sharp.concurrency(1);
sharp.cache(false);

let queue: Promise<unknown> = Promise.resolve();

/** A 640px-wide WebP of a photo, a few tens of KB instead of several MB. */
export function makeThumbnail(original: Buffer): Promise<Buffer> {
  const job = queue.then(() =>
    sharp(original)
      .rotate() // honour the phone's orientation tag
      .resize({ width: 640, height: 640, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 72 })
      .toBuffer(),
  );
  queue = job.catch(() => undefined);
  return job;
}

export const thumbnailKey = (s3Key: string) => `thumbs/${s3Key}.webp`;
