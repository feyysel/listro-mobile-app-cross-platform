import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../../prisma/prisma.service.js';
import { UserRole } from '../../generated/prisma/client.js';
import { PUBLIC_KEY } from '../decorators.js';

export interface JwtPayload {
  sub: string;
  email: string;
  role: string;
  type: 'access';
}

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<{
      headers: Record<string, string | string[] | undefined>;
      user?: unknown;
    }>();
    const authorizationHeader = request.headers.authorization;
    const header = Array.isArray(authorizationHeader)
      ? authorizationHeader[0]
      : authorizationHeader;
    if (!header?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Authentication required');
    }

    const token = header.slice(7);
    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(token, {
        secret: this.configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired access token');
    }

    if (payload.type !== 'access' || !payload.sub) {
      throw new UnauthorizedException('Invalid access token');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: {
        customer: { select: { id: true } },
        employee: {
          select: {
            id: true,
            branchMemberships: { select: { branchId: true } },
          },
        },
      },
    });

    if (!user || user.status !== 'ACTIVE') {
      throw new UnauthorizedException('Account is not active');
    }

    const membershipIds =
      user.employee?.branchMemberships.map((b: { branchId: string }) => b.branchId) ?? [];
    const branchHeader = request.headers['x-branch-id'];
    const requestedBranchId =
      typeof branchHeader === 'string' && branchHeader.trim()
        ? branchHeader.trim()
        : null;

    let branchIds = membershipIds;
    let activeBranchId: string | null = null;
    let allBranches = user.role === UserRole.ADMIN;

    if (requestedBranchId) {
      if (user.role === UserRole.ADMIN) {
        const branch = await this.prisma.branch.findUnique({
          where: { id: requestedBranchId },
          select: { id: true },
        });
        if (!branch) throw new BadRequestException('Selected branch was not found');
        branchIds = [requestedBranchId];
        activeBranchId = requestedBranchId;
        allBranches = false;
      } else if (user.role === UserRole.MANAGER) {
        if (!membershipIds.includes(requestedBranchId)) {
          throw new ForbiddenException('Branch is outside your scope');
        }
        branchIds = [requestedBranchId];
        activeBranchId = requestedBranchId;
        allBranches = false;
      }
    } else if (user.role === UserRole.ADMIN) {
      branchIds = [];
    }

    request.user = {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      status: user.status,
      employeeId: user.employee?.id ?? null,
      customerId: user.customer?.id ?? null,
      branchIds,
      activeBranchId,
      allBranches,
    };

    return true;
  }
}
