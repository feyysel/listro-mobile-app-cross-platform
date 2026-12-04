import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module.js';
import { SettingsController } from './settings.controller.js';
import { SupportSettingsService } from './support-settings.service.js';

@Module({
  imports: [AuditModule],
  controllers: [SettingsController],
  providers: [SupportSettingsService],
  exports: [SupportSettingsService],
})
export class SettingsModule {}
