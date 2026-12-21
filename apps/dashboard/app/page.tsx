'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { getStoredUser, getToken, restoreSession } from '@/lib/api';
import type { SessionUser } from '@/lib/types';

const ROLE_HOME: Record<string, string> = {
  ADMIN: '/dashboard',
  MANAGER: '/dashboard',
  OPERATOR: '/washing',
  DELIVERY: '/deliveries',
};

function homeForRole(role?: string) {
  if (!role) return '/dashboard';
  return ROLE_HOME[role] ?? '/dashboard';
}

export default function HomePage() {
  const router = useRouter();

  useEffect(() => {
    const token = getToken();
    if (!token) {
      router.replace('/login');
      return;
    }
    const stored = getStoredUser<SessionUser>();
    if (stored?.role && ROLE_HOME[stored.role]) {
      router.replace(homeForRole(stored.role));
      return;
    }
    void restoreSession().then(() => {
      const user = getStoredUser<SessionUser>();
      router.replace(getToken() && user?.role && ROLE_HOME[user.role] ? homeForRole(user.role) : '/login');
    });
  }, [router]);

  return <div className="loader" />;
}
