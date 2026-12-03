-- Booking desk can mark a request unavailable without rejecting the customer.
ALTER TYPE "BookingStatus" ADD VALUE 'unavailable';
