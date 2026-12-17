import { translations } from './dictionary';

export type Language = 'en' | 'am';

export const LANGUAGE_STORAGE_KEY = 'listro-language';
export const LANGUAGES: Array<{ code: Language; label: string; native: string }> = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'am', label: 'Amharic', native: 'አማርኛ' },
];

let activeLanguage: Language = 'en';

export function normalizeLanguage(value: string | null | undefined): Language {
  return value === 'am' ? 'am' : 'en';
}

export function getStoredLanguage(): Language {
  if (typeof window === 'undefined') return 'en';
  try {
    return normalizeLanguage(window.localStorage.getItem(LANGUAGE_STORAGE_KEY));
  } catch {
    return 'en';
  }
}

export function getCurrentLanguage(): Language {
  if (typeof window !== 'undefined') {
    try {
      const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
      if (stored === 'am' || stored === 'en') activeLanguage = stored;
    } catch {
      // Ignore storage failures and keep the in-memory language.
    }
  }
  return activeLanguage;
}

export function setCurrentLanguage(language: Language): void {
  activeLanguage = language;
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    document.documentElement.lang = language === 'am' ? 'am' : 'en';
    document.title = translate(language, 'Listro Operations');
  } catch {
    // Ignore storage failures.
  }
}

export function interpolate(
  template: string,
  vars?: Record<string, string | number>,
): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = vars[name];
    return value === undefined || value === null ? match : String(value);
  });
}

export function translate(
  language: Language,
  key: string,
  vars?: Record<string, string | number>,
): string {
  const template =
    language === 'am' ? translations[key] ?? key : key;
  return interpolate(template, vars);
}

export function tCurrent(
  key: string,
  vars?: Record<string, string | number>,
): string {
  return translate(getCurrentLanguage(), key, vars);
}

/** Turns an UPPER_SNAKE enum value into the Title-case English key. */
export function humanizeEnum(value: string | null | undefined): string {
  if (!value) return '';
  const text = value.replaceAll('_', ' ').toLowerCase();
  return text ? text[0].toUpperCase() + text.slice(1) : '';
}

/** Localized label for statuses, roles, methods and other API enums. */
export function enumLabel(
  value: string | null | undefined,
  language: Language = getCurrentLanguage(),
): string {
  if (!value) return '';
  const humanized = humanizeEnum(value);
  if (language !== 'am') return humanized;
  return translations[humanized] ?? translations[value] ?? humanized;
}

export function roleLabel(
  role: string | null | undefined,
  language: Language = getCurrentLanguage(),
): string {
  return enumLabel(role, language);
}

export function statusLabel(
  status: string | null | undefined,
  language: Language = getCurrentLanguage(),
): string {
  return enumLabel(status, language);
}

