import { Prisma } from '@prisma/client';

/** Major marketplace cities and local names people search with. */
const CITY_ALIASES: Record<string, string[]> = {
  Kigali: ['gasabo', 'kicukiro', 'nyarugenge', 'kanombe', 'remera', 'kimironko', 'kacyiru', 'gisozi', 'nyamirambo', 'gikondo', 'kibagabaga'],
  Musanze: ['ruhengeri'],
  Rubavu: ['gisenyi'],
  Rusizi: ['cyangugu', 'kamembe'],
  Karongi: ['kibuye'],
  Huye: ['butare'],
  Muhanga: ['gitarama'],
  Gicumbi: ['byumba'],
  Ngoma: ['kibungo'],
  Bugesera: ['nyamata'],
  Nyagatare: [],
  Rwamagana: [],
  Kayonza: [],
  Nyanza: [],
  Rulindo: [],
  Nyamagabe: [],
  Kamonyi: [],
  Ngororero: [],
  Kirehe: [],
  Burera: [],
};

const MAJOR_CITIES = Object.keys(CITY_ALIASES);

function normalizeToken(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-z\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Map a free-text location query to a major city label when we recognize it. */
export function canonicalRwandaCity(input?: string | null): string | null {
  if (!input?.trim()) return null;
  const normalized = normalizeToken(input);
  if (!normalized) return null;

  for (const city of MAJOR_CITIES) {
    if (normalized === city.toLowerCase()) return city;
  }

  for (const city of MAJOR_CITIES) {
    const aliases = CITY_ALIASES[city] ?? [];
    const tokens = [city.toLowerCase(), ...aliases];
    if (tokens.some((token) => normalized === token || normalized.includes(token))) return city;
  }

  return null;
}

export function citySearchNeedles(canonicalCity: string): string[] {
  const aliases = CITY_ALIASES[canonicalCity] ?? [];
  return [canonicalCity.toLowerCase(), ...aliases];
}

/** Case-insensitive substring match for a single text column. */
export function sqlTextMatchesCity(column: Prisma.Sql, canonicalCity: string): Prisma.Sql {
  const needles = citySearchNeedles(canonicalCity);
  return Prisma.sql`(${Prisma.join(
    needles.map((needle) => Prisma.sql`lower(${column}) LIKE ${`%${needle}%`}`),
    ' OR ',
  )})`;
}

export function sqlCarListingInCity(canonicalCity: string): Prisma.Sql {
  return Prisma.sql`(
    ${sqlTextMatchesCity(Prisma.sql`coalesce(cl.listing_city, '')`, canonicalCity)}
    OR ${sqlTextMatchesCity(Prisma.sql`coalesce(cl.location_text, '')`, canonicalCity)}
  )`;
}

export function sqlDriverServesCity(canonicalCity: string): Prisma.Sql {
  return Prisma.sql`(
    ${sqlTextMatchesCity(Prisma.sql`coalesce(dp.primary_city, '')`, canonicalCity)}
    OR EXISTS (
      SELECT 1 FROM unnest(dp.service_areas) AS area
      WHERE ${sqlTextMatchesCity(Prisma.sql`coalesce(area, '')`, canonicalCity)}
    )
  )`;
}

export function sqlTransmissionMatches(column: Prisma.Sql, value: string): Prisma.Sql {
  return Prisma.sql`(
    lower(coalesce(${column}, '')) = lower(${value})
    OR lower(coalesce(${column}, '')) = 'both'
  )`;
}