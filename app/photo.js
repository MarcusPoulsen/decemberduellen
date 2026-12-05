export async function preparePhoto(file, { size = 800, maxLength = 950_000 } = {}) {
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
    const crop = Math.min(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = Math.min(crop, size);
    const context = canvas.getContext('2d', { alpha: false });
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, (image.naturalWidth - crop) / 2, (image.naturalHeight - crop) / 2,
      crop, crop, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.94, 0.88, 0.8, 0.7, 0.55]) {
      const photo = canvas.toDataURL('image/jpeg', quality);
      if (photo.startsWith('data:image/jpeg;base64,') && photo.length <= maxLength) return photo;
    }
    throw new Error('Billedet kunne ikke tilpasses.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
