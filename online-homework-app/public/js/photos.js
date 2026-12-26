// Photos are made smaller on the device first, so they send quickly from home.
const SIDE = 1600;
export async function shrink(file) {
  const url = URL.createObjectURL(file);
  try {
    // An <img> turns a photo the right way up on every browser in use here.
    const image = await new Promise((resolve, reject) => { const node = new Image(); node.onload = () => resolve(node); node.onerror = reject; node.src = url; });
    const scale = Math.min(1, SIDE / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const pen = canvas.getContext('2d');
    pen.fillStyle = '#fff'; pen.fillRect(0, 0, canvas.width, canvas.height);
    pen.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.82));
    canvas.width = canvas.height = 0; // iPads keep the memory otherwise.
    if (!blob) throw Error('canvas');
    return blob;
  } finally { URL.revokeObjectURL(url); }
}
