import type { SearchCar, SearchDriver, SearchTaxi } from '@/lib/api';
import { RWANDA_MAJOR_CITIES } from '@/lib/rwanda-cities';

export type BoardKind = 'all' | 'cars' | 'drivers' | 'taxi';
export type BoardGroupBy = 'kind' | 'city' | 'budget';
export type BoardSort = 'recommended' | 'price_asc' | 'price_desc';
export type BudgetBand = 'low' | 'mid' | 'high' | 'call';

type BoardItemBase = {
  id: string;
  /** Major cities this listing serves; the first one is where it is based. */
  cities: string[];
  pricePerDay: number | null;
  available: boolean;
  verified: boolean;
  hasPhoto: boolean;
};

export type BoardItem =
  | (BoardItemBase & { kind: 'car'; car: SearchCar })
  | (BoardItemBase & { kind: 'driver'; driver: SearchDriver })
  | (BoardItemBase & { kind: 'taxi'; taxi: SearchTaxi });

export type BoardGroup = {
  id: string;
  items: BoardItem[];
};

export const BUDGET_LOW_MAX_RWF = 30_000;
export const BUDGET_MID_MAX_RWF = 60_000;

/** Districts, old town names and Kigali neighbourhoods people type instead of the city. */
const CITY_ALIASES: Record<string, string[]> = {
  Kigali: [
    'gasabo',
    'kicukiro',
    'nyarugenge',
    'kanombe',
    'remera',
    'kimironko',
    'kacyiru',
    'gisozi',
    'nyamirambo',
    'gikondo',
    'kibagabaga',
  ],
  Musanze: ['ruhengeri'],
  Rubavu: ['gisenyi'],
  Rusizi: ['cyangugu', 'kamembe'],
  Karongi: ['kibuye'],
  Huye: ['butare'],
  Muhanga: ['gitarama'],
  Gicumbi: ['byumba'],
  Ngoma: ['kibungo'],
  Bugesera: ['nyamata'],
};

const CITY_PATTERNS: { city: string; pattern: RegExp }[] = RWANDA_MAJOR_CITIES.map((city) => {
  const names = [city.toLowerCase(), ...(CITY_ALIASES[city] ?? [])];
  return { city, pattern: new RegExp(`\\b(?:${names.join('|')})\\b`, 'i') };
});

/** Every major city named in free text, in the order of the major-city list. */
export function citiesFromText(text: string | null | undefined): string[] {
  if (!text) return [];
  return CITY_PATTERNS.filter(({ pattern }) => pattern.test(text)).map(({ city }) => city);
}

export function cityFromText(text: string | null | undefined): string | null {
  return citiesFromText(text)[0] ?? null;
}

function uniqueCities(lists: string[][]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const list of lists) {
    for (const city of list) {
      if (!seen.has(city)) {
        seen.add(city);
        out.push(city);
      }
    }
  }
  return out;
}

function carDailyPrice(car: SearchCar): number | null {
  if (car.dailyRateInCityRwf != null && !Number.isNaN(car.dailyRateInCityRwf)) return car.dailyRateInCityRwf;
  const range = car.approximateDailyRateRangeRwf?.inCity ?? car.approximateDailyRateRangeRwf?.kigali;
  return range?.min ?? null;
}

function driverDailyPrice(driver: SearchDriver): number | null {
  if (driver.dailyRateRwf != null && !Number.isNaN(driver.dailyRateRwf)) return driver.dailyRateRwf;
  return driver.approximateRateRangeRwf?.daily?.min ?? null;
}

export function buildBoardItems(cars: SearchCar[], drivers: SearchDriver[], taxis: SearchTaxi[]): BoardItem[] {
  const carItems: BoardItem[] = cars.map((car) => {
    // The listing district is the reliable signal; the address can name a sector that shares a city name.
    const fromDistrict = citiesFromText(car.listingCity);
    return {
      kind: 'car',
      id: car.id,
      cities: fromDistrict.length > 0 ? fromDistrict : citiesFromText(car.locationText),
      pricePerDay: carDailyPrice(car),
      available: !car.isBookedNow && car.status !== 'booked',
      verified: Boolean(car.verified),
      hasPhoto: (car.photos?.length ?? 0) > 0,
      car,
    };
  });

  const driverItems: BoardItem[] = drivers.map((driver) => ({
    kind: 'driver',
    id: driver.id,
    cities: uniqueCities([citiesFromText(driver.primaryCity), ...(driver.serviceAreas ?? []).map(citiesFromText)]),
    pricePerDay: driverDailyPrice(driver),
    available: !driver.isBookedNow,
    verified: Boolean(driver.verified),
    hasPhoto: Boolean(driver.profilePhotoUrl),
    driver,
  }));

  const taxiItems: BoardItem[] = taxis.map((taxi) => ({
    kind: 'taxi',
    id: taxi.id,
    cities: uniqueCities([citiesFromText(taxi.city), citiesFromText(taxi.workLocationText)]),
    pricePerDay: null,
    available: taxi.status !== 'booked',
    verified: false,
    hasPhoto: Boolean(taxi.profilePhotoUrl ?? taxi.photoUrl ?? taxi.photos?.[0]),
    taxi,
  }));

  return [...carItems, ...driverItems, ...taxiItems];
}

