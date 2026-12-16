// Utility to extract clean, crisp, dark-ink transparent PNG signatures from scanned/photographed paper signatures

const cleanedSignatureCache = new Map<string, string>();

export const getCachedCleanedSignature = (src?: string, inkHex: string = '#0F2547'): string | undefined => {
  if (!src) return undefined;
  return cleanedSignatureCache.get(`${src}__${inkHex}`);
};

export const cleanSignatureImage = (src: string, inkHex: string = '#0F2547'): Promise<string> => {
  if (!src) return Promise.resolve('');
  // Already processed transparent PNG cache hit
  const cacheKey = `${src}__${inkHex}`;
  const cached = cleanedSignatureCache.get(cacheKey);
  if (cached) return Promise.resolve(cached);

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const maxW = 600;
        const maxH = 260;
        const scale = Math.min(2.2, maxW / Math.max(1, img.width), maxH / Math.max(1, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          resolve(src);
          return;
        }

        ctx.drawImage(img, 0, 0, w, h);
        const imageData = ctx.getImageData(0, 0, w, h);
        const data = imageData.data;

        // Parse target dark ink RGB
        const cleanHex = inkHex.replace('#', '');
        const inkR = parseInt(cleanHex.slice(0, 2), 16) || 15;
        const inkG = parseInt(cleanHex.slice(2, 4), 16) || 37;
        const inkB = parseInt(cleanHex.slice(4, 6), 16) || 71;

        // Sample border pixels to estimate paper background luminance
        let borderLumSum = 0;
        let borderCount = 0;
        for (let x = 0; x < w; x += 2) {
          for (const y of [0, 1, h - 2, h - 1]) {
            if (y < 0 || y >= h) continue;
            const i = (y * w + x) * 4;
            if (data[i + 3] > 20) {
              borderLumSum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
              borderCount++;
            }
          }
        }
        const paperLum = borderCount > 0 ? Math.max(195, borderLumSum / borderCount) : 244;
        const whiteCutoff = Math.min(234, paperLum - 20);

        let minX = w;
        let minY = h;
        let maxX = -1;
        let maxY = -1;

        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const idx = (y * w + x) * 4;
            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];
            const origA = data[idx + 3];

            if (origA < 15) {
              data[idx + 3] = 0;
              continue;
            }

            const lum = 0.299 * r + 0.587 * g + 0.114 * b;

            if (lum >= whiteCutoff) {
              // Remove paper background & compression halo completely
              data[idx + 3] = 0;
            } else {
              // Strengthen thin/faint pen strokes cleanly into crisp dark ink
              const darkness = Math.min(1, Math.max(0, (whiteCutoff - lum) / Math.max(40, whiteCutoff - 95)));
              const boostedAlpha = Math.round(Math.min(255, Math.pow(darkness, 0.42) * 255 * (origA / 255)));

              if (boostedAlpha < 22) {
                data[idx + 3] = 0;
              } else {
                // Use rich target ink color for clean vector-like look on certificate paper
                const blend = 0.88;
                data[idx] = Math.round(inkR * blend + r * 0.15 * (1 - blend));
                data[idx + 1] = Math.round(inkG * blend + g * 0.15 * (1 - blend));
                data[idx + 2] = Math.round(inkB * blend + b * 0.15 * (1 - blend));
                data[idx + 3] = boostedAlpha;

                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
              }
            }
          }
        }

        ctx.putImageData(imageData, 0, 0);

        // Auto-crop whitespace around signature ink
        if (maxX >= minX && maxY >= minY) {
          const pad = 6;
          const cropX = Math.max(0, minX - pad);
          const cropY = Math.max(0, minY - pad);
          const cropW = Math.min(w - cropX, maxX - minX + 1 + pad * 2);
          const cropH = Math.min(h - cropY, maxY - minY + 1 + pad * 2);

          const outCanvas = document.createElement('canvas');
          outCanvas.width = cropW;
          outCanvas.height = cropH;
          const outCtx = outCanvas.getContext('2d');
          if (outCtx) {
            outCtx.drawImage(canvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
            const result = outCanvas.toDataURL('image/png');
            cleanedSignatureCache.set(cacheKey, result);
            resolve(result);
            return;
          }
        }

        const fallbackResult = canvas.toDataURL('image/png');
        cleanedSignatureCache.set(cacheKey, fallbackResult);
        resolve(fallbackResult);
      } catch (e) {
        resolve(src);
      }
    };
    img.onerror = () => resolve(src);
    img.src = src;
  });
};
