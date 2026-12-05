import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  BookingStatus,
  DisputeStatus,
  DriverCategory,
  DriverProfileStatus,
  Language,
  ListingStatus,
  MarketplaceVisibility,
  PaymentMethod,
  Prisma,
  RoleType,
  ServiceType,
  SubscriptionStatus,
  TaxiDriverStatus,
  UserStatus,
  VehicleType,
} from '@prisma/client';
import { createClerkClient } from '@clerk/backend';
import { randomUUID } from 'node:crypto';

import { kigaliDayEndExclusive, kigaliDayStart } from '../common/calendar-date';
import { PUBLIC_TAXI_STATUSES } from '../taxi-drivers/taxi-visibility';
import { prisma } from '../database/prisma';
import type { MarketplaceVisibilityStatus } from '../common/dto/marketplace-visibility.dto';
import { resolveListingCity } from '../common/listing-city.util';
import { BookingsService } from '../bookings/bookings.service';
import { syncCarBookedStatus, syncDriverBookedStatus } from '../bookings/booking-occupancy.util';
import { DriverBookingsService } from '../driver-bookings/driver-bookings.service';
import { DisputesService } from '../disputes/disputes.service';
import { NotificationsService } from '../notifications/notifications.service';
import { realtimeEvents } from '../realtime/realtime.events';
import { TrustScoreService } from '../trust-score/trust-score.service';
import type { ResolveDisputeDto } from '../disputes/dto/resolve-dispute.dto';
import type { DismissDisputeDto } from '../disputes/dto/dismiss-dispute.dto';
import type { AdjustTrustScoreDto } from './dto/adjust-trust-score.dto';
import type { AdminNoteDto } from './dto/admin-note.dto';
import { AdminBookingType, type ListBookingsQueryDto } from './dto/list-bookings.query.dto';
import type { ListDisputesQueryDto } from './dto/list-disputes.query.dto';
import type { ListSubscriptionsQueryDto } from './dto/list-subscriptions.query.dto';
import { TrustTierFilter, type ListUsersQueryDto } from './dto/list-users.query.dto';
import type { ListListingsQueryDto } from './dto/list-listings.query.dto';
import type { RejectListingDto } from './dto/reject-listing.dto';
import {
  listingApprovedEmailHtml,
  listingRejectedEmailHtml,
  subscriptionExpiredEmailHtml,
} from '../notifications/email-templates';
import { normalizePromoCode } from '../subscriptions/promo-code.util';
import type { CreatePromoCodeDto, UpdatePromoCodeDto } from './dto/promo-code.dto';
import {
  assertJobAcceptingApplications,
  parseJobApplicationDeadline,
  publicJobOpeningWhere,
  serializePublicJobOpening,
} from './job-opening.util';
import {
  adminCareersApplicationsUrl,
  formatCarListingDeskDetail,
  formatDriverDeskDetail,
} from '../notifications/booking-desk-alert.util';
import { careersApplicationEmailHtml } from '../notifications/careers-application-email';
import type { ListJobApplicationsQueryDto } from './dto/list-job-applications.query.dto';
import type { ApplyJobDto, CreateJobOpeningDto, UpdateJobOpeningDto } from './dto/job-opening.dto';
import type { ListDriversQueryDto } from './dto/list-drivers.query.dto';
import type { AdminCreateCarDto } from './dto/admin-create-car.dto';
import type { AdminCreateDriverDto } from './dto/admin-create-driver.dto';

const OPEN_DISPUTE_STATUSES: DisputeStatus[] = [
  DisputeStatus.open,
  DisputeStatus.under_review,
  DisputeStatus.waiting_evidence,
  DisputeStatus.escalated,
];

const BOOKING_FINAL_STATUSES = new Set<BookingStatus>([
  BookingStatus.completed,
  BookingStatus.auto_completed,
  BookingStatus.cancelled_admin,
  BookingStatus.cancelled_by_owner,
  BookingStatus.cancelled_by_renter,
  BookingStatus.declined,
  BookingStatus.overlap_declined,
  BookingStatus.auto_cancelled,
  BookingStatus.unavailable,
]);

@Injectable()
export class AdminService {
  constructor(
    private readonly trustScoreService: TrustScoreService,
    private readonly disputesService: DisputesService,
    private readonly notificationsService: NotificationsService,
    private readonly bookingsService: BookingsService,
    private readonly driverBookingsService: DriverBookingsService,
  ) {}

  async getOverview() {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);