const KIND_OF_ITEM: Record<BoardItem['kind'], Exclude<BoardKind, 'all'>> = {
  car: 'cars',
  driver: 'drivers',
  taxi: 'taxi',
};

export function boardKindOf(item: BoardItem): Exclude<BoardKind, 'all'> {
  return KIND_OF_ITEM[item.kind];
}

export type BoardFilters = {
  kind: BoardKind;
  city: string | null;
  availableOnly: boolean;
};

export function filterBoardItems(items: BoardItem[], filters: BoardFilters): BoardItem[] {
  return items.filter((item) => {
    if (filters.kind !== 'all' && boardKindOf(item) !== filters.kind) return false;
    if (filters.city && !item.cities.includes(filters.city)) return false;
    if (filters.availableOnly && !item.available) return false;
    return true;
  });
}

export type BoardCounts = Record<BoardKind, number>;

export function countBoardKinds(items: BoardItem[]): BoardCounts {
  const counts: BoardCounts = { all: items.length, cars: 0, drivers: 0, taxi: 0 };
  for (const item of items) counts[boardKindOf(item)] += 1;
  return counts;
}

/** Listings per city, counting a listing once for every city it serves. */
export function countBoardCities(items: BoardItem[]): Map<string, BoardCounts> {
  const map = new Map<string, BoardCounts>();
  for (const item of items) {
    for (const city of item.cities) {
      const counts = map.get(city) ?? { all: 0, cars: 0, drivers: 0, taxi: 0 };
      counts.all += 1;
      counts[boardKindOf(item)] += 1;
      map.set(city, counts);
    }
  }
  return map;
}

export function budgetBandOf(item: BoardItem): BudgetBand {
  if (item.pricePerDay == null) return 'call';
  if (item.pricePerDay < BUDGET_LOW_MAX_RWF) return 'low';
  if (item.pricePerDay <= BUDGET_MID_MAX_RWF) return 'mid';
  return 'high';
}

export function sortBoardItems(items: BoardItem[], sort: BoardSort): BoardItem[] {
  const list = [...items];
  if (sort === 'recommended') {
    const score = (item: BoardItem) => (item.available ? 4 : 0) + (item.verified ? 2 : 0) + (item.hasPhoto ? 1 : 0);
    // Array.prototype.sort is stable, so equal scores keep the order the API returned.
    return list.sort((a, b) => score(b) - score(a));
  }
  const direction = sort === 'price_asc' ? 1 : -1;
  return list.sort((a, b) => {
    if (a.pricePerDay == null && b.pricePerDay == null) return 0;
    if (a.pricePerDay == null) return 1;
    if (b.pricePerDay == null) return -1;
    return (a.pricePerDay - b.pricePerDay) * direction;
  });
}

const KIND_ORDER: Exclude<BoardKind, 'all'>[] = ['cars', 'drivers', 'taxi'];
const BUDGET_ORDER: BudgetBand[] = ['low', 'mid', 'high', 'call'];
export const OTHER_CITY_GROUP = 'other';

/** Splits already filtered and sorted items into the groups shown on the board. */
export function groupBoardItems(items: BoardItem[], groupBy: BoardGroupBy): BoardGroup[] {
  const buckets = new Map<string, BoardItem[]>();
  const push = (id: string, item: BoardItem) => {
    const list = buckets.get(id) ?? [];
    list.push(item);
    buckets.set(id, list);
  };

  for (const item of items) {
    if (groupBy === 'kind') push(boardKindOf(item), item);
    else if (groupBy === 'budget') push(budgetBandOf(item), item);
    else push(item.cities[0] ?? OTHER_CITY_GROUP, item);
  }

  let order: string[];
  if (groupBy === 'kind') order = KIND_ORDER;
  else if (groupBy === 'budget') order = BUDGET_ORDER;
  else {
    order = [...buckets.keys()]
      .filter((id) => id !== OTHER_CITY_GROUP)
      .sort((a, b) => (buckets.get(b)?.length ?? 0) - (buckets.get(a)?.length ?? 0) || a.localeCompare(b));
    order.push(OTHER_CITY_GROUP);
  }

  return order
    .filter((id) => (buckets.get(id)?.length ?? 0) > 0)
    .map((id) => ({ id, items: buckets.get(id) ?? [] }));
}
