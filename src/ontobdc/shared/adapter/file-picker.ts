/** Opens the dialog of the browser with the input made by `configure`, and answers the files picked: none when it is cancelled. */
function choose(configure: (input: HTMLInputElement) => void): Promise<File[]> {
  return new Promise<File[]>((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    configure(input);
    input.hidden = true;
    document.body.append(input);
    input.addEventListener('cancel', () => {
      input.remove();
      resolve([]);
    }, { once: true });
    input.addEventListener('change', () => {
      const files = Array.from(input.files ?? []);
      input.remove();
      resolve(files);
    }, { once: true });
    input.click();
  });
}

/**
 * Opens the dialog of the browser to pick one or more files on the computer of the person, and answers the files picked: none
 * when the dialog is cancelled. Nothing is sent anywhere.
 */
export function pickFiles(): Promise<File[]> {
  return choose((input) => { input.multiple = true; });
}

const EXTENSIONS: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/heic': 'heic', 'image/heif': 'heif', 'image/webp': 'webp' };

/**
 * Opens the camera of the device for a photo, and answers it as a file named after the moment it was taken, or none when the
 * person gives it up. The name is made here because some devices call every photo the same. Where the browser has no camera to
 * open for it (a computer), the dialog asks for a picture instead.
 *
 * Raises:
 *   Error: the photo is of a type that has no extension known here.
 */
export async function takePhoto(): Promise<File[]> {
  const [photo] = await choose((input) => {
    input.accept = 'image/*';
    input.setAttribute('capture', 'environment');
  });
  if (!photo) return [];
  const extension = EXTENSIONS[photo.type];
  if (!extension) throw new Error(`A photo of the type "${photo.type}" cannot be named: its extension is not known.`);
  const taken = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
  return [new File([photo], `photo-${taken}.${extension}`, { type: photo.type })];
}
