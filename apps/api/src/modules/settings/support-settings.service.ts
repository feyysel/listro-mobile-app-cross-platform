import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';

export const SUPPORT_SETTING_KEYS = {
  email: 'support.contact.email',
  phone: 'support.contact.phone',
  verificationNote: 'support.verification.note',
} as const;

export interface SupportContact {
  email: string;
  phone: string;
  verificationNote: string;
}

export interface SupportContactInput {
  email: string;
  phone: string;
  verificationNote: string;
}

@Injectable()
export class SupportSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
  ) {}

  private fallback(): SupportContact {
    return {
      email:
        this.configService.get<string>('SUPPORT_CONTACT_EMAIL') ??
        'support@listro.com',
      phone:
        this.configService.get<string>('SUPPORT_CONTACT_PHONE') ??
        '+251900000000',
      verificationNote:
        this.configService.get<string>('SUPPORT_VERIFICATION_NOTE') ??
        'Verification usually takes 24-48 hours.',
    };
  }

  async getContact(): Promise<SupportContact> {
    const settings = await this.prisma.systemSetting.findMany({
      where: { key: { in: Object.values(SUPPORT_SETTING_KEYS) } },
    });
    const values = new Map(settings.map((setting) => [setting.key, setting.value]));
    const fallback = this.fallback();

    return {
      email: values.get(SUPPORT_SETTING_KEYS.email)?.trim() || fallback.email,
      phone: values.get(SUPPORT_SETTING_KEYS.phone)?.trim() || fallback.phone,
      verificationNote:
        values.get(SUPPORT_SETTING_KEYS.verificationNote)?.trim() ||
        fallback.verificationNote,
    };
  }

  async updateContact(
    input: SupportContactInput,
    actorUserId: string,
  ): Promise<SupportContact> {
    await this.prisma.$transaction([
      this.prisma.systemSetting.upsert({
        where: { key: SUPPORT_SETTING_KEYS.email },
        create: {
          key: SUPPORT_SETTING_KEYS.email,
          value: input.email,
          updatedBy: actorUserId,
        },
        update: { value: input.email, updatedBy: actorUserId },
      }),
      this.prisma.systemSetting.upsert({
        where: { key: SUPPORT_SETTING_KEYS.phone },
        create: {
          key: SUPPORT_SETTING_KEYS.phone,
          value: input.phone,
          updatedBy: actorUserId,
        },
        update: { value: input.phone, updatedBy: actorUserId },
      }),
      this.prisma.systemSetting.upsert({
        where: { key: SUPPORT_SETTING_KEYS.verificationNote },
        create: {
          key: SUPPORT_SETTING_KEYS.verificationNote,
          value: input.verificationNote,
          updatedBy: actorUserId,
        },
        update: { value: input.verificationNote, updatedBy: actorUserId },
      }),
    ]);

    await this.auditService.record({
      actorUserId,
      action: 'SUPPORT_CONTACT_UPDATE',
      entityType: 'SystemSetting',
      entityId: SUPPORT_SETTING_KEYS.email,
      description: 'Support contact details updated',
      metadata: {
        email: input.email,
        phone: input.phone,
        verificationNote: input.verificationNote,
      },
    });

    return this.getContact();
  }
}
