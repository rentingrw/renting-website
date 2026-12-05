import { ListingStatus, MarketplaceVisibility } from '@prisma/client';

import { prisma } from '../database/prisma';
import { BLOCKING_BOOKING_STATUSES } from './booking-desk.util';

export function billableRentalDays(start: Date, end: Date): number {
  const ms = end.getTime() - start.getTime();
  if (!Number.isFinite(ms) || ms <= 0) return 1;
  const wholeDays = Math.floor(ms / 86_400_000);
  const remainder = ms % 86_400_000;
  return Math.max(1, wholeDays + (remainder > 0 ? 1 : 0));
}

export function rentalTotalRwf(dailyRate: number, start: Date, end: Date): number {
  const daily = Number.isFinite(dailyRate) && dailyRate > 0 ? dailyRate : 0;
  return Math.round(daily * billableRentalDays(start, end));
}

/** A confirmed trip that has not ended yet, including one that starts later. */
export async function syncCarBookedStatus(listingId: string) {
  const open = await prisma.carBooking.count({
    where: {
      listingId,
      status: { in: BLOCKING_BOOKING_STATUSES },
      endDate: { gt: new Date() },
    },
  });
  const listing = await prisma.carListing.findUnique({
    where: { id: listingId },
    select: { status: true, manualOccupancyHold: true },
  });
  if (!listing) return;
  if (open > 0 && (listing.status === ListingStatus.active || listing.status === ListingStatus.booked)) {
    if (listing.status !== ListingStatus.booked) {
      await prisma.carListing.update({
        where: { id: listingId },
        data: { status: ListingStatus.booked },
      });
    }
    return;
  }
  if (open === 0 && listing.status === ListingStatus.booked && !listing.manualOccupancyHold) {
    await prisma.carListing.update({
      where: { id: listingId },
      data: { status: ListingStatus.active },
    });
  }
}

/** Recompute booked/active from each listing's open trip window (end date still in the future). */
export async function refreshCarOccupancyFromBookings() {
  const now = new Date();
  const listings = await prisma.carListing.findMany({
    where: {
      status: { in: [ListingStatus.active, ListingStatus.booked] },
      OR: [
        { status: ListingStatus.booked },
        {
          bookings: {
            some: {
              status: { in: BLOCKING_BOOKING_STATUSES },
              endDate: { gt: now },
            },
          },
        },
      ],
    },
    select: { id: true },
  });
  for (const listing of listings) {
    await syncCarBookedStatus(listing.id);
  }
}

export async function syncDriverBookedStatus(driverUserId: string) {
  const open = await prisma.driverBooking.count({
    where: {
      driverId: driverUserId,
      status: { in: BLOCKING_BOOKING_STATUSES },
      endAt: { gt: new Date() },
    },
  });
  const profile = await prisma.driverProfile.findUnique({
    where: { userId: driverUserId },
    select: { marketplaceVisibility: true, manualOccupancyHold: true },
  });
  if (!profile) return;
  if (open > 0 && profile.marketplaceVisibility !== MarketplaceVisibility.inactive) {
    if (profile.marketplaceVisibility !== MarketplaceVisibility.booked) {
      await prisma.driverProfile.update({
        where: { userId: driverUserId },
        data: { marketplaceVisibility: MarketplaceVisibility.booked },
      });
    }
    return;
  }
  if (
    open === 0 &&
    profile.marketplaceVisibility === MarketplaceVisibility.booked &&
    !profile.manualOccupancyHold
  ) {
    await prisma.driverProfile.update({
      where: { userId: driverUserId },
      data: { marketplaceVisibility: MarketplaceVisibility.active },
    });
  }
}

export async function refreshDriverOccupancyFromBookings() {
  const now = new Date();
  const profiles = await prisma.driverProfile.findMany({
    where: {
      marketplaceVisibility: { in: [MarketplaceVisibility.active, MarketplaceVisibility.booked] },
      OR: [
        { marketplaceVisibility: MarketplaceVisibility.booked },
        {
          user: {
            driverBookingsAsDriver: {
              some: {
                status: { in: BLOCKING_BOOKING_STATUSES },
                endAt: { gt: now },
              },
            },
          },
        },
      ],
    },
    select: { userId: true },
  });
  for (const profile of profiles) {
    await syncDriverBookedStatus(profile.userId);
  }
}
