import { TaxiDriverStatus } from '@prisma/client';

/** Statuses customers can see in taxi search and on the public profile. */
export const PUBLIC_TAXI_STATUSES: TaxiDriverStatus[] = [
  TaxiDriverStatus.active,
  TaxiDriverStatus.booked,
];

export function isPublicTaxiStatus(status: TaxiDriverStatus) {
  return status === TaxiDriverStatus.active || status === TaxiDriverStatus.booked;
}

/** Drivers may switch availability only after an admin has approved them. */
export function canDriverControlTaxiStatus(status: TaxiDriverStatus) {
  return (
    status === TaxiDriverStatus.active ||
    status === TaxiDriverStatus.inactive ||
    status === TaxiDriverStatus.booked
  );
}
