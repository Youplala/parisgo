const observatoirePhoto = /^(observatoire-photo\.paris|opppp\.cartes\.xyz)\/uploads\/opppp\/images\/elements\/[a-z\d._%-]+\.(?:png|jpe?g)$/i;
const archivePhoto = /^bibliotheques-specialisees\.paris\.fr\/in\/dz\/thumb\/(256|512)\/[a-z\d_/-]+\.jpg$/i;
const imageTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
export const PHOTO_WIDTH = 1600;

export const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
export const error = (code, status) => json({ error: code }, status);

export async function requestBody(request) {
  if (request.headers.get('Content-Type')?.split(';')[0] !== 'application/json') return null;
  const body = await request.text();
  if (body.length > 16384) return null;
  try { return JSON.parse(body); } catch { return null; }
}

function photoResponse(body, type) {
  return new Response(body, { headers: {
    'Content-Type': type,
    'Cache-Control': 'private, no-store',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'X-Content-Type-Options': 'nosniff',
  } });
}

const photoType = (response) => {
  const type = response?.ok && response.headers.get('Content-Type')?.split(';')[0];
  return imageTypes.has(type) ? type : null;
};

/** Secours si Photon refuse une photo : Cloudflare réduit l’original et retire sa position. */
async function resizePhoto(images, imageSource) {
  try {
    const original = await fetch('https://' + imageSource, {
      redirect: 'manual', signal: AbortSignal.timeout(9000),
      // Un mois en mémoire : un salon ou la partie du jour ne retélécharge pas la même photo à l’Observatoire.
      cf: { cacheTtlByStatus: { '200-299': 2592000, '300-599': 0 } },
    });
    if (!photoType(original)) {
      await original.body?.cancel();
      return error('photo_unavailable', 502);
    }
    const resized = await images.input(original.body).transform({ width: PHOTO_WIDTH, fit: 'scale-down' })
      .output({ format: 'image/webp', quality: 85 });
    return photoResponse(resized.image(), 'image/webp');
  } catch { return error('photo_unavailable', 502); }
}

export async function relayPhoto(images, source, crop, width = PHOTO_WIDTH) {
  if (!source || !(observatoirePhoto.test(source) || archivePhoto.test(source))) return error('photo_unavailable', 404);

  // Photon retire les métadonnées et applique l’orientation avant le redimensionnement.
  const params = new URLSearchParams({ ssl: '1', w: String(width), strip: 'all' });
  if (crop) params.set('crop', crop);
  // The new Observatoire website does not serve the original upload directory.
  // Use its working upload host instead of relying on old Photon cache entries.
  const imageSource = source.replace(/^observatoire-photo\.paris\/uploads\//, 'opppp.cartes.xyz/uploads/');
  const upstream = await fetch('https://i0.wp.com/' + imageSource + '?' + params, {
    redirect: 'manual', signal: AbortSignal.timeout(9000),
  }).catch(() => null);
  const type = photoType(upstream);
  if (type) return photoResponse(upstream.body, type);
  await upstream?.body?.cancel();
  // Le secours ne recadre pas : le joker ciblé reste alors indisponible, sans coûter de points.
  // La Bibliothèque historique refuse les accès directs : seul l’Observatoire est concerné.
  return crop || !observatoirePhoto.test(source) ? error('photo_unavailable', 502) : resizePhoto(images, imageSource);
}
