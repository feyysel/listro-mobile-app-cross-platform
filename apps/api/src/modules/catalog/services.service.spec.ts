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
      findMany: vi.fn().mockResolvedValue([service]),
      findUnique: vi.fn().mockResolvedValue(service),
      update: vi.fn().mockResolvedValue({ ...service, isActive: false }),
    },
    branch: {
      findUnique: vi.fn().mockResolvedValue({ id: 'branch-2' }),
      findFirst: vi.fn().mockResolvedValue({ id: 'branch-1' }),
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
  it('limits the customer catalog to services priced at the chosen branch', async () => {
    const { service, prisma } = serviceWithMocks();
    prisma.service.count = vi.fn().mockResolvedValue(1);
    prisma.$transaction = vi.fn(async (ops: any[]) => Promise.all(ops));

    const result = await service.findAll({ includeInactive: false, branchId: 'branch-2', page: 1, limit: 10 });

    expect(prisma.service.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          isActive: true,
          branchServices: { some: { branchId: 'branch-2', isActive: true } },
        }),
      }),
    );
    expect(result.meta.total).toBe(1);
  });

  it('does not restrict the catalog when no branch is selected', async () => {
    const { service, prisma } = serviceWithMocks();
    prisma.service.count = vi.fn().mockResolvedValue(1);
    prisma.$transaction = vi.fn(async (ops: any[]) => Promise.all(ops));

    await service.findAll({ includeInactive: false, page: 1, limit: 10 });

    expect(prisma.service.findMany.mock.calls[0][0].where).toMatchObject({
      isActive: true,
    });
  });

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
