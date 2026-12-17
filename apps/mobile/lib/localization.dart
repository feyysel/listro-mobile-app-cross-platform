import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:shared_preferences/shared_preferences.dart';

const String _languageKey = 'listro_language_code';

class AppLanguage {
  final String code;
  final String englishName;
  final String nativeName;

  const AppLanguage(this.code, this.englishName, this.nativeName);
}

const List<AppLanguage> appLanguages = [
  AppLanguage('en', 'English', 'English'),
  AppLanguage('am', 'Amharic', 'አማርኛ'),
];

class AppLanguageController {
  static final ValueNotifier<String> code = ValueNotifier('en');

  static Future<void> init() async {
    final prefs = await SharedPreferences.getInstance();
    final stored = prefs.getString(_languageKey);
    if (stored != null && appLanguages.any((language) => language.code == stored)) {
      code.value = stored;
    }
    code.addListener(() {
      prefs.setString(_languageKey, code.value);
    });
  }

  static Future<void> setLanguage(String value) async {
    if (!appLanguages.any((language) => language.code == value)) return;
    code.value = value;
  }

  static String labelFor(String value) {
    return appLanguages
        .firstWhere(
          (language) => language.code == value,
          orElse: () => appLanguages.first,
        )
        .nativeName;
  }
}

/// Translate inline strings from non-widget code (models, errors, services).
String appText(String english, String amharic) {
  return AppLanguageController.code.value == 'am' ? amharic : english;
}

class AppStrings {
  final String code;

  const AppStrings(this.code);

  static AppStrings of(BuildContext context) {
    return AppStrings(Localizations.localeOf(context).languageCode);
  }

  /// Current strings without a [BuildContext]. Widgets rebuild when the
  /// app's locale changes, so this is safe for model and helper labels.
  static AppStrings get current => AppStrings(AppLanguageController.code.value);

  bool get isAmharic => code == 'am';

  String t(String english, String amharic) => isAmharic ? amharic : english;

  String statusLabel(String value) {
    switch (value.toUpperCase()) {
      case 'PLACED':
        return t('Order placed', 'ትዕዛዝ ተመዝግቧል');
      case 'CONFIRMED':
        return t('Confirmed', 'ተረጋግጧል');
      case 'DELIVERY_ASSIGNED':
        return t('Delivery assigned', 'አስረካቢ ተመድቧል');
      case 'PICKUP_IN_PROGRESS':
        return t('Pickup in progress', 'መሰብሰብ በሂደት ላይ');
      case 'RECEIVED_AT_CENTER':
        return t('Received at center', 'በማዕከሉ ተቀብሏል');
      case 'WASHING_IN_PROGRESS':
        return t('Washing in progress', 'ጽዳት በሂደት ላይ');
      case 'WASHING_COMPLETED':
        return t('Washing completed', 'ጽዳት ተጠናቋል');
      case 'READY_FOR_DELIVERY':
        return t('Ready for delivery', 'ለዴሊቨሪ ዝግጁ');
      case 'OUT_FOR_DELIVERY':
        return t('Out for delivery', 'በዴሊቨሪ መንገድ ላይ');
      case 'DELIVERED':
        return t('Delivered', 'ደርሷል');
      case 'CANCELLED':
        return t('Cancelled', 'ተሰርዟል');
      case 'REJECTED':
        return t('Rejected', 'ውድቅ ተደርጓል');
      case 'PENDING':
        return t('Pending', 'በመጠባበቅ ላይ');
      case 'ASSIGNED':
        return t('Assigned', 'ተመድቧል');
      case 'IN_PROGRESS':
        return t('In progress', 'በሂደት ላይ');
      case 'COMPLETED':
        return t('Completed', 'ተጠናቋል');
      case 'FAILED':
        return t('Failed', 'አልተሳካም');
      case 'PAID':
        return t('Paid', 'ተከፍሏል');
      case 'PROCESSING':
        return t('Processing', 'በሂደት ላይ');
      case 'REFUNDED':
        return t('Refunded', 'ተመላሽ ተደርጓል');
      case 'ACTIVE':
        return t('Active', 'ንቁ');
      case 'INACTIVE':
        return t('Inactive', 'ያልነቃ');
      case 'SUSPENDED':
        return t('Suspended', 'ተገድቧል');
      case 'ON_LEAVE':
        return t('On leave', 'በእረፍት ላይ');
      default:
        return _humanize(value);
    }
  }

