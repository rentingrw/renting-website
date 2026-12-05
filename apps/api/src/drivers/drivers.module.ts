import { Module } from '@nestjs/common';

import { NotificationsModule } from '../notifications/notifications.module';
import { DriversController } from './drivers.controller';
import { DriversService } from './drivers.service';

@Module({
  imports: [NotificationsModule],
  controllers: [DriversController],
  providers: [DriversService],
})
export class DriversModule {}
