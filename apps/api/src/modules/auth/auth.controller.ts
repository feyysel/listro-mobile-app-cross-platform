import { Body, Controller, Get, HttpCode, Patch, Post, Req } from '@nestjs/common';
import { Throttle } from '../../common/throttler/simple-throttler.guard.js';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Public } from '../../common/decorators.js';
import type { AuthenticatedUser } from '../../common/decorators.js';
import { AuthService, RequestContext } from './auth.service.js';
import {
  changePasswordSchema,
  deleteAccountSchema,
  emailSchema,
  loginSchema,
  preferredBranchSchema,
  refreshSchema,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema,
  type ChangePasswordDto,
  type DeleteAccountDto,
  type EmailDto,
  type LoginDto,
  type PreferredBranchDto,
  type RefreshDto,
  type RegisterDto,
  type ResetPasswordDto,
  type UpdateProfileDto,
} from './auth.schemas.js';

interface HttpRequest {
  ip?: string;
  headers: Record<string, string | string[] | undefined>;
}

const contextOf = (request: HttpRequest): RequestContext => ({
  ipAddress: request.ip ?? null,
  userAgent: Array.isArray(request.headers['user-agent'])
    ? request.headers['user-agent'][0]
    : (request.headers['user-agent'] ?? null),
});

@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Register a customer account and receive tokens' })
  register(
    @Body({ schema: registerSchema }) body: RegisterDto,
    @Req() request: HttpRequest,
  ) {
    return this.authService.register(body, contextOf(request));
  }

  @Post('login')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  @ApiOperation({ summary: 'Sign in and receive access and refresh tokens' })
  login(
    @Body({ schema: loginSchema }) body: LoginDto,
    @Req() request: HttpRequest,
  ) {
    return this.authService.login(body, contextOf(request));
  }

  @Post('refresh')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: 'Rotate a refresh token' })
  refresh(@Body({ schema: refreshSchema }) body: RefreshDto) {
    return this.authService.refresh(body);
  }

  @Post('logout')
  @HttpCode(200)
  @ApiOperation({ summary: 'Revoke the current refresh-token family' })
  logout(
    @Body({ schema: refreshSchema }) body: RefreshDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.authService.logout(body.refreshToken, user.id);
  }

  @Post('change-password')
  @HttpCode(200)
  @Throttle({ default: { limit: 6, ttl: 60_000 } })
  @ApiOperation({ summary: 'Change the signed-in account password' })
  changePassword(
    @Body({ schema: changePasswordSchema }) body: ChangePasswordDto,
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: HttpRequest,
  ) {
    return this.authService.changePassword(user.id, body, contextOf(request));
  }

  @Post('forgot-password')
  @Public()
  @HttpCode(202)
  @Throttle({ default: { limit: 4, ttl: 60_000 } })
  @ApiOperation({ summary: 'Request a single-use password reset token' })
  forgotPassword(@Body({ schema: emailSchema }) body: EmailDto) {
    return this.authService.forgotPassword(body);
  }

  @Post('reset-password')
  @Public()
  @HttpCode(200)
  @Throttle({ default: { limit: 4, ttl: 60_000 } })
  @ApiOperation({ summary: 'Reset a password with a single-use token' })
  resetPassword(
    @Body({ schema: resetPasswordSchema }) body: ResetPasswordDto,
    @Req() request: HttpRequest,
  ) {
    return this.authService.resetPassword(body, contextOf(request));
  }
}

@ApiTags('Current user')
@Controller('me')
export class MeController {
  constructor(private readonly authService: AuthService) {}

  @Get()
  @ApiOperation({ summary: 'Get the signed-in user profile and permissions' })
  me(@CurrentUser() user: AuthenticatedUser) {
    return this.authService.me(user.id);
  }

  @Patch()
  @ApiOperation({ summary: 'Update the signed-in account profile' })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: updateProfileSchema }) body: UpdateProfileDto,
    @Req() request: HttpRequest,
  ) {
    return this.authService.updateProfile(user.id, body, contextOf(request));
  }

  @Patch('branch')
  @ApiOperation({ summary: 'Change the signed-in customer preferred branch' })
  updateBranch(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: preferredBranchSchema }) body: PreferredBranchDto,
    @Req() request: HttpRequest,
  ) {
    return this.authService.updatePreferredBranch(
      user.id,
      body,
      contextOf(request),
    );
  }

  @Post('delete-account')
  @HttpCode(200)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @ApiOperation({ summary: 'Delete or anonymize the signed-in account' })
  deleteAccount(
    @CurrentUser() user: AuthenticatedUser,
    @Body({ schema: deleteAccountSchema }) body: DeleteAccountDto,
    @Req() request: HttpRequest,
  ) {
    return this.authService.deleteOwnAccount(user.id, body.currentPassword, contextOf(request));
  }
}