  String roleLabel(String value) {
    switch (value.toUpperCase()) {
      case 'CUSTOMER':
        return t('Customer', 'ደንበኛ');
      case 'DELIVERY':
        return t('Delivery partner', 'አስረካቢ');
      case 'OPERATOR':
        return t('Cleaning operator', 'የጽዳት ባለሙያ');
      case 'MANAGER':
        return t('Branch manager', 'የቅርንጫፍ አስተዳዳሪ');
      case 'ADMIN':
        return t('Administrator', 'ዋና አስተዳዳሪ');
      case 'EMPLOYEE':
        return t('Employee', 'ሰራተኛ');
      default:
        return _humanize(value);
    }
  }

  String methodLabel(String value) {
    switch (value.toUpperCase()) {
      case 'CASH':
        return t('Cash', 'ጥሬ ገንዘብ');
      case 'TELEBIRR':
        return t('Telebirr', 'ቴሌብር');
      case 'CBE_BIRR':
        return t('CBE Birr', 'ሲቢኢ ብር');
      case 'BANK_TRANSFER':
        return t('Bank transfer', 'የባንክ ዝውውር');
      case 'CARD':
        return t('Card', 'ካርድ');
      case 'OTHER':
        return t('Other', 'ሌላ');
      default:
        return _humanize(value);
    }
  }

  String paymentKindLabel(String value) {
    switch (value.toUpperCase()) {
      case 'DEPOSIT':
        return t('Deposit', 'ቅድመ ክፍያ');
      case 'FINAL':
        return t('Final payment', 'የመጨረሻ ክፍያ');
      default:
        return _humanize(value);
    }
  }

  String deliveryTypeLabel(String value) {
    switch (value.toUpperCase()) {
      case 'PICKUP':
        return t('Pickup', 'መሰብሰብ');
      case 'RETURN':
        return t('Return', 'መመለስ');
      default:
        return _humanize(value);
    }
  }

  String enumLabel(String value) {
    final upper = value.toUpperCase();
    const statuses = {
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
      'CANCELLED',
      'REJECTED',
      'PENDING',
      'ASSIGNED',
      'IN_PROGRESS',
      'COMPLETED',
      'FAILED',
      'PAID',
      'PROCESSING',
      'REFUNDED',
      'ACTIVE',
      'INACTIVE',
      'SUSPENDED',
      'ON_LEAVE',
    };
    const roles = {'CUSTOMER', 'DELIVERY', 'OPERATOR', 'MANAGER', 'ADMIN', 'EMPLOYEE'};
    const methods = {'CASH', 'TELEBIRR', 'CBE_BIRR', 'BANK_TRANSFER', 'CARD', 'OTHER'};
    const kinds = {'DEPOSIT', 'FINAL'};
    const types = {'PICKUP', 'RETURN'};
    if (roles.contains(upper)) return roleLabel(upper);
    if (methods.contains(upper)) return methodLabel(upper);
    if (statuses.contains(upper)) return statusLabel(upper);
    if (kinds.contains(upper)) return paymentKindLabel(upper);
    if (types.contains(upper)) return deliveryTypeLabel(upper);
    return _humanize(value);
  }

  String _humanize(String value) {
    final text = value.replaceAll('_', ' ').toLowerCase();
    if (text.isEmpty) return '';
    return text[0].toUpperCase() + text.substring(1);
  }
}

