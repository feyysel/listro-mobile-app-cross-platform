import { z } from 'zod';

const strongPasswordSchema = z
  .string()
  .min(8)
  .max(128)
  .regex(/[a-z]/, 'Password must include a lowercase letter')
  .regex(/[A-Z]/, 'Password must include an uppercase letter')
  .regex(/[0-9]/, 'Password must include a number');

export const registerSchema = z.object({
  firstName: z.string().trim().min(2).max(80),
  lastName: z.string().trim().max(80).optional(),
  email: z.email().max(180),
  phone: z.string().trim().min(9).max(20).optional(),
  password: strongPasswordSchema,
  branchId: z.string().min(1),
  acceptedPolicies: z.literal(true),
});

export const loginSchema = z.object({
  email: z.email().max(180),
  password: z.string().min(1).max(128),
});

export const refreshSchema = z.object({
  refreshToken: z.string().min(20),
});

export const emailSchema = z.object({
  email: z.email().max(180),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(20),
  password: strongPasswordSchema,
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: strongPasswordSchema,
  })
  .refine((value) => value.currentPassword !== value.newPassword, {
    message: 'New password must be different from the current password',
    path: ['newPassword'],
  });

export const updateProfileSchema = z
  .object({
    firstName: z.string().trim().min(2).max(80).optional(),
    lastName: z.string().trim().max(80).nullish(),
    phone: z.string().trim().min(9).max(20).nullish(),
  })
  .refine(
    (value) =>
      value.firstName !== undefined ||
      value.lastName !== undefined ||
      value.phone !== undefined,
    { message: 'Provide at least one profile field to update' },
  );

export const preferredBranchSchema = z.object({
  branchId: z.string().min(1),
});

export const deleteAccountSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  confirmation: z.literal('DELETE'),
});

export type RegisterDto = z.infer<typeof registerSchema>;
export type LoginDto = z.infer<typeof loginSchema>;
export type RefreshDto = z.infer<typeof refreshSchema>;
export type EmailDto = z.infer<typeof emailSchema>;
export type ResetPasswordDto = z.infer<typeof resetPasswordSchema>;
export type ChangePasswordDto = z.infer<typeof changePasswordSchema>;
export type UpdateProfileDto = z.infer<typeof updateProfileSchema>;
export type PreferredBranchDto = z.infer<typeof preferredBranchSchema>;
export type DeleteAccountDto = z.infer<typeof deleteAccountSchema>;
