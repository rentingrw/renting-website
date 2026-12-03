const KIGALI_RATE_DISTRICTS = new Set(['gasabo', 'kicukiro', 'nyarugenge', 'kigali']);

/** Gasabo, Kicukiro, and Nyarugenge are priced as Kigali, not as separate districts. */
export function rateCityLabel(city: string): string {
  const trimmed = city.trim();
  if (!trimmed) return 'Kigali';
  return KIGALI_RATE_DISTRICTS.has(trimmed.toLowerCase()) ? 'Kigali' : trimmed;
}

export function inCityRateLabel(city: string): string {
  return `In ${rateCityLabel(city)}`;
}

export function outsideCityRateLabel(city: string): string {
  return `Outside ${rateCityLabel(city)}`;
}

export type PriceRange = { min: number; max: number };

/** Public search/detail may hide exact rates and return approximate bands. */
export type CarDailyRateApproxRanges = {
  inCity?: PriceRange;
  outsideCity?: PriceRange;
  /** Legacy API shape (pre listing-city migration). */
  kigali?: PriceRange;
  countryside?: PriceRange;
};

export function pickInCityDailyApproxRange(ranges?: CarDailyRateApproxRanges | null): PriceRange | undefined {
  if (!ranges) return undefined;
  return ranges.inCity ?? ranges.kigali;
}

export function formatRwf(amount: number): string {
  return new Intl.NumberFormat('en-RW', {
    style: 'currency',
    currency: 'RWF',
    maximumFractionDigits: 0,
  }).format(amount);
}

export function formatRwfRange(min: number, max: number): string {
  return `${formatRwf(min)} to ${formatRwf(max)}`;
}

export function formatCarDailyPriceLabel(input: {
  dailyRateInCityRwf?: number | null;
  approximateDailyRateRangeRwf?: CarDailyRateApproxRanges | null;
}): string | null {
  if (input.dailyRateInCityRwf != null && !Number.isNaN(input.dailyRateInCityRwf)) {
    return formatRwf(input.dailyRateInCityRwf);
  }
  const inCity = pickInCityDailyApproxRange(input.approximateDailyRateRangeRwf);
  if (inCity) return formatRwf(inCity.min);
  return null;
}

/** Admin tables — plain number, no currency symbol. */
export function formatRwfPlain(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return '—';
  return new Intl.NumberFormat('en-RW').format(n);
}
