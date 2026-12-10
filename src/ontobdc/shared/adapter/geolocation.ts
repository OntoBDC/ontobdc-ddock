const DECIMALS = 6;
const TIMEOUT_MS = 15000;

/**
 * Where the person is now, as the text of two coordinates, latitude and longitude, with the point that maps take as they are:
 * `-23.550520, -46.633308`. The browser asks the person for permission the first time.
 *
 * Raises:
 *   Error: the browser has no geolocation, or it could not be read (denied, not available, or it took too long); the message
 *     is the reason.
 */
export function currentCoordinates(): Promise<string> {
  if (!('geolocation' in navigator)) return Promise.reject(new Error('this browser has no geolocation'));
  return new Promise<string>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve(`${coords.latitude.toFixed(DECIMALS)}, ${coords.longitude.toFixed(DECIMALS)}`),
      (error) => reject(new Error(error.message)),
      { enableHighAccuracy: true, timeout: TIMEOUT_MS, maximumAge: 0 },
    );
  });
}
