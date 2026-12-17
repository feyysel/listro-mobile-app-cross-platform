import { commonTranslations } from './common';
import adminTranslations from './areas/admin';
import orderDrawerTranslations from './areas/order-drawer';
import ordersTranslations from './areas/orders';
import overviewTranslations from './areas/overview';
import paymentsTranslations from './areas/payments';
import settingsTranslations from './areas/settings';
import shellTranslations from './areas/shell';

// Area-specific dictionaries live in ./areas and are merged here.
export const translations: Record<string, string> = {
  ...commonTranslations,
  ...settingsTranslations,
  ...shellTranslations,
  ...overviewTranslations,
  ...ordersTranslations,
  ...orderDrawerTranslations,
  ...paymentsTranslations,
  ...adminTranslations,
};