/// Translates known API server messages; falls back to a safe Amharic message
/// when the server sends an English message that has no dedicated translation.
String localizeServerError(String message) {
  final s = AppStrings.current;
  if (!s.isAmharic) return message;
  final trimmed = message.trim();
  final map = <String, String>{
    'Invalid email or password': 'የኢሜይል ወይም የይለፍ ቃል ስህተት',
    'Account is not active': 'መለያው ንቁ አይደለም',
    'Authentication required': 'ማረጋገጫ ያስፈልጋል',
    'Access denied': 'መዳረሻ ተከልክሏል',
    'Your role cannot perform this action': 'ሚናዎ ይህን ተግባር ማከናወን አይችልም',
    'Email is already registered': 'ኢሜይሉ አስቀድሞ ተመዝግቧል',
    'Phone number is already registered': 'ስልክ ቁጥሩ አስቀድሞ ተመዝግቧል',
    'Customer profile not found': 'የደንበኛ መገለጫ አልተገኘም',
    'Customer profile is required': 'የደንበኛ መገለጫ ያስፈልጋል',
    'Customer profile required': 'የደንበኛ መገለጫ ያስፈልጋል',
    'Employee profile required': 'የሰራተኛ መገለጫ ያስፈልጋል',
    'Order not found': 'ትዕዛዝ አልተገኘም',
    'Order item not found': 'የትዕዛዝ እቃ አልተገኘም',
    'Washing task not found': 'የጽዳት ተግባር አልተገኘም',
    'Service not found': 'አገልግሎት አልተገኘም',
    'Branch not found': 'ቅርንጫፍ አልተገኘም',
    'Selected branch was not found': 'የተመረጠው ቅርንጫፍ አልተገኘም',
    'Selected cleaning center is not available': 'የተመረጠው የጽዳት ማዕከል አይገኝም',
    'No active cleaning center is available': 'ንቁ የጽዳት ማዕከል የለም',
    'Choose an active cleaning branch': 'ንቁ የጽዳት ቅርንጫፍ ይምረጡ',
    'Choose a nearby cleaning center to place your order': 'ትዕዛዝ ለማስገባት በአቅራቢያዎ ያለ የጽዳት ማዕከል ይምረጡ',
    'No active branch available for pricing': 'ለዋጋ አሰጣጥ ንቁ ቅርንጫፍ የለም',
    'Address not found': 'አድራሻ አልተገኘም',
    'Address is referenced by an existing order': 'አድራሻው በነባር ትዕዛዝ ላይ ጥቅም ላይ ውሏል',
    'Pickup address is not valid': 'የመሰብሰቢያ አድራሻው ትክክል አይደለም',
    'Return address is not valid': 'የመመለሻ አድራሻው ትክክል አይደለም',
    'Assign the account to at least one branch': 'መለያውን ቢያንስ አንድ ቅርንጫፍ ይመድቡ',
    'At least one pair of shoes is required': 'ቢያንስ አንድ ጥንድ ጫማ ያስፈልጋል',
    'Quantity must be between 1 and 20': 'ብዛቱ ከ1 እስከ 20 መሆን አለበት',
    'Current password is incorrect': 'የአሁኑ የይለፍ ቃል ስህተት ነው',
    'New password must be different from the current password': 'አዲሱ የይለፍ ቃል ከአሁኑ የተለየ መሆን አለበት',
    'This account cannot change its password': 'ይህ መለያ የይለፍ ቃሉን መቀየር አይችልም',
    'Provide at least one profile field to update': 'ለማዘመን ቢያንስ አንድ የመገለጫ መረጃ ያስፈልጋል',
    'Deposit must be at least 50% of the order total': 'ቅድመ ክፍያ ቢያንስ ከትዕዛዙ ጠቅላላ 50% መሆን አለበት',
    'Amount must be positive': 'መጠኑ ከዜሮ በላይ መሆን አለበት',
    'Payment exceeds the outstanding balance': 'ክፍያው ከቀሪው ሂሳብ በላይ ነው',
    'Upload a payment receipt image before submitting this payment': 'ይህን ክፍያ ከማስገባት በፊት የክፍያ ደረሰኝ ምስል ይስቀሉ',
    'Payment receipt must be an image': 'የክፍያ ደረሰኙ ምስል መሆን አለበት',
    'This payment receipt has already been used': 'ይህ የክፍያ ደረሰኝ አስቀድሞ ጥቅም ላይ ውሏል',
    'This payment is no longer awaiting verification': 'ይህ ክፍያ ከእንግዲህ ማረጋገጫ በመጠባበቅ ላይ አይደለም',
    'The 50% deposit has already been satisfied': 'የ50% ቅድመ ክፍያ አስቀድሞ ተከፍሏል',
    'The 50% deposit must be verified before paying the balance': 'ቀሪውን ከመክፈል በፊት የ50% ቅድመ ክፍያው መረጋገጥ አለበት',
    'Final payment is available once the order is ready for return delivery': 'ትዕዛዙ ለመመለስ ዴሊቨሪ ዝግጁ ሲሆን የመጨረሻ ክፍያ ይገኛል',
    'Order is already fully paid': 'ትዕዛዙ አስቀድሞ ሙሉ በሙሉ ተከፍሏል',
    'The deposit window for this order is closed': 'የዚህ ትዕዛዝ የቅድመ ክፍያ ጊዜ ተዘግቷል',
    'Order is not ready for pickup': 'ትዕዛዙ ለመሰብሰብ ዝግጁ አይደለም',
    'Only confirmed orders can be assigned for pickup': 'የተረጋገጡ ትዕዛዞች ብቻ ለመሰብሰብ ሊመደቡ ይችላሉ',
    'Order is not ready for return delivery': 'ትዕዛዙ ለመመለስ ዴሊቨሪ ዝግጁ አይደለም',
    'Order has not reached the cleaning center': 'ትዕዛዙ የጽዳት ማዕከሉን አልደረሰም',
    'Mark an order ready only after all tasks complete': 'ሁሉም ተግባራት ከተጠናቀቁ በኋላ ብቻ ትዕዛዙን ዝግጁ ብለው ያመልክቱ',
    'All cleaning tasks must be completed first': 'ሁሉም የጽዳት ተግባራት መጀመሪያ መጠናቀቅ አለባቸው',
    'Assign an operator before starting cleaning': 'ጽዳት ከመጀመሩ በፊት ባለሙያ ይመድቡ',
    'Assign an operator only after the order is received at the center': 'ትዕዛዙ በማዕከሉ ከተቀበለ በኋላ ብቻ ባለሙያ ይመድቡ',
    'Task is already completed': 'ተግባሩ አስቀድሞ ተጠናቋል',
    'This cleaning task is not assigned to you': 'ይህ የጽዳት ተግባር ለእርስዎ አልተመደበም',
    'This delivery is not assigned to you': 'ይህ ዴሊቨሪ ለእርስዎ አልተመደበም',
    'This order is not assigned to you': 'ይህ ትዕዛዝ ለእርስዎ አልተመደበም',
    'Delivery is already completed': 'ዴሊቨሪው አስቀድሞ ተጠናቋል',
    'Pickup has not been started': 'መሰብሰቡ አልተጀመረም',
    'Return delivery has not been started': 'የመመለስ ዴሊቨሪው አልተጀመረም',
    'Return delivery can only be assigned after cleaning is completed and the order is ready': 'የመመለስ ዴሊቨሪ የሚመደበው ጽዳት ከተጠናቀቀ እና ትዕዛዙ ዝግጁ ከሆነ በኋላ ብቻ ነው',
    'Assign a delivery person to a pickup': 'ለመሰብሰብ አስረካቢ ይመድቡ',
    'Assign a cleaning task to an operator': 'ለባለሙያ የጽዳት ተግባር ይመድቡ',
    'A reason is required for failed delivery': 'ላልተሳካ ዴሊቨሪ ምክንያት ያስፈልጋል',
    'A rejection reason is required': 'የውድቅ ምክንያት ያስፈልጋል',
    'This order can no longer be cancelled': 'ይህ ትዕዛዝ ከእንግዲህ መሰረዝ አይቻልም',
    'You cannot cancel this order': 'ይህን ትዕዛዝ መሰረዝ አይችሉም',
    'Order is outside your branch scope': 'ትዕዛዙ ከቅርንጫፍዎ ክልል ውጭ ነው',
    'Delivery is outside your branch scope': 'ዴሊቨሪው ከቅርንጫፍዎ ክልል ውጭ ነው',
    'You cannot view this order': 'ይህን ትዕዛዝ ማየት አይችሉም',
    'You are not assigned to this order': 'እርስዎ ለዚህ ትዕዛዝ አልተመደቡም',
    'You can only rate your own orders': 'የራስዎን ትዕዛዞች ብቻ መገምገም ይችላሉ',
    'You can rate only after the order is delivered': 'ትዕዛዙ ከደረሰ በኋላ ብቻ መገምገም ይችላሉ',
    'You cannot access this file': 'ይህን ፋይል ማግኘት አይችሉም',
    'You cannot use another user receipt': 'የሌላ ተጠቃሚን ደረሰኝ መጠቀም አይችሉም',
    'Invalid access token': 'የመዳረሻ ቶክኑ ልክ ያልሆነ ነው',
    'Invalid or expired access token': 'የመዳረሻ ቶክኑ ልክ ያልሆነ ወይም ጊዜው አልፎበታል',
    'Invalid or expired refresh token': 'የማደሻ ቶክኑ ልክ ያልሆነ ወይም ጊዜው አልፎበታል',
    'Refresh token was already used': 'የማደሻ ቶክኑ አስቀድሞ ጥቅም ላይ ውሏል',
    'Too Many Requests': 'በጣም ብዙ ጥያቄዎች። እባክዎ ትንሽ ቆይተው ይሞክሩ።',
    'ThrottlerException: Too Many Requests': 'በጣም ብዙ ጥያቄዎች። እባክዎ ትንሽ ቆይተው ይሞክሩ።',
    'Internal server error': 'የውስጥ የሰርቨር ችግር',
    'Internal Server Error': 'የውስጥ የሰርቨር ችግር',
    'Upload body is required': 'የመስቀል ይዘት ያስፈልጋል',
    'Upload link has expired': 'የመስቀል አገናኙ ጊዜው አልፎበታል',
    'Payment receipt was not found': 'የክፍያ ደረሰኙ አልተገኘም',
    'Payment reference not found': 'የክፍያ ማጣቀሻው አልተገኘም',
    'File asset not found': 'ፋይሉ አልተገኘም',
    'One or more branches were not found': 'አንድ ወይም ከዚያ በላይ ቅርንጫፎች አልተገኙም',
  };
  if (map.containsKey(trimmed)) return map[trimmed]!;

  final statusUpdate = RegExp(r'^Order status is now (.+)\.$').firstMatch(trimmed);
  if (statusUpdate != null) {
    return 'የትዕዛዙ ሁኔታ አሁን ${s.statusLabel(statusUpdate.group(1)!)}።';
  }
  final statusMatch = RegExp(r'^Request failed with status (\d+)$').firstMatch(trimmed);
  if (statusMatch != null) {
    return 'ጥያቄው አልተሳካም (ሁኔታ ${statusMatch.group(1)})';
  }
  return s.t(
    'Something went wrong. Please try again.',
    'የተሳሰበ ችግር ተፈጥሯል። እባክዎ እንደገና ይሞክሩ።',
  );
}

