import imageCompression from 'browser-image-compression';

const DEFAULT_COMPRESSION = {
  maxSizeMB: 0.3,
  maxWidthOrHeight: 1200,
  useWebWorker: true,
  initialQuality: 0.8,
};

/**
 * Compresses (when applicable) and uploads an image File/Blob to ImageKit.io
 * via the `/api/imagekit` server proxy.
 *
 * @param {File|Blob} fileOrBlob
 * @param {Object} [options]
 * @param {string} [options.folder='/mn-library']
 * @param {string} [options.fileName]
 * @param {Object|null} [options.compression] - browser-image-compression options, or null to skip
 * @returns {Promise<{ url: string, fileId: string | null }>}
 */
export async function uploadImageToImageKit(fileOrBlob, options = {}) {
  const {
    folder = '/mn-library',
    fileName,
    compression = DEFAULT_COMPRESSION,
  } = options;

  let fileToUpload = fileOrBlob;
  const isCompressibleImage =
    fileOrBlob?.type?.startsWith('image/') && fileOrBlob.type !== 'image/gif';

  if (compression && isCompressibleImage) {
    try {
      fileToUpload = await imageCompression(fileOrBlob, compression);
    } catch (error) {
      console.error('Image compression error:', error);
    }
  }

  const resolvedFileName = fileName || fileOrBlob?.name || `image_${Date.now()}.jpg`;
  const formData = new FormData();
  formData.append('file', fileToUpload);
  formData.append('fileName', resolvedFileName);
  if (folder) {
    formData.append('folder', folder);
  }

  const response = await fetch('/api/imagekit', {
    method: 'POST',
    body: formData,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data?.url) {
    const message = data?.error || data?.message || 'ImageKit upload failed';
    throw new Error(message);
  }

  return {
    url: data.url,
    fileId: data.fileId || null,
  };
}
