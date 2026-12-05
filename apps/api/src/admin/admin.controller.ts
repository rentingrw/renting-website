import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { memoryStorage } from 'multer';

import { AdminJwtGuard } from '../auth/guards/admin-jwt.guard';
import { ComplaintsService } from '../complaints/complaints.service';
import { ListSiteComplaintsQueryDto } from '../complaints/dto/list-site-complaints.query.dto';
import { UpdateSiteComplaintNotesDto } from '../complaints/dto/update-site-complaint.dto';
import { DismissDisputeDto } from '../disputes/dto/dismiss-dispute.dto';
import { ResolveDisputeDto } from '../disputes/dto/resolve-dispute.dto';
import { CarsService } from '../cars/cars.service';
import { UsersService } from '../users/users.service';
import { ImageUploadService } from '../uploads/image-upload.service';
import { AdminService } from './admin.service';
import { AdjustTrustScoreDto } from './dto/adjust-trust-score.dto';
import { AdminNoteDto } from './dto/admin-note.dto';
import { CancelBookingAdminDto } from './dto/cancel-booking-admin.dto';
import { TryNextBookingDto } from './dto/try-next-booking.dto';
import { ListBookingsQueryDto } from './dto/list-bookings.query.dto';
import { ListDisputesQueryDto } from './dto/list-disputes.query.dto';
import { ListSubscriptionsQueryDto } from './dto/list-subscriptions.query.dto';
import { ListUsersQueryDto } from './dto/list-users.query.dto';
import { ListListingsQueryDto } from './dto/list-listings.query.dto';
import { RejectListingDto } from './dto/reject-listing.dto';
import { AdminSetListingStatusDto } from './dto/admin-set-listing-status.dto';
import { ListDriversQueryDto } from './dto/list-drivers.query.dto';
import { AdminCreateCarDto } from './dto/admin-create-car.dto';
import { AdminCreateDriverDto } from './dto/admin-create-driver.dto';
import { AdminSetTaxiStatusDto } from './dto/admin-set-taxi-status.dto';
import { CreatePromoCodeDto, UpdatePromoCodeDto } from './dto/promo-code.dto';
import { ListJobApplicationsQueryDto } from './dto/list-job-applications.query.dto';
import { CreateJobOpeningDto, UpdateJobOpeningDto } from './dto/job-opening.dto';
import { ListCompanyPartnersQueryDto } from './dto/list-company-partners.query.dto';
import { CompanyPartnersService } from '../company-partners/company-partners.service';