    const [
      totalUsers,
      usersByRole,
      openDisputesCount,
      openSiteComplaintsCount,
      openDisputes,
      carActiveToday,
      driverActiveToday,
      pendingCarDesk,
      pendingDriverDesk,
      trustScores,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.user.groupBy({
        by: ['primaryRole'],
        _count: { _all: true },
      }),
      prisma.dispute.count({
        where: { status: { in: OPEN_DISPUTE_STATUSES } },
      }),
      prisma.siteComplaint.count({
        where: { status: 'open' },
      }),
      prisma.dispute.findMany({
        where: { status: { in: OPEN_DISPUTE_STATUSES } },
        include: {
          openedBy: { select: { id: true, fullName: true } },
          againstUser: { select: { id: true, fullName: true } },
          carBooking: { select: { id: true } },
          driverBooking: { select: { id: true } },
        },
        orderBy: { createdAt: 'asc' },
        take: 10,
      }),
      prisma.carBooking.count({
        where: {
          status: { in: [BookingStatus.confirmed, BookingStatus.active, BookingStatus.disputed] },
          startDate: { lt: todayEnd },
          endDate: { gte: todayStart },
        },
      }),
      prisma.driverBooking.count({
        where: {
          status: { in: [BookingStatus.confirmed, BookingStatus.active, BookingStatus.disputed] },
          startAt: { lt: todayEnd },
          endAt: { gte: todayStart },
        },
      }),
      prisma.carBooking.count({
        where: {
          status: BookingStatus.pending,
          isInstant: false,
        },
      }),
      prisma.driverBooking.count({
        where: {
          status: BookingStatus.pending,
          isInstant: false,
        },
      }),
      prisma.user.findMany({
        select: { trustScore: true },
      }),
    ]);

    return {
      metrics: {
        totalUsers,
        usersByRole: usersByRole.map((item) => ({
          role: item.primaryRole,
          count: item._count._all,
        })),
        activeBookingsToday: carActiveToday + driverActiveToday,
        openDisputes: openDisputesCount,
        openSiteComplaints: openSiteComplaintsCount,
        openComplaints: openDisputesCount + openSiteComplaintsCount,
        pendingDeskCarBookings: pendingCarDesk,
        pendingDeskDriverBookings: pendingDriverDesk,
        pendingDeskBookings: pendingCarDesk + pendingDriverDesk,
      },
      trustScoreDistribution: this.computeTrustDistribution(
        trustScores.map((item) => Number(item.trustScore)),
      ),
      openDisputes: openDisputes.map((dispute) => ({
        id: dispute.id,
        status: dispute.status,
        priority: this.disputePriority(dispute.status, dispute.createdAt),
        reason: dispute.reason,
        createdAt: dispute.createdAt,
        openedBy: dispute.openedBy,
        againstUser: dispute.againstUser,
        bookingType: dispute.carBookingId ? 'car' : 'driver',
        bookingId: dispute.carBookingId ?? dispute.driverBookingId,
      })),
    };
  }

  async listUsers(query: ListUsersQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const andFilters: Prisma.UserWhereInput[] = [];

    if (query.search?.trim()) {
      const search = query.search.trim();
      andFilters.push({
        OR: [
          { fullName: { contains: search, mode: 'insensitive' } },
          { email: { contains: search, mode: 'insensitive' } },
          { phone: { contains: search, mode: 'insensitive' } },
        ],
      });
    }
    if (query.status) {
      andFilters.push({ status: query.status });
    }
    if (query.role) {
      andFilters.push({
        OR: [{ primaryRole: query.role }, { roles: { some: { role: query.role } } }],
      });
    }
    if (query.trustTier) {
      const trustRange = this.trustTierRange(query.trustTier);
      andFilters.push({ trustScore: trustRange });
    }
    const where: Prisma.UserWhereInput = andFilters.length > 0 ? { AND: andFilters } : {};

    const [total, users] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        include: {
          roles: { select: { role: true } },
          _count: {
            select: {
              carBookingsAsOwner: true,
              carBookingsAsRenter: true,
              driverBookingsAsDriver: true,
              driverBookingsAsRenter: true,
              carListings: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    const adminClerkIds = await this.clerkAdminClerkIds();

    return {
      page,
      pageSize,
      total,
      items: users.map((user) => ({
        id: user.id,
        email: user.email,
        phone: user.phone,
        fullName: user.fullName,
        status: user.status,
        isVerified: user.isVerified,
        primaryRole: user.primaryRole,
        roles: Array.from(new Set<RoleType>([user.primaryRole, ...user.roles.map((item) => item.role)])),
        trustScore: Number(user.trustScore),
        trustTier: this.deriveTrustTier(Number(user.trustScore)),
        createdAt: user.createdAt,
        hasClerkAccount: Boolean(user.clerkId),
        isPlatformAdmin: Boolean(user.clerkId && adminClerkIds.has(user.clerkId)),
        bookingCount:
          user._count.carBookingsAsOwner +
          user._count.carBookingsAsRenter +
          user._count.driverBookingsAsDriver +
          user._count.driverBookingsAsRenter,
        listingCount: user._count.carListings,
      })),
    };
  }

  async getUserById(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        roles: { select: { role: true } },
        carListings: {
          select: { id: true, title: true, status: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
        subscriptions: {
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
      },
    });

    if (!user) {
      throw new NotFoundException('User not found.');
    }

    const [trustEvents, carBookings, driverBookings] = await Promise.all([
      this.trustScoreService.getEventsForUser(user.id),
      prisma.carBooking.findMany({
        where: { OR: [{ ownerId: user.id }, { renterId: user.id }] },
        include: {
          listing: { select: { id: true, title: true } },
          owner: { select: { id: true, fullName: true } },
          renter: { select: { id: true, fullName: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
      prisma.driverBooking.findMany({
        where: { OR: [{ driverId: user.id }, { renterId: user.id }] },
        include: {
          driver: { select: { id: true, fullName: true } },
          renter: { select: { id: true, fullName: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
    ]);

    return {
      id: user.id,
      clerkId: user.clerkId,
      email: user.email,
      phone: user.phone,
      fullName: user.fullName,
      avatarUrl: user.avatarUrl,
      status: user.status,
      isVerified: user.isVerified,
      trustScore: Number(user.trustScore),
      trustTier: this.deriveTrustTier(Number(user.trustScore)),
      primaryRole: user.primaryRole,
      roles: Array.from(new Set<RoleType>([user.primaryRole, ...user.roles.map((item) => item.role)])),
      languagePreference: user.languagePreference,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      listings: user.carListings,
      subscriptions: user.subscriptions,
      bookingHistory: {
        car: carBookings,
        driver: driverBookings,
      },
      trustEvents,
    };
  }

  async adjustUserTrustScore(userId: string, payload: AdjustTrustScoreDto) {
    await this.ensureUserExists(userId);
    return this.trustScoreService.recordManualAdjustment({
      userId,
      delta: payload.delta,
      reason: payload.reason,
      metadata: { source: 'admin_dashboard' },
    });
  }

  async suspendUser(userId: string, payload?: AdminNoteDto) {
    const now = new Date();
    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: userId },
        data: { status: UserStatus.suspended },
      });

      const pausedListings = await tx.carListing.updateMany({
        where: { ownerId: userId, status: 'active' },
        data: { status: 'inactive' },
      });

      const activeCarBookings = await tx.carBooking.findMany({
        where: {
          OR: [{ ownerId: userId }, { renterId: userId }],
          status: { in: [BookingStatus.confirmed, BookingStatus.active] },
        },
        select: { id: true, status: true },
      });
      const activeDriverBookings = await tx.driverBooking.findMany({
        where: {
          OR: [{ driverId: userId }, { renterId: userId }],
          status: { in: [BookingStatus.confirmed, BookingStatus.active] },
        },
        select: { id: true, status: true },
      });

      await tx.trustScoreEvent.create({
        data: {
          userId,
          type: 'admin_adjustment',
          delta: 0,
          reason: payload?.reason?.trim() || 'admin_action:user_suspended',
          metadata: {
            action: 'suspend_user',
            activeCarBookings: activeCarBookings.length,
            activeDriverBookings: activeDriverBookings.length,
          },
        },
      });

      return {
        user,
        pausedListings: pausedListings.count,
        flaggedBookings: {
          car: activeCarBookings,
          driver: activeDriverBookings,
        },
        occurredAt: now,
      };
    });

    return {
      userId: result.user.id,
      status: result.user.status,
      pausedListings: result.pausedListings,
      flaggedBookings: result.flaggedBookings,
      occurredAt: result.occurredAt,
    };
  }

  async reinstateUser(userId: string, payload?: AdminNoteDto) {
    const updated = await prisma.user.update({
      where: { id: userId },
      data: { status: UserStatus.active },
    });

    await prisma.trustScoreEvent.create({
      data: {
        userId,
        type: 'admin_adjustment',
        delta: 0,
        reason: payload?.reason?.trim() || 'admin_action:user_reinstated',
        metadata: {
          action: 'reinstate_user',
        },
      },
    });

    return {
      userId: updated.id,
      status: updated.status,
    };
  }

  async verifyUserPhone(userId: string) {
    const updated = await prisma.user.update({
      where: { id: userId },
      data: { isVerified: true },
      select: { id: true, isVerified: true },
    });

    return updated;
  }

  async listSubscriptions(query: ListSubscriptionsQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where: Prisma.SubscriptionWhereInput = {};

    if (query.status) {
      where.status = query.status;
    }
    if (query.tier) {
      where.tier = query.tier;
    }
    if (query.kind) {
      where.kind = query.kind;
    }

    const [total, subscriptions] = await Promise.all([
      prisma.subscription.count({ where }),
      prisma.subscription.findMany({
        where,
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              email: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      page,
      pageSize,
      total,
      items: subscriptions.map((subscription) => ({
        ...subscription,
        owner: subscription.user,
      })),
    };
  }

  async getSubscriptionPaymentHistoryForOwner(userId: string) {
    await this.ensureUserExists(userId);
    const payments = await prisma.subscription.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
    });

    return {
      userId,
      payments,
    };
  }

  async activateSubscription(subscriptionId: string, payload?: AdminNoteDto) {
    const activated = await prisma.$transaction(async (tx) => {
      const subscription = await tx.subscription.findUnique({
        where: { id: subscriptionId },
      });
      if (!subscription) {
        throw new NotFoundException('Subscription not found.');
      }

      const now = new Date();
      const renewsAt = subscription.renewsAt ?? new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
      const updated = await tx.subscription.update({
        where: { id: subscription.id },
        data: {
          status: SubscriptionStatus.active,
          startsAt: now,
          renewsAt,
          endsAt: null,
        },
      });

      await tx.subscription.updateMany({
        where: {
          userId: subscription.userId,
          kind: subscription.kind,
          status: SubscriptionStatus.active,
          id: { not: subscription.id },
        },
        data: {
          status: SubscriptionStatus.expired,
          endsAt: now,
        },
      });

      await tx.trustScoreEvent.create({
        data: {
          userId: subscription.userId,
          type: 'admin_adjustment',
          delta: 0,
          reason: payload?.reason?.trim() || 'admin_action:subscription_activated',
          metadata: {
            action: 'activate_subscription',
            subscriptionId: subscription.id,
          },
        },
      });

      return updated;
    });

    this.notificationsService.emitInAppToUsers([activated.userId], realtimeEvents.subscriptionActivated, {
      subscriptionId: activated.id,
      tier: activated.tier,
      renewsAt: activated.renewsAt,
      source: 'admin_action',
    });

    return activated;
  }

  async deactivateSubscription(subscriptionId: string, payload?: AdminNoteDto) {
    const now = new Date();
    const deactivated = await prisma.$transaction(async (tx) => {
      const subscription = await tx.subscription.findUnique({
        where: { id: subscriptionId },
      });
      if (!subscription) {
        throw new NotFoundException('Subscription not found.');
      }

      const updated = await tx.subscription.update({
        where: { id: subscriptionId },
        data: {
          status: SubscriptionStatus.suspended,
          endsAt: now,
        },
      });

      if (subscription.kind === 'hoster') {
        await tx.carListing.updateMany({
          where: {
            ownerId: subscription.userId,
            status: 'active',
          },
          data: { status: 'inactive' },
        });
      }

      await tx.trustScoreEvent.create({
        data: {
          userId: subscription.userId,
          type: 'admin_adjustment',
          delta: 0,
          reason: payload?.reason?.trim() || 'admin_action:subscription_deactivated',
          metadata: {
            action: 'deactivate_subscription',
            subscriptionId: subscription.id,
          },
        },
      });

      return updated;
    });

    return deactivated;
  }

  async listDisputes(query: ListDisputesQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where: Prisma.DisputeWhereInput = {};

    if (query.status) {
      where.status = query.status;
    } else if (query.openOnly === true) {
      where.status = { in: OPEN_DISPUTE_STATUSES };
    }

    const [total, disputes] = await Promise.all([
      prisma.dispute.count({ where }),
      prisma.dispute.findMany({
        where,
        include: {
          openedBy: { select: { id: true, fullName: true } },
          againstUser: { select: { id: true, fullName: true } },
          resolvedBy: { select: { id: true, fullName: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      page,
      pageSize,
      total,
      items: disputes.map((dispute) => ({
        ...dispute,
        priority: this.disputePriority(dispute.status, dispute.createdAt),
      })),
    };
  }

  async getDisputeById(disputeId: string) {
    const dispute = await prisma.dispute.findUnique({
      where: { id: disputeId },
      include: {
        openedBy: { select: { id: true, fullName: true, email: true, phone: true, trustScore: true } },
        againstUser: { select: { id: true, fullName: true, email: true, phone: true, trustScore: true } },
        resolvedBy: { select: { id: true, fullName: true } },
        carBooking: {
          include: {
            listing: { select: { id: true, title: true } },
            owner: { select: { id: true, fullName: true } },
            renter: { select: { id: true, fullName: true } },
          },
        },
        driverBooking: {
          include: {
            driver: { select: { id: true, fullName: true } },
            renter: { select: { id: true, fullName: true } },
          },
        },
      },
    });

    if (!dispute) {
      throw new NotFoundException('Dispute not found.');
    }

    const messages = await prisma.message.findMany({
      where: {
        OR: [
          ...(dispute.carBookingId ? [{ carBookingId: dispute.carBookingId }] : []),
          ...(dispute.driverBookingId ? [{ driverBookingId: dispute.driverBookingId }] : []),
        ],
      },
      include: {
        sender: { select: { id: true, fullName: true } },
        receiver: { select: { id: true, fullName: true } },
      },
      orderBy: { createdAt: 'asc' },
      take: 200,
    });

    return {
      ...dispute,
      chatLog: messages,
    };
  }

  async resolveDispute(disputeId: string, payload: ResolveDisputeDto) {
    return this.disputesService.resolveAsAdmin(disputeId, payload);
  }

  async dismissDispute(disputeId: string, payload: DismissDisputeDto) {
    return this.disputesService.dismissAsAdmin(disputeId, payload);
  }

  async listBookings(query: ListBookingsQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const type = query.type ?? AdminBookingType.all;

    let dateFrom: Date | undefined;
    let dateTo: Date | undefined;
    try {
      dateFrom = query.dateFrom ? kigaliDayStart(query.dateFrom) : undefined;
      dateTo = query.dateTo ? kigaliDayEndExclusive(query.dateTo) : undefined;
    } catch {
      throw new BadRequestException('Enter a valid date range.');
    }
    const textSearch = query.search?.trim();

    const carWhere: Prisma.CarBookingWhereInput = {};
    const driverWhere: Prisma.DriverBookingWhereInput = {};

    if (query.status) {
      carWhere.status = query.status;
      driverWhere.status = query.status;
    }
    if (query.userId) {
      carWhere.OR = [{ ownerId: query.userId }, { renterId: query.userId }];
      driverWhere.OR = [{ driverId: query.userId }, { renterId: query.userId }];
    }
    if (dateFrom || dateTo) {
      carWhere.startDate = {};
      driverWhere.startAt = {};
      if (dateFrom) {
        carWhere.startDate.gte = dateFrom;
        driverWhere.startAt.gte = dateFrom;
      }
      if (dateTo) {
        carWhere.startDate.lt = dateTo;
        driverWhere.startAt.lt = dateTo;
      }
    }
    if (textSearch) {
      carWhere.OR = [
        ...(carWhere.OR ?? []),
        { owner: { fullName: { contains: textSearch, mode: 'insensitive' } } },
        { renter: { fullName: { contains: textSearch, mode: 'insensitive' } } },
        { listing: { title: { contains: textSearch, mode: 'insensitive' } } },
      ];
      driverWhere.OR = [
        ...(driverWhere.OR ?? []),
        { driver: { fullName: { contains: textSearch, mode: 'insensitive' } } },
        { renter: { fullName: { contains: textSearch, mode: 'insensitive' } } },
      ];
    }

    if (query.partnerOnly) {
      carWhere.owner = { companyPartnerApplication: { is: { status: 'approved' } } };
    }

    const [carBookings, driverBookings] = await Promise.all([
      type === AdminBookingType.driver
        ? Promise.resolve([])
        : prisma.carBooking.findMany({
            where: carWhere,
            include: {
              listing: {
                select: {
                  id: true,
                  title: true,
                  brand: true,
                  model: true,
                  year: true,
                  plateNumber: true,
                  listingCity: true,
                  vehicleType: true,
                  locationText: true,
                },
              },
              owner: {
                select: {
                  id: true,
                  fullName: true,
                  phone: true,
                  whatsapp: true,
                  carOwnerProfile: { select: { contactPhone: true, companyName: true } },
                  companyPartnerApplication: { select: { status: true, companyName: true } },
                },
              },
              renter: { select: { id: true, fullName: true, phone: true, email: true } },
            },
            orderBy: { createdAt: 'desc' },
            take: 500,
          }),
      type === AdminBookingType.car || query.partnerOnly
        ? Promise.resolve([])
        : prisma.driverBooking.findMany({
            where: driverWhere,
            include: {
              driver: {
                select: {
                  id: true,
                  fullName: true,
                  phone: true,
                  whatsapp: true,
                  driverProfile: { select: { id: true, primaryCity: true, driverCategory: true } },
                },
              },
              renter: { select: { id: true, fullName: true, phone: true, email: true } },
            },
            orderBy: { createdAt: 'desc' },
            take: 500,
          }),
    ]);

    const merged = [
      ...carBookings.map((booking) => ({
        bookingType: 'car' as const,
        id: booking.id,
        status: booking.status,
        amountRwf: booking.totalAmountRwf,
        startsAt: booking.startDate,
        endsAt: booking.endDate,
        createdAt: booking.createdAt,
        pickupAddress: booking.pickupAddress,
        dropoffAddress: null,
        notes: booking.notes,
        renterPhone: booking.renterPhone || booking.renter.phone,
        renterEmail: booking.renter.email,
        isInstant: booking.isInstant,
        fulfillment: booking.isInstant ? 'instant' : 'standard',
        ownerOrDriver: {
          id: booking.owner.id,
          fullName: booking.owner.fullName,
          phone: booking.owner.phone || booking.owner.whatsapp || booking.owner.carOwnerProfile?.contactPhone || null,
          whatsapp: booking.owner.whatsapp,
        },
        partnerCompanyName:
          booking.owner.companyPartnerApplication?.status === 'approved'
            ? booking.owner.companyPartnerApplication.companyName || booking.owner.carOwnerProfile?.companyName || null
            : null,
        platformFeeRwf:
          booking.owner.companyPartnerApplication?.status === 'approved'
            ? Math.round(Number(booking.totalAmountRwf) * 0.1)
            : null,
        renter: booking.renter,
        listingId: booking.listing.id,
        assetId: booking.listing.id,
        assetDetail: formatCarListingDeskDetail(booking.listing),
        summary: booking.listing.title,
        service: booking.listing.title,
      })),
      ...driverBookings.map((booking) => ({
        bookingType: 'driver' as const,
        id: booking.id,
        status: booking.status,
        amountRwf: booking.totalAmountRwf,
        startsAt: booking.startAt,
        endsAt: booking.endAt,
        createdAt: booking.createdAt,
        pickupAddress: booking.pickupAddress,
        dropoffAddress: booking.dropoffAddress,
        notes: booking.notes,
        renterPhone: booking.renterPhone || booking.renter.phone,
        renterEmail: booking.renter.email,
        isInstant: booking.isInstant,
        fulfillment: booking.isInstant ? 'instant' : 'standard',
        ownerOrDriver: {
          id: booking.driver.id,
          fullName: booking.driver.fullName,
          phone: booking.driver.phone || booking.driver.whatsapp || null,
          whatsapp: booking.driver.whatsapp,
        },
        renter: booking.renter,
        listingId: null,
        assetId: booking.driver.driverProfile?.id ?? null,
        assetDetail: formatDriverDeskDetail(booking.driver.fullName, booking.driver.driverProfile),
        summary: booking.serviceType,
        service: booking.serviceType,
      })),
    ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    const total = merged.length;
    const items = merged.slice((page - 1) * pageSize, page * pageSize);

    return {
      page,
      pageSize,
      total,
      items,
    };
  }

  async getBookingDetail(type: 'car' | 'driver', bookingId: string) {
    if (type !== 'car' && type !== 'driver') {
      throw new BadRequestException('Booking type must be "car" or "driver".');
    }
    if (type === 'car') {
      const booking = await prisma.carBooking.findUnique({
        where: { id: bookingId },
        include: {
          listing: true,
          owner: true,
          renter: true,
          disputes: true,
          messages: {
            include: {
              sender: { select: { id: true, fullName: true } },
              receiver: { select: { id: true, fullName: true } },
            },
            orderBy: { createdAt: 'asc' },
          },
        },
      });
      if (!booking) {
        throw new NotFoundException('Booking not found.');
      }
      return { bookingType: 'car', ...booking };
    }

    const booking = await prisma.driverBooking.findUnique({
      where: { id: bookingId },
      include: {
        driver: true,
        renter: true,
        disputes: true,
        messages: {
          include: {
            sender: { select: { id: true, fullName: true } },
            receiver: { select: { id: true, fullName: true } },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!booking) {
      throw new NotFoundException('Booking not found.');
    }
    return { bookingType: 'driver', ...booking };
  }

  async cancelBooking(type: 'car' | 'driver', bookingId: string, payload?: { reason?: string }) {
    if (type !== 'car' && type !== 'driver') {
      throw new BadRequestException('Booking type must be "car" or "driver".');
    }
    if (type === 'car') {
      const booking = await prisma.carBooking.findUnique({ where: { id: bookingId } });
      if (!booking) {
        throw new NotFoundException('Booking not found.');
      }
      if (BOOKING_FINAL_STATUSES.has(booking.status)) {
        throw new BadRequestException('Booking is already finalized.');
      }

      const updated = await prisma.carBooking.update({
        where: { id: booking.id },
        data: { status: BookingStatus.cancelled_admin },
      });
      await syncCarBookedStatus(updated.listingId);

      this.notificationsService.emitInAppToUsers(
        [updated.ownerId, updated.renterId],
        realtimeEvents.bookingCancelledAdmin,
        {
          bookingId: updated.id,
          bookingType: 'car',
          reason: payload?.reason,
        },
      );
      this.notificationsService.queueSmsToUsers(
        [updated.ownerId, updated.renterId],
        'A Rentingi booking was cancelled by admin support. Please review your app notifications for details.',
      );

      return updated;
    }

    const booking = await prisma.driverBooking.findUnique({ where: { id: bookingId } });
    if (!booking) {
      throw new NotFoundException('Booking not found.');
    }
    if (BOOKING_FINAL_STATUSES.has(booking.status)) {
      throw new BadRequestException('Booking is already finalized.');
    }

    const updated = await prisma.driverBooking.update({
      where: { id: booking.id },
      data: { status: BookingStatus.cancelled_admin },
    });
    await syncDriverBookedStatus(updated.driverId);

    this.notificationsService.emitInAppToUsers(
      [updated.driverId, updated.renterId],
      realtimeEvents.bookingCancelledAdmin,
      {
        bookingId: updated.id,
        bookingType: 'driver',
        reason: payload?.reason,
      },
    );
    this.notificationsService.queueSmsToUsers(
      [updated.driverId, updated.renterId],
      'A Rentingi booking was cancelled by admin support. Please review your app notifications for details.',
    );

    return updated;
  }

  async confirmDeskBooking(type: 'car' | 'driver', bookingId: string) {
    if (type === 'car') return this.bookingsService.confirmByAdmin(bookingId);
    return this.driverBookingsService.confirmByAdmin(bookingId);
  }

  async rejectDeskBooking(type: 'car' | 'driver', bookingId: string) {
    if (type === 'car') return this.bookingsService.rejectByAdmin(bookingId);
    return this.driverBookingsService.rejectByAdmin(bookingId);
  }

  async markDeskBookingUnavailable(type: 'car' | 'driver', bookingId: string) {
    if (type === 'car') return this.bookingsService.markUnavailableByAdmin(bookingId);
    return this.driverBookingsService.markUnavailableByAdmin(bookingId);
  }

  async tryNextDeskBooking(type: 'car' | 'driver', bookingId: string, payload: { listingId?: string; driverId?: string }) {
    if (type === 'car') {
      if (!payload.listingId) throw new BadRequestException('listingId is required.');
      return this.bookingsService.tryNextByAdmin(bookingId, payload.listingId);
    }
    if (!payload.driverId) throw new BadRequestException('driverId is required.');
    return this.driverBookingsService.tryNextByAdmin(bookingId, payload.driverId);
  }

  async listDeskAlternatives(type: 'car' | 'driver', bookingId: string) {
    if (type === 'car') return this.bookingsService.listCarAlternatives(bookingId);
    return this.driverBookingsService.listDriverAlternatives(bookingId);
  }

  async getAnalytics() {
    const now = new Date();
    const startWindow = new Date(now.getFullYear(), now.getMonth() - 5, 1);
    const monthKeys = this.lastSixMonthKeys(now);
    const liveListingStatuses = [ListingStatus.active, ListingStatus.booked];
    const liveTaxiStatuses = PUBLIC_TAXI_STATUSES;
    const visibleDriver = {
      status: DriverProfileStatus.approved,
      marketplaceVisibility: { in: [MarketplaceVisibility.active, MarketplaceVisibility.booked] },
    };

    const [
      liveCars,
      liveDrivers,
      liveTaxis,
      carBookings,
      driverBookings,
      newListings,
      newDrivers,
      newTaxis,
      carCities,
      driverCities,
      taxiCities,
    ] = await Promise.all([
      prisma.carListing.count({ where: { status: { in: liveListingStatuses } } }),
      prisma.driverProfile.count({ where: visibleDriver }),
      prisma.taxiDriver.count({ where: { status: { in: liveTaxiStatuses } } }),
      prisma.carBooking.findMany({
        where: { createdAt: { gte: startWindow } },
        select: {
          createdAt: true,
          status: true,
          listing: { select: { serviceType: true } },
        },
      }),
      prisma.driverBooking.findMany({
        where: { createdAt: { gte: startWindow } },
        select: { createdAt: true, status: true, serviceType: true },
      }),
      prisma.carListing.findMany({
        where: { createdAt: { gte: startWindow }, status: { not: ListingStatus.deleted } },
        select: { createdAt: true },
      }),
      prisma.driverProfile.findMany({
        where: { createdAt: { gte: startWindow } },
        select: { createdAt: true },
      }),
      prisma.taxiDriver.findMany({
        where: { createdAt: { gte: startWindow } },
        select: { createdAt: true },
      }),
      prisma.carListing.groupBy({
        by: ['listingCity'],
        where: { status: { in: liveListingStatuses } },
        _count: { _all: true },
      }),
      prisma.driverProfile.groupBy({
        by: ['primaryCity'],
        where: visibleDriver,
        _count: { _all: true },
      }),
      prisma.taxiDriver.groupBy({
        by: ['city'],
        where: { status: { in: liveTaxiStatuses } },
        _count: { _all: true },
      }),
    ]);

    const bookingVolume = monthKeys.map((key) => ({ month: key, car: 0, driver: 0 }));
    const supplyGrowth = monthKeys.map((key) => ({ month: key, cars: 0, drivers: 0, taxis: 0 }));
    const bookingMap = new Map(bookingVolume.map((item) => [item.month, item]));
    const supplyMap = new Map(supplyGrowth.map((item) => [item.month, item]));

    const outcomeOrder = ['Completed', 'Confirmed', 'Waiting', 'Cancelled', 'Declined', 'Disputed'] as const;
    const outcomes = new Map<string, number>(outcomeOrder.map((label) => [label, 0]));
    const serviceOrder = ['Car rental', 'Hire a driver', 'Airport transfer', 'Private driver'] as const;
    const services = new Map<string, number>(serviceOrder.map((label) => [label, 0]));

    for (const booking of carBookings) {
      const slot = bookingMap.get(this.monthKey(booking.createdAt));
      if (slot) slot.car += 1;
      const outcome = this.bookingOutcomeLabel(booking.status);
      outcomes.set(outcome, (outcomes.get(outcome) ?? 0) + 1);
      const service = this.marketplaceServiceLabel(booking.listing.serviceType, 'car');
      services.set(service, (services.get(service) ?? 0) + 1);
    }
    for (const booking of driverBookings) {
      const slot = bookingMap.get(this.monthKey(booking.createdAt));
      if (slot) slot.driver += 1;
      const outcome = this.bookingOutcomeLabel(booking.status);
      outcomes.set(outcome, (outcomes.get(outcome) ?? 0) + 1);
      const service = this.marketplaceServiceLabel(booking.serviceType, 'driver');
      services.set(service, (services.get(service) ?? 0) + 1);
    }
    for (const listing of newListings) {
      const slot = supplyMap.get(this.monthKey(listing.createdAt));
      if (slot) slot.cars += 1;
    }
    for (const driver of newDrivers) {
      const slot = supplyMap.get(this.monthKey(driver.createdAt));
      if (slot) slot.drivers += 1;
    }
    for (const taxi of newTaxis) {
      const slot = supplyMap.get(this.monthKey(taxi.createdAt));
      if (slot) slot.taxis += 1;
    }

    const totalBookings = carBookings.length + driverBookings.length;
    const cancelled = outcomes.get('Cancelled') ?? 0;
    const cities = this.topMarketplaceCities(carCities, driverCities, taxiCities);

    return {
      summary: {
        liveCars,
        liveDrivers,
        liveTaxis,
        bookings: totalBookings,
        completedBookings: outcomes.get('Completed') ?? 0,
        cancellationRate: totalBookings === 0 ? 0 : cancelled / totalBookings,
      },
      bookingVolume,
      bookingOutcomes: outcomeOrder.map((label) => ({ label, count: outcomes.get(label) ?? 0 })),
      supplyGrowth,
      cities,
      serviceMix: serviceOrder.map((label) => ({ label, count: services.get(label) ?? 0 })),
    };
  }

  async listListings(query: ListListingsQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where: Prisma.CarListingWhereInput = query.status
      ? { status: query.status }
      : { status: { not: ListingStatus.deleted } };

    const [total, listings] = await Promise.all([
      prisma.carListing.count({ where }),
      prisma.carListing.findMany({
        where,
        include: this.adminListingInclude(),
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return { page, pageSize, total, items: listings.map((listing) => this.mapAdminListing(listing)) };
  }

  async getListingDetail(listingId: string) {
    const listing = await prisma.carListing.findUnique({
      where: { id: listingId },
      include: this.adminListingInclude(),
    });
    if (!listing || listing.status === ListingStatus.deleted) {
      throw new NotFoundException('Listing not found.');
    }
    return this.mapAdminListing(listing);
  }

  async downloadListingPhoto(listingId: string, photoIndex: number): Promise<{
    buffer: Buffer;
    contentType: string;
    filename: string;
  }> {
    if (!Number.isInteger(photoIndex) || photoIndex < 0) {
      throw new BadRequestException('Invalid photo index.');
    }

    const listing = await prisma.carListing.findUnique({
      where: { id: listingId },
      select: {
        id: true,
        photos: true,
        brand: true,
        model: true,
        plateNumber: true,
        status: true,
      },
    });
    if (!listing || listing.status === ListingStatus.deleted) {
      throw new NotFoundException('Listing not found.');
    }

    const photoUrl = listing.photos[photoIndex];
    if (!photoUrl) {
      throw new NotFoundException('Photo not found.');
    }

    const resolvedUrl = photoUrl.startsWith('/')
      ? `${process.env.API_PUBLIC_URL ?? `http://localhost:${process.env.PORT ?? 3001}`}${photoUrl}`
      : photoUrl;

    let response: Response;
    try {
      response = await fetch(resolvedUrl);
    } catch {
      throw new BadGatewayException('Could not reach the image host.');
    }
    if (!response.ok) {
      throw new BadGatewayException('Could not fetch listing photo.');
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    const contentType = response.headers.get('content-type')?.split(';')[0]?.trim() || 'image/jpeg';
    const ext = this.extensionForImage(contentType, resolvedUrl);
    const slug = this.listingPhotoSlug(listing);
    const filename = `${slug}_${photoIndex + 1}.${ext}`;

    return { buffer, contentType, filename };
  }

  private listingPhotoSlug(listing: {
    id: string;
    brand: string;
    model: string;
    plateNumber: string | null;
  }): string {
    const parts = [listing.plateNumber, listing.brand, listing.model, listing.id.slice(0, 8)].filter(Boolean);
    return parts
      .join('-')
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 80);
  }

  private extensionForImage(contentType: string, url: string): string {
    const byType: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/jpg': 'jpg',
      'image/png': 'png',
      'image/webp': 'webp',
      'image/gif': 'gif',
      'image/avif': 'avif',
    };
    if (byType[contentType]) return byType[contentType];
    try {
      const ext = new URL(url).pathname.split('.').pop()?.toLowerCase();
      if (ext && ['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif'].includes(ext)) {
        return ext === 'jpeg' ? 'jpg' : ext;
      }
    } catch {
      // ignore
    }
    return 'jpg';
  }

  private adminListingInclude() {
    return {
      owner: {
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          avatarUrl: true,
          carOwnerProfile: {
            select: {
              hostType: true,
              companyName: true,
              workAddress: true,
              contactPhone: true,
            },
          },
        },
      },
    } satisfies Prisma.CarListingInclude;
  }

  private mapAdminListing(
    listing: Prisma.CarListingGetPayload<{
      include: {
        owner: {
          select: {
            id: true;
            fullName: true;
            email: true;
            phone: true;
            avatarUrl: true;
            carOwnerProfile: {
              select: {
                hostType: true;
                companyName: true;
                workAddress: true;
                contactPhone: true;
              };
            };
          };
        };
      };
    }>,
  ) {
    const host = listing.owner.carOwnerProfile;
    return {
      id: listing.id,
      ownerId: listing.ownerId,
      title: listing.title,
      description: listing.description,
      vehicleType: listing.vehicleType,
      serviceType: listing.serviceType,
      brand: listing.brand,
      model: listing.model,
      year: listing.year,
      seats: listing.seats,
      transmission: listing.transmission,
      fuelType: listing.fuelType,
      plateNumber: listing.plateNumber,
      color: listing.color,
      listingCity: listing.listingCity,
      locationText: listing.locationText,
      dailyRateInCityRwf: listing.dailyRateInCityRwf,
      dailyRateOutsideCityRwf: listing.dailyRateOutsideCityRwf,
      weeklyRateInCityRwf: listing.weeklyRateInCityRwf,
      weeklyRateOutsideCityRwf: listing.weeklyRateOutsideCityRwf,
      monthlyRateInCityRwf: listing.monthlyRateInCityRwf,
      monthlyRateOutsideCityRwf: listing.monthlyRateOutsideCityRwf,
      priceNegotiable: listing.priceNegotiable,
      photos: listing.photos,
      features: listing.features,
      status: listing.status,
      createdAt: listing.createdAt,
      updatedAt: listing.updatedAt,
      owner: {
        id: listing.owner.id,
        fullName: listing.owner.fullName,
        email: listing.owner.email,
        phone: listing.owner.phone,
        avatarUrl: listing.owner.avatarUrl,
        hostType: host?.hostType ?? null,
        companyName: host?.companyName ?? null,
        workAddress: host?.workAddress ?? null,
        contactPhone: host?.contactPhone ?? null,
      },
    };
  }

  async approveListing(listingId: string) {
    const listing = await prisma.carListing.findUnique({
      where: { id: listingId },
      include: { owner: { select: { fullName: true } } },
    });
    if (!listing) throw new NotFoundException('Listing not found.');
    if (listing.status !== ListingStatus.pending_approval) {
      throw new BadRequestException('Only listings pending approval can be approved.');
    }

    const updated = await prisma.carListing.update({
      where: { id: listingId },
      data: { status: ListingStatus.active },
    });

    this.notificationsService.emitInAppToUsers(
      [listing.ownerId],
      realtimeEvents.listingApproved,
      { listingId: listing.id, title: listing.title },
    );
    this.notificationsService.queueEmailToUsers(
      [listing.ownerId],
      'Your listing is live — renting.rw',
      `Your listing "${listing.title}" has been approved and is now live.`,
      listingApprovedEmailHtml(listing.owner.fullName, listing.title),
    );

    return updated;
  }

  async setListingMarketplaceStatus(listingId: string, target: 'active' | 'inactive' | 'booked') {
    const listing = await prisma.carListing.findUnique({ where: { id: listingId } });
    if (!listing) throw new NotFoundException('Listing not found.');
    if (listing.status === ListingStatus.deleted || listing.status === ListingStatus.archived) {
      throw new BadRequestException('Cannot change status of a deleted listing.');
    }

    const prismaStatus =
      target === 'active'
        ? ListingStatus.active
        : target === 'booked'
          ? ListingStatus.booked
          : ListingStatus.inactive;

    const updated = await prisma.carListing.update({
      where: { id: listingId },
      data: { status: prismaStatus, manualOccupancyHold: target === 'booked' },
      include: this.adminListingInclude(),
    });

    if (target === 'active') {
      await syncCarBookedStatus(listingId);
      const refreshed = await prisma.carListing.findUnique({
        where: { id: listingId },
        include: this.adminListingInclude(),
      });
      if (refreshed) return this.mapAdminListing(refreshed);
    }

    return this.mapAdminListing(updated);
  }

  async rejectListing(listingId: string, payload: RejectListingDto) {
    const listing = await prisma.carListing.findUnique({
      where: { id: listingId },
      include: { owner: { select: { fullName: true } } },
    });
    if (!listing) throw new NotFoundException('Listing not found.');
    if (listing.status !== ListingStatus.pending_approval) {
      throw new BadRequestException('Only listings pending approval can be rejected.');
    }

    const updated = await prisma.carListing.update({
      where: { id: listingId },
      data: { status: ListingStatus.rejected },
    });

    this.notificationsService.emitInAppToUsers(
      [listing.ownerId],
      realtimeEvents.listingRejected,
      { listingId: listing.id, title: listing.title, reason: payload.reason },
    );
    this.notificationsService.queueEmailToUsers(
      [listing.ownerId],
      'Listing not approved — renting.rw',
      `Your listing "${listing.title}" was not approved. Reason: ${payload.reason}`,
      listingRejectedEmailHtml(listing.owner.fullName, listing.title, payload.reason),
    );

    return { ...updated, rejectionReason: payload.reason };
  }

  async deleteListing(listingId: string) {
    const listing = await prisma.carListing.findUnique({ where: { id: listingId } });
    if (!listing) throw new NotFoundException('Listing not found.');
    await prisma.carListing.delete({ where: { id: listingId } });
    return { deleted: true, listingId };
  }

  async adminCreateCar(payload: AdminCreateCarDto) {
    const owner = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: { id: true, roles: { select: { role: true } } },
    });
    if (!owner) throw new NotFoundException('User not found.');

    const hasOwnerRole = owner.roles.some((r) => r.role === RoleType.car_owner);
    if (!hasOwnerRole) {
      await prisma.userRole.create({ data: { userId: owner.id, role: RoleType.car_owner } });
      await prisma.user.update({
        where: { id: owner.id },
        data: { primaryRole: RoleType.car_owner },
      });
    }

    const listingCity = resolveListingCity(payload.locationText, payload.listingCity);

    const listing = await prisma.carListing.create({
      data: {
        ownerId: owner.id,
        title: payload.title,
        description: payload.description,
        vehicleType: payload.vehicleType,
        serviceType: payload.serviceType,
        brand: payload.brand,
        model: payload.model,
        year: payload.year,
        seats: payload.seats,
        transmission: payload.transmission,
        fuelType: payload.fuelType,
        listingCity,
        dailyRateInCityRwf: payload.dailyRateInCityRwf,
        dailyRateOutsideCityRwf: payload.dailyRateOutsideCityRwf,
        weeklyRateInCityRwf: payload.weeklyRateInCityRwf,
        weeklyRateOutsideCityRwf: payload.weeklyRateOutsideCityRwf,
        monthlyRateInCityRwf: payload.monthlyRateInCityRwf,
        monthlyRateOutsideCityRwf: payload.monthlyRateOutsideCityRwf,
        locationText: payload.locationText,
        photos: payload.photos ?? [],
        features: payload.features ?? [],
        status: ListingStatus.active,
      },
    });

    return listing;
  }

  async listDrivers(query: ListDriversQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const search = query.search?.trim();

    const userWhere: Prisma.UserWhereInput = search
      ? { OR: [{ fullName: { contains: search, mode: 'insensitive' } }, { email: { contains: search, mode: 'insensitive' } }] }
      : {};

    const where: Prisma.DriverProfileWhereInput = {
      user: userWhere,
      ...(query.status ? { status: query.status } : {}),
    };

    const [total, profiles] = await Promise.all([
      prisma.driverProfile.count({ where }),
      prisma.driverProfile.findMany({
        where,
        include: {
          user: { select: { id: true, fullName: true, email: true, phone: true, status: true, avatarUrl: true } },
        },
        orderBy: query.status === DriverProfileStatus.pending_approval ? { submittedAt: 'asc' } : { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      page,
      pageSize,
      total,
      items: profiles.map((profile) => ({
        ...profile,
        dailyRateRwf: Number(profile.dailyRateRwf),
      })),
    };
  }

  async getDriverDetail(driverProfileId: string) {
    const profile = await prisma.driverProfile.findUnique({
      where: { id: driverProfileId },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
            whatsapp: true,
            avatarUrl: true,
            trustScore: true,
            status: true,
          },
        },
      },
    });
    if (!profile) throw new NotFoundException('Driver profile not found.');
    return {
      ...profile,
      dailyRateRwf: Number(profile.dailyRateRwf),
      hourlyRateRwf: profile.hourlyRateRwf ? Number(profile.hourlyRateRwf) : null,
      weeklyRateRwf: profile.weeklyRateRwf ? Number(profile.weeklyRateRwf) : null,
      monthlyRateRwf: profile.monthlyRateRwf ? Number(profile.monthlyRateRwf) : null,
      rating: profile.rating ? Number(profile.rating) : null,
    };
  }

  async approveDriver(driverProfileId: string) {
    const profile = await prisma.driverProfile.findUnique({
      where: { id: driverProfileId },
      include: { user: { select: { fullName: true } } },
    });
    if (!profile) throw new NotFoundException('Driver profile not found.');
    if (profile.status !== DriverProfileStatus.pending_approval) {
      throw new BadRequestException('Only pending driver applications can be approved.');
    }

    const updated = await prisma.driverProfile.update({
      where: { id: driverProfileId },
      data: {
        status: DriverProfileStatus.approved,
        reviewedAt: new Date(),
        rejectionReason: null,
      },
    });

    this.notificationsService.emitInAppToUsers(
      [profile.userId],
      realtimeEvents.listingApproved,
      { driverProfileId: profile.id, fullName: profile.user.fullName },
    );
    this.notificationsService.queueEmailToUsers(
      [profile.userId],
      'Your driver profile is approved — renting.rw',
      `Hi ${profile.user.fullName}, your driver application has been approved. Your profile is now visible on renting.rw.`,
      `<p>Hi ${profile.user.fullName},</p><p>Your driver application has been approved. Customers can now find and book you on renting.rw.</p><p>Our team may award a separate verified badge after additional checks.</p>`,
    );

    return updated;
  }

  async setDriverAdminVerified(driverProfileId: string, verified: boolean) {
    const profile = await prisma.driverProfile.findUnique({
      where: { id: driverProfileId },
      include: { user: { select: { fullName: true } } },
    });
    if (!profile) throw new NotFoundException('Driver profile not found.');
    if (profile.status !== DriverProfileStatus.approved) {
      throw new BadRequestException('Only approved drivers can receive the verified badge.');
    }

    const updated = await prisma.driverProfile.update({
      where: { id: driverProfileId },
      data: { adminVerifiedAt: verified ? new Date() : null },
    });

    if (verified) {
      this.notificationsService.queueEmailToUsers(
        [profile.userId],
        'Verified badge on your driver profile — renting.rw',
        `Hi ${profile.user.fullName}, your driver profile now displays the renting.rw verified badge.`,
        `<p>Hi ${profile.user.fullName},</p><p>Your driver profile has been marked as verified. The verified badge is now visible to customers on renting.rw.</p>`,
      );
    }

    return { ...updated, adminVerified: verified };
  }

  async rejectDriver(driverProfileId: string, payload: RejectListingDto) {
    const profile = await prisma.driverProfile.findUnique({
      where: { id: driverProfileId },
      include: { user: { select: { fullName: true } } },
    });
    if (!profile) throw new NotFoundException('Driver profile not found.');
    if (profile.status !== DriverProfileStatus.pending_approval) {
      throw new BadRequestException('Only pending driver applications can be rejected.');
    }

    const updated = await prisma.driverProfile.update({
      where: { id: driverProfileId },
      data: {
        status: DriverProfileStatus.rejected,
        reviewedAt: new Date(),
        rejectionReason: payload.reason.trim(),
        adminVerifiedAt: null,
      },
    });

    this.notificationsService.emitInAppToUsers(
      [profile.userId],
      realtimeEvents.listingRejected,
      { driverProfileId: profile.id, fullName: profile.user.fullName, reason: payload.reason },
    );
    this.notificationsService.queueEmailToUsers(
      [profile.userId],
      'Driver application not approved — renting.rw',
      `Hi ${profile.user.fullName}, your driver application was not approved. Reason: ${payload.reason}`,
      `<p>Hi ${profile.user.fullName},</p><p>Your driver application was not approved.</p><p><strong>Reason:</strong> ${payload.reason}</p><p>You can update your information and submit again from your driver onboarding page.</p>`,
    );

    return { ...updated, rejectionReason: payload.reason };
  }

  async deleteDriver(driverProfileId: string) {
    const profile = await prisma.driverProfile.findUnique({ where: { id: driverProfileId } });
    if (!profile) throw new NotFoundException('Driver profile not found.');
    await prisma.driverProfile.delete({ where: { id: driverProfileId } });
    return { deleted: true, driverProfileId };
  }

  async adminCreateDriver(payload: AdminCreateDriverDto) {
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: { id: true, roles: { select: { role: true } } },
    });
    if (!user) throw new NotFoundException('User not found.');

    const existing = await prisma.driverProfile.findUnique({ where: { userId: user.id } });
    if (existing) throw new BadRequestException('User already has a driver profile.');

    const hasDriverRole = user.roles.some((r) => r.role === RoleType.driver);
    if (!hasDriverRole) {
      await prisma.userRole.create({ data: { userId: user.id, role: RoleType.driver } });
      await prisma.user.update({
        where: { id: user.id },
        data: { primaryRole: RoleType.driver },
      });
    }

    const profile = await prisma.driverProfile.create({
      data: {
        userId: user.id,
        driverCategory: payload.driverCategory,
        yearsExperience: payload.yearsExperience,
        biography: payload.biography,
        dailyRateRwf: payload.dailyRateRwf,
        hourlyRateRwf: payload.hourlyRateRwf,
        primaryCity: payload.primaryCity,
        languages: payload.languages,
        categories: payload.categories,
        vehicleTypes: payload.vehicleTypes,
        certifications: payload.certifications ?? [],
        serviceAreas: payload.serviceAreas,
        availabilityCalendar: [],
        status: DriverProfileStatus.approved,
        reviewedAt: new Date(),
      },
    });

    return profile;
  }

  async activateDriverSubscription(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: { roles: { select: { role: true } } },
    });
    if (!user) throw new NotFoundException('User not found.');

    const hasDriverRole = user.primaryRole === RoleType.driver || user.roles.some((r) => r.role === RoleType.driver);
    if (!hasDriverRole) throw new BadRequestException('User does not have the driver role.');

    const now = new Date();
    const renewsAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    await prisma.subscription.updateMany({
      where: { userId, kind: 'driver', status: SubscriptionStatus.active },
      data: { status: SubscriptionStatus.expired, endsAt: now },
    });

    const sub = await prisma.subscription.create({
      data: {
        userId,
        kind: 'driver',
        tier: 'standard',
        status: SubscriptionStatus.active,
        amountRwf: 0,
        paymentMethod: PaymentMethod.momo,
        externalRef: `admin-activated-${randomUUID()}`,
        startsAt: now,
        renewsAt,
      },
    });

    return { subscriptionId: sub.id, renewsAt: sub.renewsAt, userId };
  }

  async listDriverOverview(page = 1, pageSize = 30, search?: string) {
    const where: Prisma.UserWhereInput = {
      OR: [{ primaryRole: RoleType.driver }, { roles: { some: { role: RoleType.driver } } }],
      ...(search?.trim() ? {
        AND: [{
          OR: [
            { fullName: { contains: search.trim(), mode: 'insensitive' } },
            { email: { contains: search.trim(), mode: 'insensitive' } },
          ],
        }],
      } : {}),
    };

    const [total, users] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          createdAt: true,
          driverProfile: {
            select: {
              id: true,
              primaryCity: true,
              driverCategory: true,
              status: true,
              marketplaceVisibility: true,
            },
          },
          subscriptions: {
            where: { tier: 'free' },
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { id: true, status: true, renewsAt: true, startsAt: true },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    const now = new Date();
    return {
      page,
      pageSize,
      total,
      items: users.map((u) => {
        const sub = u.subscriptions[0] ?? null;
        const isSubActive = sub?.status === SubscriptionStatus.active && (sub.renewsAt === null || sub.renewsAt > now);
        return {
          id: u.id,
          fullName: u.fullName,
          email: u.email,
          phone: u.phone,
          createdAt: u.createdAt,
          hasProfile: u.driverProfile !== null,
          profileId: u.driverProfile?.id ?? null,
          primaryCity: u.driverProfile?.primaryCity ?? null,
          driverCategory: u.driverProfile?.driverCategory ?? null,
          subscriptionStatus: sub ? sub.status : null,
          subscriptionRenewsAt: sub?.renewsAt ?? null,
          isVisibleInSearch:
            u.driverProfile != null &&
            u.driverProfile.status !== DriverProfileStatus.draft &&
            u.driverProfile.marketplaceVisibility === MarketplaceVisibility.active,
        };
      }),
    };
  }

  async expireStaleDriverSubscriptions() {
    const now = new Date();
    const stale = await prisma.subscription.findMany({
      where: {
        tier: 'free',
        status: SubscriptionStatus.active,
        renewsAt: { not: null, lt: now },
      },
      select: { id: true, userId: true, user: { select: { fullName: true } } },
    });

    if (stale.length === 0) return { expired: 0 };

    await prisma.subscription.updateMany({
      where: { id: { in: stale.map((s) => s.id) } },
      data: { status: SubscriptionStatus.expired, endsAt: now },
    });

    for (const sub of stale) {
      this.notificationsService.queueEmailToUsers(
        [sub.userId],
        'Your driver listing has expired — renting.rw',
        'Your monthly driver subscription has expired. Renew to stay visible to customers.',
        subscriptionExpiredEmailHtml(sub.user.fullName, 'driver'),
      );
    }

    return { expired: stale.length };
  }

  private normalizeExternalApplyUrl(value?: string | null): string | null {
    if (value == null) return null;
    const trimmed = value.trim();
    if (!trimmed) return null;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new Error('invalid protocol');
      }
      return parsed.toString();
    } catch {
      throw new BadRequestException('External apply link must be a valid http or https URL.');
    }
  }

  /** One paginated Clerk scan per request instead of one API call per user row. */
  private async clerkAdminClerkIds(): Promise<Set<string>> {
    const secretKey = process.env.CLERK_SECRET_KEY;
    if (!secretKey) return new Set();
    try {
      const clerk = createClerkClient({ secretKey });
      const adminIds = new Set<string>();
      const limit = 100;
      let offset = 0;
      for (let page = 0; page < 10; page += 1) {
        const batch = await clerk.users.getUserList({ limit, offset });
        for (const clerkUser of batch.data) {
          if (clerkUser.publicMetadata?.role === 'admin') {
            adminIds.add(clerkUser.id);
          }
        }
        if (batch.data.length < limit) break;
        offset += limit;
      }
      return adminIds;
    } catch {
      return new Set();
    }
  }

  async grantAdminRole(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, clerkId: true, email: true },
    });
    if (!user) throw new NotFoundException('User not found.');
    if (!user.clerkId) throw new BadRequestException('User does not have a linked Clerk account.');

    const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
    await clerk.users.updateUserMetadata(user.clerkId, {
      publicMetadata: { role: 'admin' },
    });

    return { userId: user.id, email: user.email, adminGranted: true };
  }

  async revokeAdminRole(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, clerkId: true, email: true },
    });
    if (!user) throw new NotFoundException('User not found.');
    if (!user.clerkId) throw new BadRequestException('User does not have a linked Clerk account.');

    const clerk = createClerkClient({ secretKey: process.env.CLERK_SECRET_KEY });
    await clerk.users.updateUserMetadata(user.clerkId, {
      publicMetadata: { role: null },
    });

    return { userId: user.id, email: user.email, adminRevoked: true };
  }

  private async ensureUserExists(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });

    if (!user) {
      throw new NotFoundException('User not found.');
    }
  }

  private trustTierRange(trustTier: TrustTierFilter) {
    switch (trustTier) {
      case TrustTierFilter.platinum:
        return { gte: 100 };
      case TrustTierFilter.gold:
        return { gte: 95, lt: 100 };
      case TrustTierFilter.silver:
        return { gte: 90, lt: 95 };
      case TrustTierFilter.bronze:
        return { gte: 85, lt: 90 };
      case TrustTierFilter.standard:
        return { gte: 80, lt: 85 };
      case TrustTierFilter.warning:
        return { gte: 60, lt: 80 };
      case TrustTierFilter.suspended:
        return { lt: 60 };
    }
  }

  private deriveTrustTier(score: number): string {
    if (score >= 100) return 'Platinum';
    if (score >= 95) return 'Gold';
    if (score >= 90) return 'Silver';
    if (score >= 85) return 'Bronze';
    if (score >= 80) return 'Standard';
    if (score < 60) return 'Suspended';
    return 'Warning';
  }

  private computeTrustDistribution(scores: number[]) {
    const distribution = {
      platinum: 0,
      gold: 0,
      silver: 0,
      bronze: 0,
      standard: 0,
      warning: 0,
      suspended: 0,
    };

    for (const score of scores) {
      if (score >= 100) distribution.platinum += 1;
      else if (score >= 95) distribution.gold += 1;
      else if (score >= 90) distribution.silver += 1;
      else if (score >= 85) distribution.bronze += 1;
      else if (score >= 80) distribution.standard += 1;
      else if (score < 60) distribution.suspended += 1;
      else distribution.warning += 1;
    }

    return distribution;
  }

  async listPromoCodes() {
    return prisma.promoCode.findMany({ orderBy: { createdAt: 'desc' } });
  }

  async createPromoCode(payload: CreatePromoCodeDto) {
    if (payload.discountPercent == null && payload.discountRwf == null) {
      throw new BadRequestException('Set a percent discount or a RWF discount.');
    }
    return prisma.promoCode.create({
      data: {
        code: normalizePromoCode(payload.code),
        kind: payload.kind,
        discountPercent: payload.discountPercent,
        discountRwf: payload.discountRwf,
        maxRedemptions: payload.maxRedemptions,
        startsAt: payload.startsAt ? new Date(payload.startsAt) : undefined,
        endsAt: payload.endsAt ? new Date(payload.endsAt) : undefined,
        isActive: payload.isActive ?? true,
      },
    });
  }

  async updatePromoCode(id: string, payload: UpdatePromoCodeDto) {
    const existing = await prisma.promoCode.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Promo code not found.');
    return prisma.promoCode.update({
      where: { id },
      data: {
        kind: payload.kind === undefined ? undefined : payload.kind,
        discountPercent: payload.discountPercent === undefined ? undefined : payload.discountPercent,
        discountRwf: payload.discountRwf === undefined ? undefined : payload.discountRwf,
        maxRedemptions: payload.maxRedemptions === undefined ? undefined : payload.maxRedemptions,
        startsAt: payload.startsAt === undefined ? undefined : payload.startsAt ? new Date(payload.startsAt) : null,
        endsAt: payload.endsAt === undefined ? undefined : payload.endsAt ? new Date(payload.endsAt) : null,
        isActive: payload.isActive,
      },
    });
  }

  async deletePromoCode(id: string) {
    const existing = await prisma.promoCode.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Promo code not found.');
    await prisma.promoCode.delete({ where: { id } });
    return { success: true };
  }

  // ── Site Banners ────────────────────────────────────────────────────────────

  async listBanners() {
    return prisma.siteBanner.findMany({ orderBy: { createdAt: 'desc' } });
  }

  async createBanner(data: { message: string; ctaText?: string; ctaUrl?: string; isActive?: boolean }) {
    return prisma.siteBanner.create({ data });
  }

  async updateBanner(id: string, data: { message?: string; ctaText?: string | null; ctaUrl?: string | null; isActive?: boolean }) {
    const banner = await prisma.siteBanner.findUnique({ where: { id } });
    if (!banner) throw new NotFoundException('Banner not found');
    return prisma.siteBanner.update({ where: { id }, data });
  }

  async deleteBanner(id: string) {
    const banner = await prisma.siteBanner.findUnique({ where: { id } });
    if (!banner) throw new NotFoundException('Banner not found');
    await prisma.siteBanner.delete({ where: { id } });
    return { success: true };
  }

  async getActiveBanner() {
    return prisma.siteBanner.findFirst({ where: { isActive: true }, orderBy: { createdAt: 'desc' } });
  }

  async listJobOpenings() {
    return prisma.jobOpening.findMany({ orderBy: { createdAt: 'desc' } });
  }

  async listActiveJobOpenings() {
    const rows = await prisma.jobOpening.findMany({
      where: publicJobOpeningWhere(),
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        title: true,
        employmentType: true,
        location: true,
        description: true,
        externalApplyUrl: true,
        applicationDeadline: true,
        createdAt: true,
      },
    });
    return rows.map(serializePublicJobOpening);
  }

  async createJobOpening(data: CreateJobOpeningDto) {
    return prisma.jobOpening.create({
      data: {
        title: data.title.trim(),
        employmentType: data.employmentType.trim(),
        location: data.location.trim(),
        description: data.description.trim(),
        externalApplyUrl: this.normalizeExternalApplyUrl(data.externalApplyUrl),
        applicationDeadline: parseJobApplicationDeadline(data.applicationDeadline),
        isActive: data.isActive ?? true,
      },
    });
  }

  async updateJobOpening(id: string, data: UpdateJobOpeningDto) {
    const existing = await prisma.jobOpening.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Job opening not found.');
    return prisma.jobOpening.update({
      where: { id },
      data: {
        ...(data.title !== undefined ? { title: data.title.trim() } : {}),
        ...(data.employmentType !== undefined ? { employmentType: data.employmentType.trim() } : {}),
        ...(data.location !== undefined ? { location: data.location.trim() } : {}),
        ...(data.description !== undefined ? { description: data.description.trim() } : {}),
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
        ...(data.externalApplyUrl !== undefined
          ? { externalApplyUrl: this.normalizeExternalApplyUrl(data.externalApplyUrl) }
          : {}),
        ...(data.applicationDeadline !== undefined
          ? { applicationDeadline: parseJobApplicationDeadline(data.applicationDeadline) }
          : {}),
      },
    });
  }

  async deleteJobOpening(id: string) {
    const existing = await prisma.jobOpening.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Job opening not found.');
    await prisma.jobOpening.delete({ where: { id } });
    return { success: true };
  }

  async listJobApplications(query: ListJobApplicationsQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const where: Prisma.JobApplicationWhereInput = query.jobOpeningId
      ? { jobOpeningId: query.jobOpeningId }
      : {};

    const [total, rows] = await Promise.all([
      prisma.jobApplication.count({ where }),
      prisma.jobApplication.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          jobOpening: { select: { id: true, title: true } },
        },
      }),
    ]);

    return {
      page,
      pageSize,
      total,
      items: rows.map((row) => ({
        id: row.id,
        roleTitle: row.roleTitle,
        jobOpeningId: row.jobOpeningId,
        jobTitle: row.jobOpening?.title ?? null,
        fullName: row.fullName,
        email: row.email,
        phone: row.phone,
        message: row.message,
        createdAt: row.createdAt,
      })),
    };
  }

  async applyToJob(jobId: string | null, payload: ApplyJobDto) {
    let role = 'Open application';
    if (jobId) {
      const job = await prisma.jobOpening.findFirst({
        where: { AND: [{ id: jobId }, publicJobOpeningWhere()] },
      });
      if (!job) throw new NotFoundException('This job is no longer open.');
      if (job.externalApplyUrl) {
        throw new BadRequestException('This role uses an external application link. Apply on the careers page.');
      }
      assertJobAcceptingApplications(job.applicationDeadline);
      role = job.title;
    }

    const fullName = payload.fullName.trim();
    const email = payload.email.trim();
    const phone = payload.phone.trim();
    const message = payload.message.trim();

    const application = await prisma.jobApplication.create({
      data: {
        jobOpeningId: jobId,
        roleTitle: role,
        fullName,
        email,
        phone,
        message,
      },
    });

    const subject = (jobId ? `Application: ${role}` : 'Open application — Renting.rw').replace(/[\r\n]+/g, ' ');
    const text = [
      `New careers application on renting.rw`,
      ``,
      `Role: ${role}`,
      `Name: ${fullName}`,
      `Email: ${email}`,
      `Phone: ${phone}`,
      ``,
      message,
      ``,
      `Application ID: ${application.id}`,
    ].join('\n');

    const adminApplicationsUrl = adminCareersApplicationsUrl();
    const html = careersApplicationEmailHtml({
      roleTitle: role,
      fullName,
      email,
      phone,
      message,
      applicationId: application.id,
      adminApplicationsUrl,
    });

    const whatsappText = [
      'New careers application',
      '',
      role,
      `Name: ${fullName}`,
      `Phone: ${phone}`,
      `Email: ${email}`,
      '',
      `Applications: ${adminApplicationsUrl}`,
    ].join('\n');
    const smsText = `Careers application: ${fullName} — ${role}. ${phone}. Admin: ${adminApplicationsUrl}`;

    this.notificationsService.queueAdminDeskAlert(subject, text, html, { whatsappText, smsText });
    this.notificationsService.emitInAppToAdmin(realtimeEvents.careersNewApplication, {
      applicationId: application.id,
      jobOpeningId: jobId,
      roleTitle: role,
      fullName,
      email,
      phone,
    });

    const emailQueued = Boolean(process.env.RESEND_API_KEY?.trim());

    return { sent: true, applicationId: application.id, emailQueued };
  }

  private disputePriority(status: DisputeStatus, createdAt: Date): 'low' | 'medium' | 'high' {
    if (status === DisputeStatus.escalated) {
      return 'high';
    }
    const ageHours = (Date.now() - createdAt.getTime()) / (1000 * 60 * 60);
    if (ageHours >= 48) {
      return 'high';
    }
    if (ageHours >= 24 || status === DisputeStatus.waiting_evidence) {
      return 'medium';
    }
    return 'low';
  }

  private bookingOutcomeLabel(status: BookingStatus): string {
    if (status === BookingStatus.completed || status === BookingStatus.auto_completed) return 'Completed';
    if (status === BookingStatus.pending) return 'Waiting';
    if (status === BookingStatus.confirmed || status === BookingStatus.active) return 'Confirmed';
    if (status === BookingStatus.disputed) return 'Disputed';
    if (
      status === BookingStatus.cancelled_by_owner ||
      status === BookingStatus.cancelled_by_renter ||
      status === BookingStatus.cancelled_admin
    ) {
      return 'Cancelled';
    }
    return 'Declined';
  }

  private marketplaceServiceLabel(serviceType: ServiceType, source: 'car' | 'driver'): string {
    if (serviceType === ServiceType.airport_transfer) return 'Airport transfer';
    if (serviceType === ServiceType.private_driver) return 'Private driver';
    if (source === 'driver') return 'Hire a driver';
    return 'Car rental';
  }

  private topMarketplaceCities(
    cars: Array<{ listingCity: string; _count: { _all: number } }>,
    drivers: Array<{ primaryCity: string; _count: { _all: number } }>,
    taxis: Array<{ city: string; _count: { _all: number } }>,
  ) {
    const rows = new Map<string, { city: string; cars: number; drivers: number; taxis: number }>();
    const add = (raw: string, key: 'cars' | 'drivers' | 'taxis', count: number) => {
      const city = raw.trim();
      if (!city) return;
      const id = city.toLocaleLowerCase();
      const row = rows.get(id) ?? { city, cars: 0, drivers: 0, taxis: 0 };
      row[key] += count;
      rows.set(id, row);
    };
    for (const item of cars) add(item.listingCity, 'cars', item._count._all);
    for (const item of drivers) add(item.primaryCity, 'drivers', item._count._all);
    for (const item of taxis) add(item.city, 'taxis', item._count._all);
    return [...rows.values()]
      .sort((a, b) => b.cars + b.drivers + b.taxis - (a.cars + a.drivers + a.taxis))
      .slice(0, 8);
  }

  private monthKey(value: Date) {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, '0');
    return `${year}-${month}`;
  }

  async listTaxis(query: { search?: string; status?: string; page?: number; pageSize?: number }) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const search = query.search?.trim();
    const where: Prisma.TaxiDriverWhereInput = {
      ...(query.status ? { status: query.status as TaxiDriverStatus } : {}),
      ...(search
        ? {
            OR: [
              { fullName: { contains: search, mode: 'insensitive' } },
              { phone: { contains: search, mode: 'insensitive' } },
              { city: { contains: search, mode: 'insensitive' } },
              { plate: { contains: search, mode: 'insensitive' } },
              { carModel: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [total, items] = await Promise.all([
      prisma.taxiDriver.count({ where }),
      prisma.taxiDriver.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          user: { select: { id: true, email: true, fullName: true, phone: true } },
        },
      }),
    ]);
    return { page, pageSize, total, items };
  }

  async setDriverMarketplaceVisibility(driverProfileId: string, target: MarketplaceVisibilityStatus) {
    const profile = await prisma.driverProfile.findUnique({ where: { id: driverProfileId } });
    if (!profile) throw new NotFoundException('Driver profile not found.');
    const updated = await prisma.driverProfile.update({
      where: { id: driverProfileId },
      data: {
        marketplaceVisibility: target as MarketplaceVisibility,
        manualOccupancyHold: target === 'booked',
      },
    });
    if (target === 'active') {
      await syncDriverBookedStatus(updated.userId);
      return prisma.driverProfile.findUniqueOrThrow({ where: { id: driverProfileId } });
    }
    return updated;
  }

  async approveTaxi(taxiId: string) {
    const taxi = await prisma.taxiDriver.findUnique({
      where: { id: taxiId },
      include: { user: { select: { id: true, fullName: true } } },
    });
    if (!taxi) throw new NotFoundException('Taxi driver not found.');
    if (taxi.status !== TaxiDriverStatus.pending && taxi.status !== TaxiDriverStatus.rejected) {
      throw new BadRequestException('Only pending or rejected taxi drivers can be approved.');
    }

    const updated = await prisma.taxiDriver.update({
      where: { id: taxiId },
      data: { status: TaxiDriverStatus.active },
    });

    if (taxi.userId) {
      const name = taxi.user?.fullName || taxi.fullName;
      this.notificationsService.queueEmailToUsers(
        [taxi.userId],
        'Your taxi profile is approved — renting.rw',
        `Hi ${name}, your taxi driver profile has been approved. Customers can now find you on renting.rw.`,
        `<p>Hi ${name},</p><p>Your taxi driver profile has been approved. Customers can now find you in taxi search on renting.rw.</p>`,
      );
    }

    return updated;
  }

  async deleteTaxi(taxiId: string) {
    const taxi = await prisma.taxiDriver.findUnique({ where: { id: taxiId } });
    if (!taxi) throw new NotFoundException('Taxi driver not found.');
    await prisma.taxiDriver.delete({ where: { id: taxiId } });
    return { deleted: true, taxiId };
  }

  async setTaxiMarketplaceStatus(taxiId: string, status: TaxiDriverStatus) {
    const next = status === TaxiDriverStatus.approved ? TaxiDriverStatus.active : status;
    try {
      return await prisma.taxiDriver.update({
        where: { id: taxiId },
        data: { status: next },
      });
    } catch {
      throw new NotFoundException('Taxi driver not found.');
    }
  }

  private lastSixMonthKeys(now: Date) {
    return Array.from({ length: 6 }).map((_, index) => {
      const monthDate = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1);
      return this.monthKey(monthDate);
    });
  }
}
