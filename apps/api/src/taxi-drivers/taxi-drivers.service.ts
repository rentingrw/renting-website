import { BadRequestException, ConflictException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { TaxiDriverStatus } from '@prisma/client';

import type { AuthenticatedUser } from '../auth/types/authenticated-request.interface';
import { prisma } from '../database/prisma';
import { NotificationsService } from '../notifications/notifications.service';
import { taxiDriverRegisteredEmailHtml } from '../notifications/email-templates';
import { assertAndRecordProviderAgreement } from '../common/provider-agreement.util';
import type { RegisterTaxiDriverDto } from './dto/register-taxi-driver.dto';
import { canDriverControlTaxiStatus, isPublicTaxiStatus, PUBLIC_TAXI_STATUSES } from './taxi-visibility';

const RESEND_FROM = process.env.RESEND_FROM_EMAIL ?? 'renting.rw <noreply@renting.rw>';

async function sendEmail(to: string, subject: string, html: string) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return;
  await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: RESEND_FROM, to: [to], subject, html }),
  });
}

const taxiSelect = {
  id: true,
  userId: true,
  fullName: true,
  phone: true,
  whatsapp: true,
  city: true,
  workLocationText: true,
  languages: true,
  contactPhoneEnabled: true,
  contactWhatsappEnabled: true,
  seats: true,
  details: true,
  carModel: true,
  plate: true,
  vehicleType: true,
  features: true,
  photos: true,
  photoUrl: true,
  profilePhotoUrl: true,
  status: true,
  createdAt: true,
} as const;

function assertContactPayload(payload: RegisterTaxiDriverDto) {
  const phoneOn = payload.contactPhoneEnabled !== false;
  const whatsappOn = payload.contactWhatsappEnabled !== false;
  if (!phoneOn && !whatsappOn) {
    throw new BadRequestException('Enable at least one contact method: phone call or WhatsApp.');
  }
  if (phoneOn && !payload.phone?.trim()) {
    throw new BadRequestException('Phone number is required when phone calls are enabled.');
  }
  if (whatsappOn && !payload.whatsapp?.trim()) {
    throw new BadRequestException('WhatsApp number is required when WhatsApp is enabled.');
  }
}

function normalizePayload(payload: RegisterTaxiDriverDto) {
  const photos = (payload.photos?.filter(Boolean) ?? []).slice(0, 5);
  const photoUrl = payload.photoUrl ?? photos[0];
  if (!photoUrl) {
    throw new BadRequestException('Add at least one car photo.');
  }
  if (!payload.profilePhotoUrl?.trim()) {
    throw new BadRequestException('Profile photo is required.');
  }
  assertContactPayload(payload);
  return {
    photos,
    photoUrl,
    seats: payload.seats,
    contactPhoneEnabled: payload.contactPhoneEnabled !== false,
    contactWhatsappEnabled: payload.contactWhatsappEnabled !== false,
    workLocationText: payload.workLocationText?.trim() || payload.city.trim(),
  };
}

@Injectable()
export class TaxiDriversService {
  constructor(private readonly notificationsService: NotificationsService) {}

  async register(payload: RegisterTaxiDriverDto, authUser: AuthenticatedUser) {
    if (!authUser?.clerkUserId) {
      throw new UnauthorizedException('Sign in to register as a taxi driver.');
    }
    const user = await prisma.user.findUnique({
      where: { clerkId: authUser.clerkUserId },
      select: { id: true, email: true, taxiDriver: { select: { id: true } } },
    });
    if (!user) throw new UnauthorizedException('User not found. Sync your account first.');
    if (user.taxiDriver) {
      throw new ConflictException('You already have a taxi driver profile.');
    }

    await assertAndRecordProviderAgreement(user.id, payload);

    const normalized = normalizePayload(payload);

    const created = await prisma.taxiDriver.create({
      data: {
        userId: user.id,
        fullName: payload.fullName.trim(),
        phone: payload.phone.trim(),
        whatsapp: payload.whatsapp?.trim() || null,
        city: payload.city.trim(),
        workLocationText: normalized.workLocationText,
        languages: payload.languages,
        contactPhoneEnabled: normalized.contactPhoneEnabled,
        contactWhatsappEnabled: normalized.contactWhatsappEnabled,
        seats: payload.seats,
        details: payload.details?.trim(),
        carModel: payload.carModel.trim(),
        plate: payload.plate.trim(),
        vehicleType: payload.vehicleType,
        features: payload.features ?? [],
        photos: normalized.photos.length ? normalized.photos : [normalized.photoUrl],
        photoUrl: normalized.photoUrl,
        profilePhotoUrl: payload.profilePhotoUrl.trim(),
        status: TaxiDriverStatus.pending,
      },
      select: taxiSelect,
    });

    const phoneTaken = await prisma.user.findFirst({
      where: { phone: payload.phone, id: { not: user.id } },
      select: { id: true },
    });
    await prisma.user.update({
      where: { id: user.id },
      data: {
        ...(phoneTaken ? {} : { phone: payload.phone.trim() }),
        ...(payload.whatsapp?.trim() ? { whatsapp: payload.whatsapp.trim() } : {}),
        avatarUrl: payload.profilePhotoUrl.trim(),
      },
    });

    this.notificationsService.queueAdminContactAlert({
      subject: 'New taxi driver on renting.rw',
      intro: 'Someone registered as a taxi driver. They stay hidden until you approve them. Reach them if you need more information.',
      rows: [
        { label: 'Name', value: payload.fullName },
        { label: 'Phone', value: payload.phone },
        { label: 'WhatsApp', value: payload.whatsapp },
        { label: 'Email', value: user.email },
        { label: 'City', value: payload.city },
        { label: 'Work area', value: normalized.workLocationText },
        { label: 'Vehicle', value: [payload.carModel, payload.plate].filter(Boolean).join(' · ') },
      ],
    });

    if (user.email) {
      void sendEmail(
        user.email,
        'Taxi driver registration received — renting.rw',
        taxiDriverRegisteredEmailHtml(payload.fullName.trim()),
      ).catch(() => undefined);
    }

    return created;
  }

