import { describe, expect, it, vi } from 'vitest';
import { UserRole } from '../../generated/prisma/client.js';
import { BranchesService } from './branches.service.js';

const customer = {
  id: 'user-1',
  role: UserRole.CUSTOMER,
  customerId: 'customer-1',
} as never;

const branch = (
  id: string,
  overrides: Partial<{
    name: string;
    city: string;
    subCity: string | null;
    latitude: number | null;
    longitude: number | null;
  }> = {},
) => ({
  id,
  name: overrides.name ?? id,
  code: id.toUpperCase(),
  phone: null,
  email: null,
  address: 'Main road',
  city: overrides.city ?? 'Dire Dawa',
  subCity: overrides.subCity ?? null,
  woreda: null,
  latitude: overrides.latitude ?? null,
  longitude: overrides.longitude ?? null,
});

function serviceWithMocks(branches = [branch('branch-1')]) {
  const prisma = {
    branch: { findMany: vi.fn().mockResolvedValue(branches) },
    address: { findFirst: vi.fn().mockResolvedValue(null) },
  };
  const audit = { record: vi.fn().mockResolvedValue(undefined) };
  return {
    service: new BranchesService(prisma as never, audit as never),
    prisma,
  };
}

describe('BranchesService.findAvailable', () => {
  it('lists only active branches and keeps distance empty for staff', async () => {
    const { service, prisma } = serviceWithMocks([branch('branch-1')]);

    const result = await service.findAvailable({
      ...customer,
      role: UserRole.MANAGER,
      customerId: null,
    } as never);

    expect(prisma.branch.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: 'ACTIVE' } }),
    );
    expect(result).toEqual([
      expect.objectContaining({ id: 'branch-1', distanceKm: null }),
    ]);
  });

  it('sorts branches by distance from the customer address', async () => {
    const { service, prisma } = serviceWithMocks([
      branch('far', { latitude: 9.13, longitude: 38.74 }),
      branch('near', { latitude: 9.03, longitude: 38.74 }),
    ]);
    prisma.address.findFirst.mockResolvedValue({
      city: 'Addis Ababa',
      subCity: null,
      latitude: 9.03,
      longitude: 38.74,
    });

    const result = await service.findAvailable(customer);

    expect(result.map((item) => item.id)).toEqual(['near', 'far']);
    expect(result[0].distanceKm).toBe(0);
    expect(result[1].distanceKm).toBeGreaterThan(10);
  });

  it('only reads the address owned by the customer', async () => {
    const { service, prisma } = serviceWithMocks();

    await service.findAvailable(customer, { addressId: 'address-2' });

    expect(prisma.address.findFirst).toHaveBeenCalledWith({
      where: { id: 'address-2', customerId: 'customer-1' },
    });
  });
});

describe('BranchesService.findPublic', () => {
  it('returns active branches for registration without looking up a customer address', async () => {
    const { service, prisma } = serviceWithMocks([branch('branch-1')]);

    await expect(service.findPublic()).resolves.toEqual([
      expect.objectContaining({ id: 'branch-1' }),
    ]);

    expect(prisma.branch.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: 'ACTIVE' } }),
    );
    expect(prisma.address.findFirst).not.toHaveBeenCalled();
  });
});