const Map<String, String> _notificationTitles = {
  'Your shoes are on the way': 'ጫማዎ በመንገድ ላይ ናቸው',
  'New pickup assignment': 'አዲስ የመሰብሰብ ምድብ',
  'Pickup assigned': 'መሰብሰብ ተመድቧል',
  'New return delivery': 'አዲስ የመመለስ ዴሊቨሪ',
  'Return delivery needs assignment': 'የመመለስ ዴሊቨሪ ምድብ ያስፈልገዋል',
  'Ready for return': 'ለመመለስ ዝግጁ',
  'Ready to return': 'ለመመለስ ዝግጁ',
  'Pickup started': 'መሰብሰብ ተጀምሯል',
  'Shoes arrived at the center': 'ጫማዎች በማዕከሉ ደርሰዋል',
  'Return delivery started': 'የመመለስ ዴሊቨሪ ተጀምሯል',
  'Order delivered': 'ትዕዛዝ ደርሷል',
  'Your cleaned order arrived': 'የጸዳው ትዕዛዝዎ ደርሷል',
  'Delivery reassigned to you': 'ዴሊቨሪ ወደ እርስዎ ተመድቧል',
  'New cleaning task': 'አዲስ የጽዳት ተግባር',
  'Cleaning started': 'ጽዳት ተጀምሯል',
  'Cleaning task completed': 'የጽዳት ተግባር ተጠናቋል',
  'Cleaning complete': 'ጽዳት ተጠናቋል',
  'Order placed': 'ትዕዛዝ ተመዝግቧል',
  'Order confirmed - pickup needed': 'ትዕዛዝ ተረጋግጧል - መሰብሰብ ያስፈልጋል',
  'Payment confirmed': 'ክፍያ ተረጋግጧል',
  'Payment rejected': 'ክፍያ ውድቅ ተደርጓል',
  'Payment update': 'የክፍያ ማሳወቂያ',
  'New service rating': 'አዲስ የአገልግሎት ግምገማ',
  'Listro notifications are on': 'የሊስትሮ ማሳወቂያዎች ነቅተዋል',
  'Deposit awaiting verification': 'ቅድመ ክፍያ ማረጋገጫ በመጠባበቅ ላይ',
  'Final payment awaiting verification': 'የመጨረሻ ክፍያ ማረጋገጫ በመጠባበቅ ላይ',
};

