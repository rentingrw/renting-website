/** Approximate city centers when a listing has no GPS pin yet. Kept in sync with the API map data. */
const CITY_COORDS: Record<string, { latitude: number; longitude: number }> = {
  kigali: { latitude: -1.9441, longitude: 30.0619 },
  musanze: { latitude: -1.4998, longitude: 29.635 },
  ruhengeri: { latitude: -1.4998, longitude: 29.635 },
  rubavu: { latitude: -1.7028, longitude: 29.256 },
  gisenyi: { latitude: -1.7028, longitude: 29.256 },
  rusizi: { latitude: -2.4833, longitude: 28.9075 },
  cyangugu: { latitude: -2.4833, longitude: 28.9075 },
  kamembe: { latitude: -2.4833, longitude: 28.9075 },
  karongi: { latitude: -2.1503, longitude: 29.348 },
  kibuye: { latitude: -2.1503, longitude: 29.348 },
  huye: { latitude: -2.5967, longitude: 29.7394 },
  butare: { latitude: -2.5967, longitude: 29.7394 },
  muhanga: { latitude: -2.0811, longitude: 29.743 },
  gitarama: { latitude: -2.0811, longitude: 29.743 },
  nyagatare: { latitude: -1.2975, longitude: 30.326 },
  rwamagana: { latitude: -1.9487, longitude: 30.4347 },
  kayonza: { latitude: -1.869, longitude: 30.658 },
  ngoma: { latitude: -2.145, longitude: 30.543 },
  kibungo: { latitude: -2.1606, longitude: 30.5428 },
  gicumbi: { latitude: -1.578, longitude: 30.067 },
  byumba: { latitude: -1.5761, longitude: 30.0675 },
  nyanza: { latitude: -2.3514, longitude: 29.7509 },
  rulindo: { latitude: -1.749, longitude: 30.053 },
  nyamagabe: { latitude: -2.48, longitude: 29.556 },
  kamonyi: { latitude: -1.945, longitude: 29.902 },
  ngororero: { latitude: -1.868, longitude: 29.654 },
  kirehe: { latitude: -2.442, longitude: 30.782 },
  burera: { latitude: -1.559, longitude: 29.72 },
};

export function coordsForRwandaCity(city?: string | null): { latitude: number; longitude: number } | null {
  if (!city?.trim()) return null;
  const normalized = city
    .trim()
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!normalized || normalized.length < 3) return null;

  const exact = CITY_COORDS[normalized];
  if (exact) return exact;

  for (const [name, coords] of Object.entries(CITY_COORDS)) {
    if (normalized.includes(name)) return coords;
    if (normalized.length >= 4 && name.includes(normalized)) return coords;
  }
  return null;
}

export function resolveMapCoordinates(
  latitude: number | null | undefined,
  longitude: number | null | undefined,
  listingCity?: string | null,
  address?: string | null,
): { latitude?: number; longitude?: number } {
  const lat = latitude != null ? Number(latitude) : NaN;
  const lng = longitude != null ? Number(longitude) : NaN;
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    return { latitude: lat, longitude: lng };
  }
  const fromCity = coordsForRwandaCity(listingCity ?? address);
  if (fromCity) return fromCity;
  return {};
}