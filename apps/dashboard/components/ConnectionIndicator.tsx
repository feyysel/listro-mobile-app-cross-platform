'use client';

import { RefreshCw, Wifi, WifiLow, WifiOff } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  getConnectivity,
  runSyncFeedback,
  subscribeConnectivity,
  type ConnectionQuality,
  type ConnectionSnapshot,
} from '@/lib/connectivity';
import { useI18n } from '@/lib/i18n';

const meta: Record<
  ConnectionQuality,
  { label: string; icon: React.ComponentType<{ size?: number; className?: string }> }
> = {
  good: { label: 'Good connection', icon: Wifi },
  weak: { label: 'Weak connection', icon: WifiLow },
  offline: { label: 'No internet connection', icon: WifiOff },
};

export function ConnectionIndicator({ className = '' }: { className?: string }) {
  const { t } = useI18n();
  const [snapshot, setSnapshot] = useState<ConnectionSnapshot>(() => getConnectivity());
  const [syncing, setSyncing] = useState(false);

  useEffect(() => subscribeConnectivity(setSnapshot), []);

  const current = meta[snapshot.quality];
  const Icon = current.icon;
  const latency =
    snapshot.latencyMs === null ? '' : ` · ${snapshot.latencyMs} ms`;

  async function sync() {
    if (syncing) return;
    setSyncing(true);
    try {
      await runSyncFeedback(async () => {});
    } finally {
      setSyncing(false);
    }
  }

  return (
    <button
      type="button"
      className={`icon-button conn-indicator ${snapshot.quality} ${className}`.trim()}
      onClick={() => void sync()}
      title={`${t(current.label)}${latency} · ${t('Click to sync')}`}
      aria-label={`${t(current.label)}. ${t('Sync now.')}`}
      disabled={syncing}
    >
      {syncing ? <RefreshCw size={18} className="spin" /> : <Icon size={18} />}
    </button>
  );
}