  async getMine(authUser: AuthenticatedUser) {
    const user = await this.requireUser(authUser);
    const taxi = await prisma.taxiDriver.findUnique({
      where: { userId: user.id },
      select: taxiSelect,
    });
    if (!taxi) throw new NotFoundException('Taxi profile not found.');
    return taxi;
  }

  async updateMine(authUser: AuthenticatedUser, payload: RegisterTaxiDriverDto) {
    const user = await this.requireUser(authUser);
    const existing = await prisma.taxiDriver.findUnique({ where: { userId: user.id } });
    if (!existing) throw new NotFoundException('Taxi profile not found. Register first.');
    const normalized = normalizePayload(payload);
    return prisma.taxiDriver.update({
      where: { id: existing.id },
      data: {
        fullName: payload.fullName.trim(),
        phone: payload.phone.trim(),
        whatsapp: payload.whatsapp?.trim() || null,
        city: payload.city.trim(),
        workLocationText: normalized.workLocationText,
        languages: payload.languages,
        contactPhoneEnabled: normalized.contactPhoneEnabled,
        contactWhatsappEnabled: normalized.contactWhatsappEnabled,
        seats: payload.seats,
        details: payload.details?.trim(),
        carModel: payload.carModel.trim(),
        plate: payload.plate.trim(),
        vehicleType: payload.vehicleType,
        features: payload.features ?? existing.features,
        photos: normalized.photos,
        photoUrl: normalized.photoUrl,
        profilePhotoUrl: payload.profilePhotoUrl.trim(),
        ...(existing.status === TaxiDriverStatus.rejected ? { status: TaxiDriverStatus.pending } : {}),
      },
      select: taxiSelect,
    });
  }

  async setMineStatus(authUser: AuthenticatedUser, status: 'active' | 'inactive' | 'booked') {
    const user = await this.requireUser(authUser);
    const existing = await prisma.taxiDriver.findUnique({ where: { userId: user.id } });
    if (!existing) throw new NotFoundException('Taxi profile not found.');
    if (!canDriverControlTaxiStatus(existing.status)) {
      throw new BadRequestException(
        existing.status === TaxiDriverStatus.rejected
          ? 'Your taxi profile was not approved. Update it to send it back for review.'
          : 'Your taxi profile is waiting for admin approval.',
      );
    }
    return prisma.taxiDriver.update({
      where: { id: existing.id },
      data: { status: status as TaxiDriverStatus },
      select: taxiSelect,
    });
  }

  async list(city?: string) {
    return prisma.taxiDriver.findMany({
      where: {
        status: { in: PUBLIC_TAXI_STATUSES },
        ...(city?.trim() ? { city: { contains: city.trim(), mode: 'insensitive' as const } } : {}),
      },
      orderBy: { createdAt: 'asc' },
      select: taxiSelect,
    });
  }

  async getPublicById(id: string) {
    const taxi = await prisma.taxiDriver.findUnique({
      where: { id },
      select: taxiSelect,
    });
    if (!taxi || !isPublicTaxiStatus(taxi.status)) {
      throw new NotFoundException('Taxi driver not found.');
    }

    return taxi;
  }

  private async requireUser(authUser: AuthenticatedUser) {
    const user = await prisma.user.findUnique({
      where: { clerkId: authUser.clerkUserId },
      select: { id: true },
    });
    if (!user) throw new UnauthorizedException('User not found. Sync your account first.');
    return user;
  }
}
