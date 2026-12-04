import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { CurrentUser, Public, Roles } from '../../common/decorators.js';
import type { AuthenticatedUser } from '../../common/decorators.js';
import { UserRole } from '../../generated/prisma/client.js';
import { SupportSettingsService } from './support-settings.service.js';

const supportContactSchema = z.object({
  email: z.email().max(180),
  phone: z.string().trim().min(7).max(30),
  verificationNote: z.string().trim().min(1).max(240),
});

@ApiTags('Settings')
@Controller()
export class SettingsController {
  constructor(private readonly supportSettingsService: SupportSettingsService) {}

  @Get('support/contact')
  @Public()
  @ApiOperation({ summary: 'Get the support contact shown to customers' })
  getSupportContact() {
    return this.supportSettingsService.getContact();
  }

  @Get('settings/support-contact')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Get admin-managed support contact settings' })
  getAdminSupportContact() {
    return this.supportSettingsService.getContact();
  }

  @Patch('settings/support-contact')
  @Roles(UserRole.ADMIN)
  @ApiOperation({ summary: 'Update support contact details for customers' })
  updateSupportContact(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: supportContactSchema })
    body: z.infer<typeof supportContactSchema>,
  ) {
    return this.supportSettingsService.updateContact(body, user.id);
  }
}
