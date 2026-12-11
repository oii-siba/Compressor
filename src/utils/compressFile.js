export function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

function compressImageWithCanvas(file, { quality, outputFormat, maxWidth }) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;

      if (maxWidth && width > maxWidth) {
        const ratio = maxWidth / width;
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);

      let mimeType = file.type;
      let ext = file.name.split('.').pop();

      if (outputFormat === 'webp') {
        mimeType = 'image/webp';
        ext = 'webp';
      } else if (outputFormat === 'jpeg') {
        mimeType = 'image/jpeg';
        ext = 'jpg';
      } else if (mimeType === 'image/png' && quality < 0.95) {
        // Canvas toBlob ignores quality for PNG; convert to webp only if user chose non-original,
        // otherwise keep PNG dimensions/canvas re-encode.
        mimeType = 'image/png';
      }

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            reject(new Error('Image compression failed'));
            return;
          }
          const baseName = file.name.replace(/\.[^/.]+$/, '');
          const compressedName = `${baseName}-compressed.${ext}`;
          resolve({
            blob,
            name: compressedName,
            size: blob.size,
          });
        },
        mimeType,
        quality
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not load image'));
    };

    img.src = url;
  });
}

async function compressWithGzipStream(file) {
  if (typeof CompressionStream === 'undefined') {
    return {
      blob: file,
      name: file.name,
      size: file.size,
    };
  }

  const stream = file.stream().pipeThrough(new CompressionStream('gzip'));
  const blob = await new Response(stream).blob();
  return {
    blob,
    name: `${file.name}.gz`,
    size: blob.size,
  };
}

export async function compressFile(file, settings) {
  const isImage = ['image/jpeg', 'image/png', 'image/webp'].includes(file.type);

  if (isImage) {
    const result = await compressImageWithCanvas(file, settings);
    // If re-encoding didn't shrink a PNG/JPEG, try gzip fallback only if original was kept
    if (result.size >= file.size && settings.outputFormat === 'original') {
      return {
        blob: file,
        name: file.name,
        size: file.size,
        alreadyOptimized: true,
      };
    }
    return result;
  }

  return compressWithGzipStream(file);
}