/** Localizes known dashboard error messages; unknown errors fall back to Amharic. */
export function localizeError(
  message: string,
  language: Language = getCurrentLanguage(),
): string {
  if (language !== 'am') return message;
  const trimmed = message.trim();
  if (translations[trimmed]) return translations[trimmed];
  const statusMatch = trimmed.match(/^Request failed with status (\d+)$/);
  if (statusMatch) {
    return translate(language, 'Request failed with status {status}', {
      status: statusMatch[1],
    });
  }
  if (/^[A-Za-z][A-Za-z0-9 ,.'’()/:;_\-!?%$]*$/.test(trimmed)) {
    // Known English server validation messages without a specific translation
    // still must not leak into the Amharic interface.
    return translate(language, 'Something went wrong. Please try again.');
  }
  return trimmed;
}

const notificationTitles: Record<string, string> = {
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

export function localizeNotificationTitle(
  title: string,
  language: Language = getCurrentLanguage(),
): string {
  if (language !== 'am') return title;
  if (notificationTitles[title]) return notificationTitles[title];
  const updated = title.match(/^Order (.+) updated$/);
  if (updated) return `ትዕዛዝ ${updated[1]} ተዘምኗል`;
  const awaiting = title.match(/^(Deposit|Final payment) awaiting verification$/);
  if (awaiting) {
    const kind = awaiting[1] === 'Deposit' ? 'ቅድመ ክፍያ' : 'የመጨረሻ ክፍያ';
    return `${kind} ማረጋገጫ በመጠባበቅ ላይ`;
  }
  return title;
}

function statusAmharic(status: string): string {
  return statusLabel(status, 'am');
}

export function localizeNotificationMessage(
  message: string,
  language: Language = getCurrentLanguage(),
): string {
  if (language !== 'am') return message;
  let match: RegExpMatchArray | null;

  if ((match = message.match(/^Your order (.+) has been received\.$/))) {
    return `ትዕዛዝዎ ${match[1]} ተቀብሏል።`;
  }
  if ((match = message.match(/^Order status is now (.+)\.$/))) {
    return `የትዕዛዙ ሁኔታ አሁን ${statusAmharic(match[1])}።`;
  }
  if ((match = message.match(/^Order (.+) is confirmed and needs a pickup assignment\.$/))) {
    return `ትዕዛዝ ${match[1]} ተረጋግጧል እና የመሰብሰብ ምድብ ያስፈልገዋል።`;
  }
  if ((match = message.match(/^Pickup assigned for order (.+)\.$/))) {
    return `ለትዕዛዝ ${match[1]} መሰብሰብ ተመድቧል።`;
  }
  if ((match = message.match(/^A delivery partner has been assigned to collect order (.+)\.$/))) {
    return `ትዕዛዝ ${match[1]} ለመሰብሰብ አስረካቢ ተመድቧል።`;
  }
  if ((match = message.match(/^Return delivery assigned for order (.+)\.$/))) {
    return `ለትዕዛዝ ${match[1]} የመመለስ ዴሊቨሪ ተመድቧል።`;
  }
  if ((match = message.match(/^Order (.+) is ready and has no return delivery partner\.$/))) {
    return `ትዕዛዝ ${match[1]} ዝግጁ ነው እና የመመለስ ዴሊቨሪ አጋር የለውም።`;
  }
  if ((match = message.match(/^Your order (.+) is ready and a return delivery is being arranged\.$/))) {
    return `ትዕዛዝዎ ${match[1]} ዝግጁ ነው እና የመመለስ ዴሊቨሪ በዝግጅት ላይ ነው።`;
  }
  if ((match = message.match(/^Pickup is in progress for order (.+)\.$/))) {
    return `ለትዕዛዝ ${match[1]} መሰብሰብ በሂደት ላይ ነው።`;
  }
  if ((match = message.match(/^Order (.+) is ready to be assigned for cleaning\.$/))) {
    return `ትዕዛዝ ${match[1]} ለጽዳት ምድብ ዝግጁ ነው።`;
  }
  if ((match = message.match(/^Order (.+) is out for delivery\.$/))) {
    return `ትዕዛዝ ${match[1]} በዴሊቨሪ መንገድ ላይ ነው።`;
  }
  if ((match = message.match(/^Order (.+) was delivered to the customer\.$/))) {
    return `ትዕዛዝ ${match[1]} ለደንበኛው ደርሷል።`;
  }
  if ((match = message.match(/^Order (.+) was delivered\. Please rate your service in the app\.$/))) {
    return `ትዕዛዝ ${match[1]} ደርሷል። እባክዎ አገልግሎቱን በአፑ ውስጥ ይገምግሙ።`;
  }
  if ((match = message.match(/^([A-Za-z]+) delivery reassigned for order (.+)\.$/))) {
    const type = match[1].toUpperCase() === 'RETURN' ? 'የመመለስ' : 'የመሰብሰብ';
    return `${type} ዴሊቨሪ ለትዕዛዝ ${match[2]} እንደገና ተመድቧል።`;
  }
  if ((match = message.match(/^A cleaning task was assigned for order (.+)\.$/))) {
    return `ለትዕዛዝ ${match[1]} የጽዳት ተግባር ተመድቧል።`;
  }
  if ((match = message.match(/^Cleaning started for a task on order (.+)\.$/))) {
    return `በትዕዛዝ ${match[1]} ላይ ለአንድ ተግባር ጽዳት ተጀምሯል።`;
  }
  if ((match = message.match(/^A cleaning task for order (.+) is complete\.$/))) {
    return `ለትዕዛዝ ${match[1]} የጽዳት ተግባር ተጠናቋል።`;
  }
  if ((match = message.match(/^Order (.+) is cleaned and ready for return delivery\.$/))) {
    return `ትዕዛዝ ${match[1]} ተጸድቷል እና ለመመለስ ዴሊቨሪ ዝግጁ ነው።`;
  }
  if ((match = message.match(/^Order (.+) is cleaned\. Pay the remaining balance to receive it\.$/))) {
    return `ትዕዛዝ ${match[1]} ተጸድቷል። ለመቀበል ቀሪውን ክፍያ ይክፈሉ።`;
  }
  if ((match = message.match(/^Payment (.+) for order (.+) is awaiting verification\.$/))) {
    return `ክፍያ ${match[1]} ለትዕዛዝ ${match[2]} ማረጋገጫ በመጠባበቅ ላይ ነው።`;
  }
  if ((match = message.match(/^Your (deposit|final payment) for order (.+) was confirmed\.$/))) {
    const kind = match[1] === 'deposit' ? 'ቅድመ ክፍያዎ' : 'የመጨረሻ ክፍያዎ';
    return `${kind} ለትዕዛዝ ${match[2]} ተረጋግጧል።`;
  }
  if ((match = message.match(/^Your (deposit|final payment) for order (.+) was rejected: (.*) You can retry the payment or contact support\.$/))) {
    const kind = match[1] === 'deposit' ? 'ቅድመ ክፍያዎ' : 'የመጨረሻ ክፍያዎ';
    return `${kind} ለትዕዛዝ ${match[2]} ውድቅ ተደርጓል፦ ${match[3]} እንደገና መክፈል ወይም ድጋፍን ማግኘት ይችላሉ።`;
  }
  if ((match = message.match(/^Payment for order (.+) is now (.+)\.$/))) {
    return `የትዕዛዝ ${match[1]} ክፍያ አሁን ${statusAmharic(match[2])} ነው።`;
  }
  if ((match = message.match(/^Order (.+) was rated (\d+)\/5\.$/))) {
    return `ትዕዛዝ ${match[1]} ${match[2]}\/5 ተገምግሟል።`;
  }
  if ((match = message.match(/^A delivery partner is bringing order (.+) back to you\. Please pay the remaining ([A-Z]{3}) ([\d.]+) final balance in the app to avoid a delay at handover\.$/))) {
    return `አስረካቢ ትዕዛዝ ${match[1]}ን ወደ እርስዎ እያመጣ ነው። በማስረከቢያ ላይ መዘግየትን ለማስወገድ ቀሪውን ${match[3]} ብር የመጨረሻ ክፍያ በአፑ ውስጥ ይክፈሉ።`;
  }
  if ((match = message.match(/^A delivery partner is bringing order (.+) back to you\.$/))) {
    return `አስረካቢ ትዕዛዝ ${match[1]}ን ወደ እርስዎ እያመጣ ነው።`;
  }
  if ((match = message.match(/^A delivery partner is bringing order (.+) back to you\. Please (.*)$/))) {
    return `አስረካቢ ትዕዛዝ ${match[1]}ን ወደ እርስዎ እያመጣ ነው። ${match[2]}`;
  }
  return message;
}

/** Formats a date-time using Amharic month names when Amharic is selected. */
export function formatDateTime(
  value: string | null | undefined,
  language: Language = getCurrentLanguage(),
): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(language === 'am' ? 'am-ET' : 'en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}
