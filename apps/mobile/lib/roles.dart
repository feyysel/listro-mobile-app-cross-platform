import 'localization.dart';

class AppRole {
  static const customer = 'CUSTOMER';
  static const delivery = 'DELIVERY';
  static const operator = 'OPERATOR';
  static const manager = 'MANAGER';
  static const admin = 'ADMIN';

  static bool isManager(String role) => role == manager || role == admin;

  static bool canCancel(String role) => isManager(role) || role == customer;

  static bool canUseWeb(String role) => isManager(role) || role == operator;

  static List<String> liveStatuses(String role) {
    const active = [
      'PLACED',
      'CONFIRMED',
      'DELIVERY_ASSIGNED',
      'PICKUP_IN_PROGRESS',
      'RECEIVED_AT_CENTER',
      'WASHING_IN_PROGRESS',
      'WASHING_COMPLETED',
      'READY_FOR_DELIVERY',
      'OUT_FOR_DELIVERY',
    ];
    switch (role) {
      case operator:
        return const ['RECEIVED_AT_CENTER', 'WASHING_IN_PROGRESS', 'WASHING_COMPLETED'];
      case delivery:
        return const [
          'DELIVERY_ASSIGNED',
          'PICKUP_IN_PROGRESS',
          'READY_FOR_DELIVERY',
          'OUT_FOR_DELIVERY',
        ];
      default:
        return active;
    }
  }

  static String liveTitle(String role) {
    final s = AppStrings.current;
    switch (role) {
      case operator:
        return s.t('My active cleaning', 'የእኔ ንቁ ጽዳት');
      case delivery:
        return s.t('My active deliveries', 'የእኔ ንቁ ዴሊቨሪዎች');
      case manager:
      case admin:
        return s.t('Live branch orders', 'በቅርንጫፉ ያሉ ቀጥታ ትዕዛዞች');
      default:
        return s.t('Live order', 'ቀጥታ ትዕዛዝ');
    }
  }

  static String liveSubtitle(String role) {
    final s = AppStrings.current;
    switch (role) {
      case operator:
        return s.t(
          'Shoes assigned to you and in progress',
          'ለእርስዎ የተመደቡ እና በሂደት ላይ ያሉ ጫማዎች',
        );
      case delivery:
        return s.t(
          'Pickups and returns that need your action',
          'እርስዎ እርምጃ የሚጠይቁ መሰብሰብና መመለስ',
        );
      case manager:
      case admin:
        return s.t('Active work across the branch', 'በቅርንጫፉ ሁሉ ያሉ ንቁ ስራዎች');
      default:
        return s.t(
          'Your order status updates as it moves',
          'የትዕዛዝዎ ሁኔታ በሂደት ሲንቀሳቀስ ይዘምናል',
        );
    }
  }

  static String label(String role) {
    final s = AppStrings.current;
    switch (role) {
      case delivery:
        return s.t('Delivery partner', 'አስረካቢ');
      case operator:
        return s.t('Cleaning operator', 'የጽዳት ባለሙያ');
      case manager:
        return s.t('Branch manager', 'የቅርንጫፍ አስተዳዳሪ');
      case admin:
        return s.t('Administrator', 'ዋና አስተዳዳሪ');
      default:
        return s.t('Customer', 'ደንበኛ');
    }
  }
}

double workflowProgress(String status) {
  const steps = [
    'PLACED',
    'CONFIRMED',
    'DELIVERY_ASSIGNED',
    'PICKUP_IN_PROGRESS',
    'RECEIVED_AT_CENTER',
    'WASHING_IN_PROGRESS',
    'WASHING_COMPLETED',
    'READY_FOR_DELIVERY',
    'OUT_FOR_DELIVERY',
    'DELIVERED',
  ];
  if (status == 'CANCELLED' || status == 'REJECTED') return 0;
  final index = steps.indexOf(status);
  if (index < 0) return 0;
  return (index + 1) / steps.length;
}