String localizeNotificationTitle(String title) {
  if (!AppStrings.current.isAmharic) return title;
  if (_notificationTitles.containsKey(title)) return _notificationTitles[title]!;
  final updated = RegExp(r'^Order (.+) updated$').firstMatch(title);
  if (updated != null) return 'ትዕዛዝ ${updated.group(1)} ተዘምኗል';
  final awaiting = RegExp(r'^(Deposit|Final payment) awaiting verification$').firstMatch(title);
  if (awaiting != null) {
    final kind = awaiting.group(1) == 'Deposit' ? 'ቅድመ ክፍያ' : 'የመጨረሻ ክፍያ';
    return '$kind ማረጋገጫ በመጠባበቅ ላይ';
  }
  return title;
}

String localizeNotificationMessage(String message) {
  final s = AppStrings.current;
  if (!s.isAmharic) return message;
  RegExpMatch? m;

  m = RegExp(r'^Your order (.+) has been received\.$').firstMatch(message);
  if (m != null) return 'ትዕዛዝዎ ${m.group(1)} ተቀብሏል።';
  m = RegExp(r'^Order status is now (.+)\.$').firstMatch(message);
  if (m != null) return 'የትዕዛዙ ሁኔታ አሁን ${s.statusLabel(m.group(1)!)}።';
  m = RegExp(r'^Order (.+) is confirmed and needs a pickup assignment\.$').firstMatch(message);
  if (m != null) return 'ትዕዛዝ ${m.group(1)} ተረጋግጧል እና የመሰብሰብ ምድብ ያስፈልገዋል።';
  m = RegExp(r'^Pickup assigned for order (.+)\.$').firstMatch(message);
  if (m != null) return 'ለትዕዛዝ ${m.group(1)} መሰብሰብ ተመድቧል።';
  m = RegExp(r'^A delivery partner has been assigned to collect order (.+)\.$').firstMatch(message);
  if (m != null) return 'ትዕዛዝ ${m.group(1)} ለመሰብሰብ አስረካቢ ተመድቧል።';
  m = RegExp(r'^Return delivery assigned for order (.+)\.$').firstMatch(message);
  if (m != null) return 'ለትዕዛዝ ${m.group(1)} የመመለስ ዴሊቨሪ ተመድቧል።';
  m = RegExp(r'^Order (.+) is ready and has no return delivery partner\.$').firstMatch(message);
  if (m != null) return 'ትዕዛዝ ${m.group(1)} ዝግጁ ነው እና የመመለስ ዴሊቨሪ አጋር የለውም።';
  m = RegExp(r'^Your order (.+) is ready and a return delivery is being arranged\.$').firstMatch(message);
  if (m != null) return 'ትዕዛዝዎ ${m.group(1)} ዝግጁ ነው እና የመመለስ ዴሊቨሪ በዝግጅት ላይ ነው።';
  m = RegExp(r'^Pickup is in progress for order (.+)\.$').firstMatch(message);
  if (m != null) return 'ለትዕዛዝ ${m.group(1)} መሰብሰብ በሂደት ላይ ነው።';
  m = RegExp(r'^Order (.+) is ready to be assigned for cleaning\.$').firstMatch(message);
  if (m != null) return 'ትዕዛዝ ${m.group(1)} ለጽዳት ምድብ ዝግጁ ነው።';
  m = RegExp(r'^Order (.+) is out for delivery\.$').firstMatch(message);
  if (m != null) return 'ትዕዛዝ ${m.group(1)} በዴሊቨሪ መንገድ ላይ ነው።';
  m = RegExp(r'^Order (.+) was delivered to the customer\.$').firstMatch(message);
  if (m != null) return 'ትዕዛዝ ${m.group(1)} ለደንበኛው ደርሷል።';
  m = RegExp(r'^Order (.+) was delivered\. Please rate your service in the app\.$').firstMatch(message);
  if (m != null) return 'ትዕዛዝ ${m.group(1)} ደርሷል። እባክዎ አገልግሎቱን በአፑ ውስጥ ይገምግሙ።';
  m = RegExp(r'^([A-Za-z]+) delivery reassigned for order (.+)\.$').firstMatch(message);
  if (m != null) {
    final type = m.group(1)!.toUpperCase() == 'RETURN' ? 'የመመለስ' : 'የመሰብሰብ';
    return '$type ዴሊቨሪ ለትዕዛዝ ${m.group(2)} እንደገና ተመድቧል።';
  }
  m = RegExp(r'^A cleaning task was assigned for order (.+)\.$').firstMatch(message);
  if (m != null) return 'ለትዕዛዝ ${m.group(1)} የጽዳት ተግባር ተመድቧል።';
  m = RegExp(r'^Cleaning started for a task on order (.+)\.$').firstMatch(message);
  if (m != null) return 'በትዕዛዝ ${m.group(1)} ላይ ለአንድ ተግባር ጽዳት ተጀምሯል።';
  m = RegExp(r'^A cleaning task for order (.+) is complete\.$').firstMatch(message);
  if (m != null) return 'ለትዕዛዝ ${m.group(1)} የጽዳት ተግባር ተጠናቋል።';
  m = RegExp(r'^Order (.+) is cleaned and ready for return delivery\.$').firstMatch(message);
  if (m != null) return 'ትዕዛዝ ${m.group(1)} ተጸድቷል እና ለመመለስ ዴሊቨሪ ዝግጁ ነው።';
  m = RegExp(r'^Order (.+) is cleaned\. Pay the remaining balance to receive it\.$').firstMatch(message);
  if (m != null) return 'ትዕዛዝ ${m.group(1)} ተጸድቷል። ለመቀበል ቀሪውን ክፍያ ይክፈሉ።';
  m = RegExp(r'^Payment (.+) for order (.+) is awaiting verification\.$').firstMatch(message);
  if (m != null) return 'ክፍያ ${m.group(1)} ለትዕዛዝ ${m.group(2)} ማረጋገጫ በመጠባበቅ ላይ ነው።';
  m = RegExp(r'^Your (deposit|final payment) for order (.+) was confirmed\.$').firstMatch(message);
  if (m != null) {
    final kind = m.group(1) == 'deposit' ? 'ቅድመ ክፍያዎ' : 'የመጨረሻ ክፍያዎ';
    return '$kind ለትዕዛዝ ${m.group(2)} ተረጋግጧል።';
  }
  m = RegExp(r'^Your (deposit|final payment) for order (.+) was rejected: (.*) You can retry the payment or contact support\.$')
      .firstMatch(message);
  if (m != null) {
    final kind = m.group(1) == 'deposit' ? 'ቅድመ ክፍያዎ' : 'የመጨረሻ ክፍያዎ';
    return '$kind ለትዕዛዝ ${m.group(2)} ውድቅ ተደርጓል፦ ${m.group(3)} እንደገና መክፈል ወይም ድጋፍን ማግኘት ይችላሉ።';
  }
  m = RegExp(r'^Payment for order (.+) is now (.+)\.$').firstMatch(message);
  if (m != null) return 'የትዕዛዝ ${m.group(1)} ክፍያ አሁን ${s.statusLabel(m.group(2)!)} ነው።';
  m = RegExp(r'^Order (.+) was rated (\d+)/5\.$').firstMatch(message);
  if (m != null) return 'ትዕዛዝ ${m.group(1)} ${m.group(2)}/5 ተገምግሟል።';
  m = RegExp(r'^A delivery partner is bringing order (.+) back to you\. Please pay the remaining ([A-Z]{3}) ([\d.]+) final balance in the app to avoid a delay at handover\.$')
      .firstMatch(message);
  if (m != null) {
    return 'አስረካቢ ትዕዛዝ ${m.group(1)}ን ወደ እርስዎ እያመጣ ነው። በማስረከቢያ ላይ መዘግየትን ለማስወገድ ቀሪውን ${m.group(3)} ብር የመጨረሻ ክፍያ በአፑ ውስጥ ይክፈሉ።';
  }
  m = RegExp(r'^A delivery partner is bringing order (.+) back to you\.$').firstMatch(message);
  if (m != null) return 'አስረካቢ ትዕዛዝ ${m.group(1)}ን ወደ እርስዎ እያመጣ ነው።';
  return message;
}

/// Formats a date using Amharic month names when the app language is Amharic.
String formatAppDate(
  DateTime value, {
  String pattern = 'd MMM · HH:mm',
}) {
  final locale = AppStrings.current.isAmharic ? 'am' : 'en';
  try {
    return DateFormat(pattern, locale).format(value);
  } catch (_) {
    return DateFormat(pattern, 'en').format(value);
  }
}
