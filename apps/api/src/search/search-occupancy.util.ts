import { Prisma } from '@prisma/client';

/** Must stay aligned with `BLOCKING_BOOKING_STATUSES` in booking-desk.util.ts */
const BLOCKING = Prisma.sql`'confirmed', 'active', 'disputed'`;

/** Car is not blocked by listing status or a current/future blocking booking. */
export function sqlCarIsAvailableNow(): Prisma.Sql {
  return Prisma.sql`
    cl.status != 'booked'::"ListingStatus"
    AND NOT EXISTS (
      SELECT 1
      FROM car_bookings cb_now
      WHERE cb_now.listing_id = cl.id
        AND cb_now.status IN (${BLOCKING})
        AND cb_now.end_date > NOW()
    )
  `;
}

/** Car is free for the trip window (matches overlap logic in isBookedNow). */
export function sqlCarIsFreeForTripWindow(start: Date, endExclusive: Date): Prisma.Sql {
  return Prisma.sql`
  NOT EXISTS (
    SELECT 1
    FROM car_bookings cb_range
    WHERE cb_range.listing_id = cl.id
      AND cb_range.status IN (${BLOCKING})
      AND cb_range.start_date < ${endExclusive}
      AND cb_range.end_date > ${start}
  )
  `;
}

export function sqlDriverIsAvailableNow(): Prisma.Sql {
  return Prisma.sql`
    dp.marketplace_visibility != 'booked'::"MarketplaceVisibility"
    AND NOT EXISTS (
      SELECT 1
      FROM driver_bookings db_now
      WHERE db_now.driver_id = dp.user_id
        AND db_now.status IN (${BLOCKING})
        AND db_now.end_at > NOW()
    )
  `;
}

export function sqlDriverIsFreeForTripWindow(start: Date, endExclusive: Date): Prisma.Sql {
  return Prisma.sql`
  NOT EXISTS (
    SELECT 1
    FROM driver_bookings db_range
    WHERE db_range.driver_id = dp.user_id
      AND db_range.status IN (${BLOCKING})
      AND db_range.start_at < ${endExclusive}
      AND db_range.end_at > ${start}
  )
  `;
}