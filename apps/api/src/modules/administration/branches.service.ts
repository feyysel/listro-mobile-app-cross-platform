import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/decorators.js';
import { UserRole } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AuditService } from '../audit/audit.service.js';

const EARTH_RADIUS_KM = 6371;

const toRadians = (value: number) => (value * Math.PI) / 180;

function distanceInKm(
  origin: { latitude: number; longitude: number },
  branch: { latitude: number | null; longitude: number | null },
) {
  if (branch.latitude == null || branch.longitude == null) return null;
  const deltaLat = toRadians(branch.latitude - origin.latitude);
  const deltaLon = toRadians(branch.longitude - origin.longitude);
  const a =
    Math.sin(deltaLat / 2) ** 2 +
    Math.cos(toRadians(origin.latitude)) *
      Math.cos(toRadians(branch.latitude)) *
      Math.sin(deltaLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.sqrt(a));
}

export interface BranchInput {
  name: string;
  code: string;
  address: string;
  city: string;
  subCity?: string | null;
  woreda?: string | null;
  phone?: string | null;
  email?: string | null;
  status?: 'ACTIVE' | 'INACTIVE';
  latitude?: number | null;
  longitude?: number | null;
}

@Injectable()
export class BranchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  findPublic() {
    return this.prisma.branch.findMany({
      where: { status: 'ACTIVE' },
      select: {
        id: true,
        name: true,
        code: true,
        phone: true,
        email: true,
        address: true,
        city: true,
        subCity: true,
        woreda: true,
        latitude: true,
        longitude: true,
      },
      orderBy: { name: 'asc' },
    });
  }

  async findAvailable(
    user: AuthenticatedUser,
    options: { addressId?: string } = {},
  ) {
    const branches = await this.prisma.branch.findMany({
      where: { status: 'ACTIVE' },
      select: {
        id: true,
        name: true,
        code: true,
        phone: true,
        email: true,
        address: true,
        city: true,
        subCity: true,
        woreda: true,
        latitude: true,
        longitude: true,
      },
      orderBy: { name: 'asc' },
    });

    const origin = await this.originFor(user, options.addressId);
    if (!origin) {
      return branches.map((branch) => ({ ...branch, distanceKm: null }));
    }

    const originCity = origin.city.trim().toLowerCase();
    const originSubCity = origin.subCity?.trim().toLowerCase() ?? '';
    const hasCoordinates = origin.latitude != null && origin.longitude != null;

    return branches
      .map((branch) => ({
        ...branch,
        distanceKm:
          hasCoordinates && origin.latitude != null && origin.longitude != null
            ? distanceInKm(
                { latitude: origin.latitude, longitude: origin.longitude },
                branch,
              )
            : null,
        cityMatch: branch.city.trim().toLowerCase() === originCity,
        subCityMatch:
          originSubCity.length > 0 &&
          (branch.subCity?.trim().toLowerCase() ?? '') === originSubCity,
      }))
      .sort((a, b) => {
        if (a.distanceKm != null && b.distanceKm != null) {
          return a.distanceKm - b.distanceKm;
        }
        if (a.distanceKm != null) return -1;
        if (b.distanceKm != null) return 1;
        if (a.cityMatch !== b.cityMatch) return a.cityMatch ? -1 : 1;
        if (a.subCityMatch !== b.subCityMatch) return a.subCityMatch ? -1 : 1;
        return a.name.localeCompare(b.name);
      })
      .map((branch) => ({
        id: branch.id,
        name: branch.name,
        code: branch.code,
        phone: branch.phone,
        email: branch.email,
        address: branch.address,
        city: branch.city,
        subCity: branch.subCity,
        woreda: branch.woreda,
        latitude: branch.latitude,
        longitude: branch.longitude,
        distanceKm:
          branch.distanceKm == null ? null : Math.round(branch.distanceKm * 10) / 10,
      }));
  }

  private async originFor(user: AuthenticatedUser, addressId?: string) {
    if (user.role !== UserRole.CUSTOMER || !user.customerId) return null;

    const address = addressId
      ? await this.prisma.address.findFirst({
          where: { id: addressId, customerId: user.customerId },
        })
      : await this.prisma.address.findFirst({
          where: { customerId: user.customerId },
          orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }],
        });
    if (!address) return null;

    return {
      city: address.city,
      subCity: address.subCity,
      latitude: address.latitude,
      longitude: address.longitude,
    };
  }

  async findAll(options: { page?: number; limit?: number } = {}) {
    const page = options.page ?? 1;
    const limit = options.limit ?? 10;
    const [items, total] = await this.prisma.$transaction([
      this.prisma.branch.findMany({
        include: { _count: { select: { orders: true, employees: true } } },
        orderBy: { createdAt: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.branch.count(),
    ]);
    return { items, meta: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) } };
  }

  async findOne(id: string) {
    const branch = await this.prisma.branch.findUnique({
      where: { id },
      include: {
        branchServices: { include: { service: true } },
        employees: { include: { employee: { include: { user: { select: { id: true, firstName: true, lastName: true, email: true, role: true } } } } } },
      },
    });
    if (!branch) throw new NotFoundException('Branch not found');
    return branch;
  }

  async create(input: BranchInput, actorUserId: string) {
    const existing = await this.prisma.branch.findUnique({
      where: { code: input.code },
    });
    if (existing) throw new ConflictException('Branch code already exists');

    const branch = await this.prisma.branch.create({ data: { ...input } });
    await this.auditService.record({
      actorUserId,
      action: 'BRANCH_CREATE',
      entityType: 'Branch',
      entityId: branch.id,
      description: 'Branch created',
      metadata: { code: branch.code },
    });
    return branch;
  }

  async update(id: string, input: Partial<BranchInput>, actorUserId: string) {
    const existing = await this.prisma.branch.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Branch not found');
    if (input.code && input.code !== existing.code) {
      const conflict = await this.prisma.branch.findUnique({
        where: { code: input.code },
      });
      if (conflict) throw new ConflictException('Branch code already exists');
    }

    const branch = await this.prisma.branch.update({
      where: { id },
      data: input,
    });
    await this.auditService.record({
      actorUserId,
      action: 'BRANCH_UPDATE',
      entityType: 'Branch',
      entityId: id,
      description: 'Branch updated',
    });
    return branch;
  }
}

