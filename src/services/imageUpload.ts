/**
 * Resizes and compresses an uploaded image file client-side into an optimized
 * data URL ready to be persisted via `/api/admin/state` without external cloud storage.
 */
export async function processImageFileForUpload(
  file: File,
  maxDimension = 960
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Выберите файл изображения (PNG, JPG или WebP).');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('Размер файла превышает 12 МБ.');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Не удалось прочитать файл изображения.'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('Пустой файл изображения.'));
        return;
      }

      const img = new Image();
      img.onerror = () => reject(new Error('Не удалось декодировать изображение.'));
      img.onload = () => {
        try {
          const nw = img.naturalWidth || 1;
          const nh = img.naturalHeight || 1;
          const scale = Math.min(1, maxDimension / Math.max(nw, nh));
          const w = Math.max(1, Math.round(nw * scale));
          const h = Math.max(1, Math.round(nh * scale));

          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(src);
            return;
          }
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, w, h);

          // Keep alpha channel for PNG/WebP portraits; compress opaque photos to JPEG
          const keepAlpha = file.type === 'image/png' || file.type === 'image/webp';
          const out = keepAlpha
            ? canvas.toDataURL('image/webp', 0.88)
            : canvas.toDataURL('image/jpeg', 0.86);
          resolve(out);
        } catch {
          resolve(src);
        }
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}
