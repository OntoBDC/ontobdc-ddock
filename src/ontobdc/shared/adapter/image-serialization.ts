/** The side, in pixels, of the square a serialized image is cut to: enough for a portrait, small enough to live in a field. */
const SIDE = 256;
const QUALITY = 0.85;
const TYPES = 'image/jpeg,image/png,image/webp';

/** Opens the dialog of the browser for one image on the computer of the person; none when it is cancelled. */
export function pickImage(): Promise<File | undefined> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = TYPES;
    input.hidden = true;
    document.body.append(input);
    const answer = (file: File | undefined): void => {
      input.remove();
      resolve(file);
    };
    input.addEventListener('cancel', () => answer(undefined), { once: true });
    input.addEventListener('change', () => answer(input.files?.[0]), { once: true });
    input.click();
  });
}

/**
 * The image as a JPEG `data:` URI: the square at its center, scaled down to the side of a serialized image. What the file
 * carried besides the pixels (place, camera, date) is not kept. Nothing is sent anywhere.
 *
 * Raises:
 *   Error: the browser cannot read the file as an image, or cannot draw it.
 */
export async function serializeImage(file: File): Promise<string> {
  const image = await createImageBitmap(file);
  try {
    const crop = Math.min(image.width, image.height);
    const side = Math.min(SIDE, crop);
    const canvas = document.createElement('canvas');
    canvas.width = side;
    canvas.height = side;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('The browser cannot draw the image.');
    // JPEG has no transparency: what is transparent in the file is white, not black.
    context.fillStyle = '#fff';
    context.fillRect(0, 0, side, side);
    context.drawImage(image, (image.width - crop) / 2, (image.height - crop) / 2, crop, crop, 0, 0, side, side);
    return canvas.toDataURL('image/jpeg', QUALITY);
  } finally {
    image.close();
  }
}
