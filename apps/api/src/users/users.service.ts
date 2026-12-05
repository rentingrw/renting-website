import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { type Prisma, type RoleType } from '@prisma/client';
import { prisma } from '../database/prisma';
import { NotificationsService } from '../notifications/notifications.service';

import type { UpdateMeDto } from './dto/update-me.dto';
import type { SubmitKycDto } from './dto/submit-kyc.dto';
import type { UpsertHosterProfileDto } from './dto/upsert-hoster-profile.dto';
@Injectable()
export class UsersService {
  constructor(private readonly notificationsService: NotificationsService) {}

  async getMe(clerkUserId: string) {
    const user = await prisma.user.findUnique({
      where: { clerkId: clerkUserId },
      include: {
        roles: true,
        taxiDriver: { select: { id: true } },
        driverProfile: { select: { id: true } },
        carOwnerProfile: { select: { companyName: true, workAddress: true, contactPhone: true, hostType: true } },
        companyPartnerApplication: {
          select: {
            id: true,
            companyName: true,
            status: true,
            rejectionReason: true,
            submittedAt: true,
            reviewedAt: true,
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('User not found. Sync your account first.');
    }
    if (user.deletedAt) {
      throw new ForbiddenException('This account has been deactivated.');
    }

    const roles = new Set<RoleType>([user.primaryRole, ...user.roles.map((item) => item.role)]);

    return {
      id: user.id,
      clerkId: user.clerkId,
      email: user.email,
      phone: user.phone,
      whatsapp: user.whatsapp,
      fullName: user.fullName,
      profilePhotoUrl: user.avatarUrl,
      status: user.status,
      primaryRole: user.primaryRole,
      roles: Array.from(roles),
      languagePreference: user.languagePreference,
      isVerified: user.isVerified,
      hasTaxiProfile: Boolean(user.taxiDriver),
      hasDriverProfile: Boolean(user.driverProfile),
      hosterProfile: user.carOwnerProfile
        ? {
            hostType: user.carOwnerProfile.hostType,
            companyName: user.carOwnerProfile.companyName,
            workAddress: user.carOwnerProfile.workAddress,
            contactPhone: user.carOwnerProfile.contactPhone,
          }
        : null,
      companyPartnerApplication: user.companyPartnerApplication
        ? {
            id: user.companyPartnerApplication.id,
            companyName: user.companyPartnerApplication.companyName,
            status: user.companyPartnerApplication.status,
            rejectionReason: user.companyPartnerApplication.rejectionReason,
            submittedAt: user.companyPartnerApplication.submittedAt,
            reviewedAt: user.companyPartnerApplication.reviewedAt,
          }
        : null,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  async updateMe(clerkUserId: string, payload: UpdateMeDto) {
    const user = await prisma.user.findUnique({
      where: { clerkId: clerkUserId },
    });

    if (!user) {
      throw new NotFoundException('User not found. Sync your account first.');
    }
    if (user.deletedAt) {
      throw new ForbiddenException('This account has been deactivated.');
    }

    const updateData: Prisma.UserUpdateInput = {};

    if (payload.fullName !== undefined) {
      updateData.fullName = payload.fullName;
    }
    if (payload.profilePhotoUrl !== undefined) {
      updateData.avatarUrl = payload.profilePhotoUrl;
    }
    if (payload.languagePreference !== undefined) {
      updateData.languagePreference = payload.languagePreference;
    }
    if (payload.phone !== undefined) {
      const nextPhone = payload.phone.trim();
      if (nextPhone && nextPhone.replace(/\D/g, '').length < 9) {
        throw new BadRequestException('Enter a phone number we can call, including the 07 prefix.');
      }
      const hadPhone = Boolean(user.phone?.trim());
      updateData.phone = nextPhone || null;
      if (!hadPhone && nextPhone) {
        this.notificationsService.queueAdminContactAlert({
          subject: 'Phone number added on renting.rw',
          intro: `${user.fullName} added a phone number. This is the easiest way to reach them.`,
          rows: [
            { label: 'Name', value: user.fullName },
            { label: 'Phone', value: nextPhone },
            { label: 'WhatsApp', value: user.whatsapp },
            { label: 'Email', value: user.email },
          ],
        });
      }
    }
    if (payload.whatsapp !== undefined) {
      updateData.whatsapp = payload.whatsapp.trim() || null;
    }

    return prisma.user.update({
      where: { id: user.id },
      data: updateData,
      select: {
        id: true,
        email: true,
        fullName: true,
        phone: true,
        whatsapp: true,
        avatarUrl: true,
        languagePreference: true,
        updatedAt: true,
      },
    });
  }

  async submitKyc(clerkUserId: string, payload: SubmitKycDto) {
    const user = await prisma.user.findUnique({
      where: { clerkId: clerkUserId },
      select: { id: true, deletedAt: true, primaryRole: true },
    });

    if (!user) throw new NotFoundException('User not found. Sync your account first.');
    if (user.deletedAt) throw new ForbiddenException('This account has been deactivated.');

    const profile = await prisma.carOwnerProfile.upsert({
      where: { userId: user.id },
      update: {
        ...(payload.nationalIdNumber !== undefined && { nationalIdNumber: payload.nationalIdNumber }),
        ...(payload.tinNumber !== undefined && { tinNumber: payload.tinNumber }),
        ...(payload.companyName !== undefined && { companyName: payload.companyName }),
      },
      create: {
        userId: user.id,
        nationalIdNumber: payload.nationalIdNumber,
        tinNumber: payload.tinNumber,
        companyName: payload.companyName,
      },
    });

    return {
      id: profile.id,
      nationalIdNumber: profile.nationalIdNumber,
      tinNumber: profile.tinNumber,
      companyName: profile.companyName,
      verifiedAt: profile.verifiedAt,
      isVerified: profile.verifiedAt !== null,
    };
  }

  async getKycStatus(clerkUserId: string) {
    const user = await prisma.user.findUnique({
      where: { clerkId: clerkUserId },
      select: { id: true, deletedAt: true, isVerified: true },
    });

    if (!user) throw new NotFoundException('User not found. Sync your account first.');
    if (user.deletedAt) throw new ForbiddenException('This account has been deactivated.');

    const profile = await prisma.carOwnerProfile.findUnique({
      where: { userId: user.id },
      select: {
        nationalIdNumber: true,
        tinNumber: true,
        companyName: true,
        verifiedAt: true,
      },
    });

    return {
      isVerified: user.isVerified,
      hasSubmittedKyc: profile !== null && (!!profile.nationalIdNumber || !!profile.tinNumber),
      verifiedAt: profile?.verifiedAt ?? null,
      companyName: profile?.companyName ?? null,
      nationalIdSubmitted: !!profile?.nationalIdNumber,
      tinSubmitted: !!profile?.tinNumber,
    };
  }

  async adminVerifyUser(userId: string) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found.');

    const profile = await prisma.carOwnerProfile.findUnique({ where: { userId } });
    if (!profile) throw new BadRequestException('User has not submitted KYC information.');

    await prisma.$transaction([
      prisma.carOwnerProfile.update({
        where: { userId },
        data: { verifiedAt: new Date() },
      }),
      prisma.user.update({
        where: { id: userId },
        data: { isVerified: true },
      }),
    ]);

    return { userId, isVerified: true, verifiedAt: new Date() };
  }

  async addSecondaryRole(clerkUserId: string, role: RoleType) {
    const user = await prisma.user.findUnique({
      where: { clerkId: clerkUserId },
      select: { id: true, primaryRole: true, deletedAt: true },
    });

    if (!user) {
      throw new NotFoundException('User not found. Sync your account first.');
    }
    if (user.deletedAt) {
      throw new ForbiddenException('This account has been deactivated.');
    }

    const existingRole = await prisma.userRole.findUnique({
      where: {
        userId_role: {
          userId: user.id,
          role,
        },
      },
    });

    if (!existingRole) {
      await prisma.userRole.create({
        data: {
          userId: user.id,
          role,
        },
      });
    }

    const roles = await prisma.userRole.findMany({
      where: { userId: user.id },
      select: { role: true },
    });

    const allRoles = new Set<RoleType>([user.primaryRole, ...roles.map((item) => item.role)]);

    return {
      roles: Array.from(allRoles),
      roleAdded: !existingRole,
    };
  }

  async upsertHosterProfile(clerkUserId: string, payload: UpsertHosterProfileDto) {
    const user = await prisma.user.findUnique({
      where: { clerkId: clerkUserId },
      select: {
        id: true,
        deletedAt: true,
        primaryRole: true,
        fullName: true,
        email: true,
        phone: true,
        whatsapp: true,
      },
    });
    if (!user) throw new NotFoundException('User not found. Sync your account first.');
    if (user.deletedAt) throw new ForbiddenException('This account has been deactivated.');

    const existingHost = await prisma.carOwnerProfile.findUnique({
      where: { userId: user.id },
      select: { id: true },
    });

    await this.addSecondaryRole(clerkUserId, 'car_owner');

    if (payload.contactPhone?.trim()) {
      await prisma.user.update({
        where: { id: user.id },
        data: { phone: payload.contactPhone.trim(), primaryRole: user.primaryRole === 'renter' ? 'car_owner' : undefined },
      });
    } else if (user.primaryRole === 'renter') {
      await prisma.user.update({ where: { id: user.id }, data: { primaryRole: 'car_owner' } });
    }

    if (payload.hostType === 'company') {
      const approved = await prisma.companyPartnerApplication.findUnique({
        where: { userId: user.id },
        select: { status: true },
      });
      if (approved?.status !== 'approved') {
        throw new BadRequestException(
          'Company privileges come from an approved partner application. Apply under Partners first.',
        );
      }
    }

    const profile = await prisma.carOwnerProfile.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        hostType: payload.hostType,
        companyName: payload.companyName,
        workAddress: payload.workAddress,
        contactPhone: payload.contactPhone,
      },
      update: {
        ...(payload.hostType !== undefined ? { hostType: payload.hostType } : {}),
        ...(payload.companyName !== undefined ? { companyName: payload.companyName } : {}),
        ...(payload.workAddress !== undefined ? { workAddress: payload.workAddress } : {}),
        ...(payload.contactPhone !== undefined ? { contactPhone: payload.contactPhone } : {}),
      },
    });

    if (!existingHost) {
      this.notificationsService.queueAdminContactAlert({
        subject: 'New host on renting.rw',
        intro: 'Someone started hosting a car. Reach them for any missing details.',
        rows: [
          { label: 'Name', value: user.fullName },
          { label: 'Phone', value: payload.contactPhone || user.phone },
          { label: 'WhatsApp', value: user.whatsapp },
          { label: 'Email', value: user.email },
          { label: 'Host type', value: payload.hostType },
          { label: 'Company', value: payload.companyName },
          { label: 'Address', value: payload.workAddress },
        ],
      });
    }

    return {
      id: profile.id,
      hostType: profile.hostType,
      companyName: profile.companyName,
      workAddress: profile.workAddress,
      contactPhone: profile.contactPhone,
    };
  }

  async getPublicProfile(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        fullName: true,
        avatarUrl: true,
        primaryRole: true,
        driverProfile: { select: { id: true, primaryCity: true, rating: true, completedTrips: true } },
      },
    });
    if (!user) {
      throw new NotFoundException('User not found.');
    }
    return {
      id: user.id,
      fullName: user.fullName,
      avatarUrl: user.avatarUrl,
      primaryRole: user.primaryRole,
      driverProfileId: user.driverProfile?.id ?? null,
      driverPrimaryCity: user.driverProfile?.primaryCity ?? null,
      rating: user.driverProfile?.rating ? Number(user.driverProfile.rating) : null,
      completedTrips: user.driverProfile?.completedTrips ?? 0,
    };
  }
}
