import { describe, expect, it, vi } from 'vitest';
import {
  SUPPORT_SETTING_KEYS,
  SupportSettingsService,
} from './support-settings.service.js';

function serviceWithMocks() {
  const prisma = {
    systemSetting: {
      findMany: vi.fn().mockResolvedValue([]),
      upsert: vi.fn().mockResolvedValue({}),
    },
    $transaction: vi.fn().mockResolvedValue([]),
  };
  const configService = {
    get: vi.fn((key: string) =>
      ({
        SUPPORT_CONTACT_EMAIL: 'env@listro.com',
        SUPPORT_CONTACT_PHONE: '+251911111111',
        SUPPORT_VERIFICATION_NOTE: 'Env verification note.',
      })[key],
    ),
  };
  const auditService = { record: vi.fn().mockResolvedValue({}) };
  const service = new SupportSettingsService(
    prisma as never,
    configService as never,
    auditService as never,
  );
  return { service, prisma, configService, auditService };
}

describe('SupportSettingsService', () => {
  it('uses environment defaults when nothing has been saved', async () => {
    const { service } = serviceWithMocks();

    await expect(service.getContact()).resolves.toEqual({
      email: 'env@listro.com',
      phone: '+251911111111',
      verificationNote: 'Env verification note.',
    });
  });

  it('prefers admin-managed settings over environment defaults', async () => {
    const { service, prisma } = serviceWithMocks();
    prisma.systemSetting.findMany.mockResolvedValue([
      { key: SUPPORT_SETTING_KEYS.email, value: 'help@listro.com' },
      { key: SUPPORT_SETTING_KEYS.phone, value: '+251922222222' },
      {
        key: SUPPORT_SETTING_KEYS.verificationNote,
        value: 'We reply within one business day.',
      },
    ]);

    await expect(service.getContact()).resolves.toEqual({
      email: 'help@listro.com',
      phone: '+251922222222',
      verificationNote: 'We reply within one business day.',
    });
  });

  it('saves all support settings and records an audit entry', async () => {
    const { service, prisma, auditService } = serviceWithMocks();
    prisma.systemSetting.findMany.mockResolvedValue([
      { key: SUPPORT_SETTING_KEYS.email, value: 'help@listro.com' },
      { key: SUPPORT_SETTING_KEYS.phone, value: '+251922222222' },
      {
        key: SUPPORT_SETTING_KEYS.verificationNote,
        value: 'We reply within one business day.',
      },
    ]);

    await service.updateContact(
      {
        email: 'help@listro.com',
        phone: '+251922222222',
        verificationNote: 'We reply within one business day.',
      },
      'admin-user',
    );

    expect(prisma.systemSetting.upsert).toHaveBeenCalledTimes(3);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(auditService.record).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: 'admin-user',
        action: 'SUPPORT_CONTACT_UPDATE',
      }),
    );
  });
});