@ApiTags('Admin')
@ApiBearerAuth()
@Controller('admin')
@UseGuards(AdminJwtGuard)
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly complaintsService: ComplaintsService,
    private readonly usersService: UsersService,
    private readonly carsService: CarsService,
    private readonly imageUploadService: ImageUploadService,
    private readonly companyPartnersService: CompanyPartnersService,
  ) {}

  @Get('overview')
  @ApiOperation({ summary: 'Get a high-level platform overview for the admin dashboard' })
  getOverview() {
    return this.adminService.getOverview();
  }

  @Get('analytics')
  @ApiOperation({ summary: 'Get detailed platform analytics and metrics' })
  getAnalytics() {
    return this.adminService.getAnalytics();
  }

  @Get('upload-url')
  @ApiOperation({ summary: 'Get a Cloudinary signed upload URL for admin image uploads' })
  getUploadUrl(@Query('folder') folder?: string) {
    return this.imageUploadService.getUploadConfig(folder ?? 'rentingi/admin', { admin: true });
  }

  @Post('uploads/direct')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiOperation({ summary: 'Local dev image upload when Cloudinary is not configured' })
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  directUpload(@UploadedFile() file: Express.Multer.File) {
    return this.imageUploadService.saveLocalDevFile(file);
  }

  @Get('users')
  @ApiOperation({ summary: 'List all users with optional filters and pagination' })
  listUsers(@Query() query: ListUsersQueryDto) {
    return this.adminService.listUsers(query);
  }

  @Get('users/:id')
  @ApiOperation({ summary: 'Get a user by ID with full detail' })
  getUserById(@Param('id') userId: string) {
    return this.adminService.getUserById(userId);
  }

  @Post('users/:id/trust-score-adjustments')
  @ApiOperation({ summary: 'Manually adjust the trust score for a user' })
  adjustTrustScore(@Param('id') userId: string, @Body() payload: AdjustTrustScoreDto) {
    return this.adminService.adjustUserTrustScore(userId, payload);
  }

  @Patch('users/:id/suspend')
  @ApiOperation({ summary: 'Suspend a user account' })
  suspendUser(@Param('id') userId: string, @Body() payload: AdminNoteDto) {
    return this.adminService.suspendUser(userId, payload);
  }

  @Patch('users/:id/reinstate')
  @ApiOperation({ summary: 'Reinstate a previously suspended user account' })
  reinstateUser(@Param('id') userId: string, @Body() payload: AdminNoteDto) {
    return this.adminService.reinstateUser(userId, payload);
  }

  @Patch('users/:id/verify-phone')
  @ApiOperation({ summary: 'Mark a user\'s phone number as verified' })
  verifyPhone(@Param('id') userId: string) {
    return this.adminService.verifyUserPhone(userId);
  }

  @Post('users/:id/verify-kyc')
  @ApiOperation({ summary: 'Approve KYC submission and mark user as verified' })
  verifyKyc(@Param('id') userId: string) {
    return this.usersService.adminVerifyUser(userId);
  }

  @Post('users/:id/grant-admin')
  @ApiOperation({ summary: 'Grant admin role to a user via Clerk publicMetadata' })
  grantAdminRole(@Param('id') userId: string) {
    return this.adminService.grantAdminRole(userId);
  }

  @Delete('users/:id/grant-admin')
  @ApiOperation({ summary: 'Revoke admin role from a user' })
  revokeAdminRole(@Param('id') userId: string) {
    return this.adminService.revokeAdminRole(userId);
  }

  @Get('listings')
  @ApiOperation({ summary: 'List car listings (omit status for all non-deleted)' })
  listListings(@Query() query: ListListingsQueryDto) {
    return this.adminService.listListings(query);
  }

  @Get('listings/:id')
  @ApiOperation({ summary: 'Car listing detail for admin review' })
  getListingDetail(@Param('id') listingId: string) {
    return this.adminService.getListingDetail(listingId);
  }

  @Get('listings/:listingId/photos/:photoIndex/download')
  @ApiOperation({ summary: 'Download one listing photo (admin)' })
  async downloadListingPhoto(
    @Param('listingId') listingId: string,
    @Param('photoIndex', ParseIntPipe) photoIndex: number,
  ): Promise<StreamableFile> {
    const file = await this.adminService.downloadListingPhoto(listingId, photoIndex);
    return new StreamableFile(file.buffer, {
      type: file.contentType,
      disposition: `attachment; filename="${file.filename}"`,
    });
  }

  @Patch('listings/:id/approve')
  @ApiOperation({ summary: 'Approve a pending car listing and make it active' })
  approveListing(@Param('id') listingId: string) {
    return this.adminService.approveListing(listingId);
  }

  @Patch('listings/:id/status')
  @ApiOperation({ summary: 'Set listing visibility: active, inactive, or booked' })
  setListingStatus(@Param('id') listingId: string, @Body() payload: AdminSetListingStatusDto) {
    return this.adminService.setListingMarketplaceStatus(listingId, payload.status);
  }

  @Post('listings/:id/reject')
  @ApiOperation({ summary: 'Reject a pending car listing with a reason' })
  rejectListing(@Param('id') listingId: string, @Body() payload: RejectListingDto) {
    return this.adminService.rejectListing(listingId, payload);
  }

  @Delete('listings/:id')
  @ApiOperation({ summary: 'Permanently delete a car listing' })
  deleteListing(@Param('id') listingId: string) {
    return this.adminService.deleteListing(listingId);
  }

  @Post('cars')
  @ApiOperation({ summary: 'Create a car listing on behalf of a user' })
  adminCreateCar(@Body() payload: AdminCreateCarDto) {
    return this.adminService.adminCreateCar(payload);
  }

  @Get('drivers')
  @ApiOperation({ summary: 'List driver profiles (filter by approval status)' })
  listDrivers(@Query() query: ListDriversQueryDto) {
    return this.adminService.listDrivers(query);
  }

  @Get('drivers/overview')
  @ApiOperation({ summary: 'List all users with driver role, with profile and subscription status' })
  listDriverOverview(
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
    @Query('search') search?: string,
  ) {
    return this.adminService.listDriverOverview(Number(page ?? 1), Number(pageSize ?? 30), search);
  }

  @Get('drivers/:id')
  @ApiOperation({ summary: 'Get full driver application details for review' })
  getDriverDetail(@Param('id') driverProfileId: string) {
    return this.adminService.getDriverDetail(driverProfileId);
  }

  @Post('drivers/:id/approve')
  @ApiOperation({ summary: 'Approve a pending driver application' })
  approveDriver(@Param('id') driverProfileId: string) {
    return this.adminService.approveDriver(driverProfileId);
  }

  @Post('drivers/:id/verify')
  @ApiOperation({ summary: 'Award the platform verified badge to an approved driver' })
  verifyDriver(@Param('id') driverProfileId: string) {
    return this.adminService.setDriverAdminVerified(driverProfileId, true);
  }

  @Post('drivers/:id/unverify')
  @ApiOperation({ summary: 'Remove the platform verified badge from a driver' })
  unverifyDriver(@Param('id') driverProfileId: string) {
    return this.adminService.setDriverAdminVerified(driverProfileId, false);
  }

  @Patch('drivers/:id/marketplace-status')
  @ApiOperation({ summary: 'Set driver visibility in search: active, inactive, or booked' })
  setDriverMarketplaceStatus(
    @Param('id') driverProfileId: string,
    @Body() payload: AdminSetListingStatusDto,
  ) {
    return this.adminService.setDriverMarketplaceVisibility(driverProfileId, payload.status);
  }

  @Post('drivers/:id/reject')
  @ApiOperation({ summary: 'Reject a pending driver application' })
  rejectDriver(@Param('id') driverProfileId: string, @Body() payload: RejectListingDto) {
    return this.adminService.rejectDriver(driverProfileId, payload);
  }

  @Post('drivers/:userId/activate-subscription')
  @ApiOperation({ summary: 'Manually activate a 30-day driver subscription (no payment required)' })
  activateDriverSubscription(@Param('userId') userId: string) {
    return this.adminService.activateDriverSubscription(userId);
  }

  @Delete('drivers/:id')
  @ApiOperation({ summary: 'Delete a driver profile' })
  deleteDriver(@Param('id') driverProfileId: string) {
    return this.adminService.deleteDriver(driverProfileId);
  }

  @Post('driver-profiles')
  @ApiOperation({ summary: 'Create a driver profile on behalf of a user' })
  adminCreateDriver(@Body() payload: AdminCreateDriverDto) {
    return this.adminService.adminCreateDriver(payload);
  }

  @Get('company-partners')
  @ApiOperation({ summary: 'List company partner applications' })
  listCompanyPartners(@Query() query: ListCompanyPartnersQueryDto) {
    return this.companyPartnersService.listApplications({
      status: query.status,
      search: query.search,
      page: Number(query.page ?? 1),
      pageSize: Number(query.pageSize ?? 20),
    });
  }

  @Get('company-partners/:id')
  @ApiOperation({ summary: 'Get a company partner application for review' })
  getCompanyPartner(@Param('id') applicationId: string) {
    return this.companyPartnersService.getApplicationDetail(applicationId);
  }

  @Post('company-partners/:id/approve')
  @ApiOperation({ summary: 'Approve a pending company partner request' })
  approveCompanyPartner(@Param('id') applicationId: string) {
    return this.companyPartnersService.approveApplication(applicationId);
  }

  @Post('company-partners/:id/reject')
  @ApiOperation({ summary: 'Reject a pending company partner request' })
  rejectCompanyPartner(@Param('id') applicationId: string, @Body() payload: RejectListingDto) {
    return this.companyPartnersService.rejectApplication(applicationId, payload.reason);
  }

  @Get('taxis')
  @ApiOperation({ summary: 'List taxi drivers' })
  listTaxis(
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('page') page?: number,
    @Query('pageSize') pageSize?: number,
  ) {
    return this.adminService.listTaxis({ search, status, page, pageSize });
  }

  @Post('taxis/:id/approve')
  @ApiOperation({ summary: 'Approve a taxi driver so they appear in search' })
  approveTaxi(@Param('id') taxiId: string) {
    return this.adminService.approveTaxi(taxiId);
  }

  @Delete('taxis/:id')
  @ApiOperation({ summary: 'Delete a taxi driver profile' })
  deleteTaxi(@Param('id') taxiId: string) {
    return this.adminService.deleteTaxi(taxiId);
  }

  @Patch('taxis/:id/status')
  @ApiOperation({ summary: 'Set taxi driver marketplace status' })
  setTaxiStatus(@Param('id') taxiId: string, @Body() payload: AdminSetTaxiStatusDto) {
    return this.adminService.setTaxiMarketplaceStatus(taxiId, payload.status as import('@prisma/client').TaxiDriverStatus);
  }

  @Get('subscriptions')
  @ApiOperation({ summary: 'List all subscriptions with optional filters and pagination' })
  listSubscriptions(@Query() query: ListSubscriptionsQueryDto) {
    return this.adminService.listSubscriptions(query);
  }

  @Get('subscriptions/users/:userId/payments')
  @ApiOperation({ summary: 'Get subscription payment history for a specific owner' })
  paymentHistory(@Param('userId') userId: string) {
    return this.adminService.getSubscriptionPaymentHistoryForOwner(userId);
  }

  @Patch('subscriptions/:id/activate')
  @ApiOperation({ summary: 'Activate a subscription manually' })
  activateSubscription(@Param('id') subscriptionId: string, @Body() payload: AdminNoteDto) {
    return this.adminService.activateSubscription(subscriptionId, payload);
  }

  @Patch('subscriptions/:id/deactivate')
  @ApiOperation({ summary: 'Deactivate a subscription manually' })
  deactivateSubscription(@Param('id') subscriptionId: string, @Body() payload: AdminNoteDto) {
    return this.adminService.deactivateSubscription(subscriptionId, payload);
  }

  @Get('promo-codes')
  @ApiOperation({ summary: 'List promo codes' })
  listPromoCodes() {
    return this.adminService.listPromoCodes();
  }

  @Post('promo-codes')
  @ApiOperation({ summary: 'Create a promo code' })
  createPromoCode(@Body() payload: CreatePromoCodeDto) {
    return this.adminService.createPromoCode(payload);
  }

  @Patch('promo-codes/:id')
  @ApiOperation({ summary: 'Update a promo code' })
  updatePromoCode(@Param('id') id: string, @Body() payload: UpdatePromoCodeDto) {
    return this.adminService.updatePromoCode(id, payload);
  }

  @Delete('promo-codes/:id')
  @ApiOperation({ summary: 'Delete a promo code' })
  deletePromoCode(@Param('id') id: string) {
    return this.adminService.deletePromoCode(id);
  }

  @Get('complaints/site')
  @ApiOperation({ summary: 'List public website complaints' })
  listSiteComplaints(@Query() query: ListSiteComplaintsQueryDto) {
    return this.complaintsService.listForAdmin(query);
  }

  @Post('complaints/site/:id/resolve')
  @ApiOperation({ summary: 'Mark a site complaint as resolved' })
  resolveSiteComplaint(@Param('id') id: string, @Body() body: UpdateSiteComplaintNotesDto) {
    return this.complaintsService.resolve(id, body.adminNotes);
  }

  @Post('complaints/site/:id/dismiss')
  @ApiOperation({ summary: 'Dismiss a site complaint' })
  dismissSiteComplaint(@Param('id') id: string, @Body() body: UpdateSiteComplaintNotesDto) {
    return this.complaintsService.dismiss(id, body.adminNotes);
  }

  @Get('disputes')
  @ApiOperation({ summary: 'List all booking disputes with optional filters and pagination' })
  listDisputes(@Query() query: ListDisputesQueryDto) {
    return this.adminService.listDisputes(query);
  }

  @Get('disputes/:id')
  @ApiOperation({ summary: 'Get a dispute by ID with full detail' })
  getDisputeById(@Param('id') disputeId: string) {
    return this.adminService.getDisputeById(disputeId);
  }

  @Post('disputes/:id/resolve')
  @ApiOperation({ summary: 'Resolve an open dispute' })
  resolveDispute(
    @Param('id') disputeId: string,
    @Body() payload: ResolveDisputeDto,
  ) {
    return this.adminService.resolveDispute(disputeId, payload);
  }

  @Post('disputes/:id/dismiss')
  @ApiOperation({ summary: 'Dismiss an open dispute without resolution' })
  dismissDispute(
    @Param('id') disputeId: string,
    @Body() payload: DismissDisputeDto,
  ) {
    return this.adminService.dismissDispute(disputeId, payload);
  }

  @Get('bookings')
  @ApiOperation({ summary: 'List all bookings (car and driver) with optional filters' })
  listBookings(@Query() query: ListBookingsQueryDto) {
    return this.adminService.listBookings(query);
  }

  @Get('bookings/:type/:id')
  @ApiOperation({ summary: 'Get detailed information for a specific booking' })
  getBookingDetail(@Param('type') type: 'car' | 'driver', @Param('id') bookingId: string) {
    return this.adminService.getBookingDetail(type, bookingId);
  }

  @Post('bookings/:type/:id/cancel')
  @ApiOperation({ summary: 'Cancel a booking as an admin' })
  cancelBooking(
    @Param('type') type: 'car' | 'driver',
    @Param('id') bookingId: string,
    @Body() payload: CancelBookingAdminDto,
  ) {
    return this.adminService.cancelBooking(type, bookingId, payload);
  }

  @Post('bookings/:type/:id/confirm')
  @ApiOperation({ summary: 'Confirm a Standard booking after calling the provider' })
  confirmDeskBooking(@Param('type') type: 'car' | 'driver', @Param('id') bookingId: string) {
    return this.adminService.confirmDeskBooking(type, bookingId);
  }

  @Post('bookings/:type/:id/reject')
  @ApiOperation({ summary: 'Reject a Standard booking request' })
  rejectDeskBooking(@Param('type') type: 'car' | 'driver', @Param('id') bookingId: string) {
    return this.adminService.rejectDeskBooking(type, bookingId);
  }

  @Post('bookings/:type/:id/unavailable')
  @ApiOperation({ summary: 'Mark a pending request unavailable without rejecting the customer' })
  markDeskBookingUnavailable(@Param('type') type: 'car' | 'driver', @Param('id') bookingId: string) {
    return this.adminService.markDeskBookingUnavailable(type, bookingId);
  }

  @Get('bookings/:type/:id/alternatives')
  @ApiOperation({ summary: 'List alternative listings or drivers for Try next' })
  listDeskAlternatives(@Param('type') type: 'car' | 'driver', @Param('id') bookingId: string) {
    return this.adminService.listDeskAlternatives(type, bookingId);
  }

  @Post('bookings/:type/:id/try-next')
  @ApiOperation({ summary: 'Decline the current provider and open the same request on another' })
  tryNextDeskBooking(
    @Param('type') type: 'car' | 'driver',
    @Param('id') bookingId: string,
    @Body() payload: TryNextBookingDto,
  ) {
    return this.adminService.tryNextDeskBooking(type, bookingId, payload);
  }

  // ── Site Banners ────────────────────────────────────────────────────────────

  @Get('banners')
  @ApiOperation({ summary: 'List all site banners' })
  listBanners() {
    return this.adminService.listBanners();
  }

  @Post('banners')
  @ApiOperation({ summary: 'Create a new site banner' })
  createBanner(@Body() body: { message: string; ctaText?: string; ctaUrl?: string; isActive?: boolean }) {
    return this.adminService.createBanner(body);
  }

  @Patch('banners/:id')
  @ApiOperation({ summary: 'Update a site banner' })
  updateBanner(
    @Param('id') id: string,
    @Body() body: { message?: string; ctaText?: string | null; ctaUrl?: string | null; isActive?: boolean },
  ) {
    return this.adminService.updateBanner(id, body);
  }

  @Delete('banners/:id')
  @ApiOperation({ summary: 'Delete a site banner' })
  deleteBanner(@Param('id') id: string) {
    return this.adminService.deleteBanner(id);
  }

  @Get('jobs')
  @ApiOperation({ summary: 'List job openings' })
  listJobOpenings() {
    return this.adminService.listJobOpenings();
  }

  @Get('job-applications')
  @ApiOperation({ summary: 'List careers applications submitted from the website' })
  listJobApplications(@Query() query: ListJobApplicationsQueryDto) {
    return this.adminService.listJobApplications(query);
  }

  @Post('jobs')
  @ApiOperation({ summary: 'Create a job opening' })
  createJobOpening(@Body() body: CreateJobOpeningDto) {
    return this.adminService.createJobOpening(body);
  }

  @Patch('jobs/:id')
  @ApiOperation({ summary: 'Update a job opening' })
  updateJobOpening(@Param('id') id: string, @Body() body: UpdateJobOpeningDto) {
    return this.adminService.updateJobOpening(id, body);
  }

  @Delete('jobs/:id')
  @ApiOperation({ summary: 'Delete a job opening' })
  deleteJobOpening(@Param('id') id: string) {
    return this.adminService.deleteJobOpening(id);
  }
}
