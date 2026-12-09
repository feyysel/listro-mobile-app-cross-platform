import { describe, expect, it, vi } from 'vitest';
import { ServicesService } from './services.service.js';

const serviceId = 'service-1';

function serviceWithMocks() {
  const service = {
    id: serviceId,
    name: 'Deep Clean',
    description: 'Thorough cleaning',
    isActive: true,
    estimatedDurationMinutes: 45,
    branchServices: [],
  };
  const prisma = {
    service: {
      findUnique: vi.fn().mockResolvedValue(service),
      update: vi.fn().mockResolvedValue({ ...service, isActive: false }),
    },
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  return {
    service: new ServicesService(prisma as never, audit as never),
    prisma,
    audit,
    entity: service,
  };
}

describe('ServicesService catalog management', () => {
  it('removes a service from the customer catalog by deactivating it', async () => {
    const { service, prisma, audit } = serviceWithMocks();

    await expect(service.deactivate(serviceId, 'admin-1')).resolves.toEqual(
      expect.objectContaining({ id: serviceId, isActive: false }),
    );

    expect(prisma.service.update).toHaveBeenCalledWith({
      where: { id: serviceId },
      data: { isActive: false },
    });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'SERVICE_DEACTIVATE',
        entityId: serviceId,
      }),
    );
  });
});
