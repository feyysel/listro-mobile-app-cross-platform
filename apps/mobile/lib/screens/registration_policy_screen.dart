import 'package:flutter/material.dart';

import '../localization.dart';
import '../theme.dart';
import '../widgets.dart';

/// Plain-language terms shown from the customer registration form.
class RegistrationPolicyScreen extends StatelessWidget {
  const RegistrationPolicyScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(context);
    final sections = <(String, String)>[
      (
        s.t('Your privacy matters', 'ግላዊነትዎ አስፈላጊ ነው'),
        s.t(
          'Listro collects only what is needed to pick up, clean, return and support your orders. We do not sell your personal data.',
          'ሊስትሮ ትዕዛዞችዎን ለመውሰድ፣ ለማጽዳት፣ ለመመለስ እና ለመደገፍ የሚያስፈልገውን መረጃ ብቻ ይሰበስባል። የግል መረጃዎን አንሸጥም።',
        ),
      ),
      (
        s.t('Information we collect', 'የምንሰበስበው መረጃ'),
        s.t(
          'Your name, email and phone number; pickup and delivery addresses; your chosen branch; order and service history; payment receipts you upload; ratings and support messages; and notification tokens used to send order updates.',
          'ስምዎን፣ ኢሜይልዎን እና ስልክ ቁጥርዎን፤ የመልቀሚያ እና የማድረሻ አድራሻዎችን፤ የመረጡትን ቅርንጫፍ፤ የትዕዛዝ እና የአገልግሎት ታሪክ፤ የሚሰቅሉትን የክፍያ ደረሰኞች፤ ደረጃ አሰጣጦች እና የድጋፍ መልዕክቶች፤ እንዲሁም የማሳወቂያ መለያዎችን።',
        ),
      ),
      (
        s.t('How we use your information', 'መረጃዎን እንዴት እንጠቀማለን'),
        s.t(
          'To confirm and fulfil your cleaning orders, coordinate pickup and delivery, verify payments, send live status updates, answer support requests, prevent fraud and improve the service.',
          'የጽዳት ትዕዛዞችዎን ለማረጋገጥ እና ለማከናወን፣ መልቀሚያ እና ማድረሻን ለማቀናጃ፣ ክፍያዎችን ለማረጋገጥ፣ የቀጥታ ሁኔታ ማሳወቂያዎችን ለመላክ፣ ለድጋፍ ጥያቄዎች ምላሽ ለመስጠት፣ ማጭበርበርን ለመከላከል እና አገልግሎቱን ለማሻሻል።',
        ),
      ),
      (
        s.t('Your branch choice', 'የቅርንጫፍ ምርጫዎ'),
        s.t(
          'The branch you choose at registration is used to show services and receive your orders. You can change it any time from Profile → Preferred branch. The home page never changes it without you.',
          'በምዝገባው የመረጡት ቅርንጫፍ አገልግሎቶችን ለማሳየት እና ትዕዛዞችዎን ለመቀበል ይጠቅማል። በመገለጫ → የሚመርጡት ቅርንጫፍ በማንኛውም ጊዜ መቀየር ይችላሉ። ዋናው ገጽ ያለፈቃድዎ አይቀይረውም።',
        ),
      ),
      (
        s.t('When we share information', 'መረጃ ስንጋራ'),
        s.t(
          'Order details are shared only with the branch, cleaning operators and delivery staff assigned to your order, and with providers that help us operate securely. We never sell your data.',
          'የትዕዛዝ ዝርዝሮችዎ የሚጋሩት ለተመደበው ቅርንጫፍ፣ የጽዳት ኦፕሬተሮች እና የማድረሻ ሠራተኞች፣ እንዲሁም በደህንነት እንድንሠራ ለሚረዱ አቅራቢዎች ጋር ብቻ ነው። መረጃዎን ፈጽሞ አንሸጥም።',
        ),
      ),
      (
        s.t('How we protect your information', 'መረጃዎን እንዴት እንጠብቃለን'),
        s.t(
          'Passwords are stored as one-way hashes, access is limited by role, and connections use encrypted transport. Never share your password or verification codes with anyone.',
          'የይለፍ ቃሎች በአንድ አቅጣጫ ሃሽ ተደርገው ይቀመጣሉ፣ መዳረሻ በሚና የተገደበ ነው፣ ግንኙነቶችም በምስጢር ይጓጓዛሉ። የይለፍ ቃልዎን ወይም የማረጋገጫ ኮዶችን ለማንም አያጋሩ።',
        ),
      ),
      (
        s.t('Notifications', 'ማሳወቂያዎች'),
        s.t(
          'We use notification tokens only to send order and account updates. You can turn notifications off on your device at any time.',
          'የማሳወቂያ መለያዎችን የምንጠቀመው ስለ ትዕዛዝ እና መለያዎ ማሻሻያዎች ለማሳወቅ ብቻ ነው። ማሳወቂያዎችን በመሣሪያዎ ላይ በማንኛውም ጊዜ ማጥፋት ይችላሉ።',
        ),
      ),
      (
        s.t('Your choices and rights', 'ምርጫዎችዎ እና መብቶችዎ'),
        s.t(
          'You can update your profile, change your branch, change your password and sign out from Profile. To correct or delete your data, contact support and we will respond as quickly as possible.',
          'በመገለጫ ውስጥ መረጃዎን፣ ቅርንጫፍዎን እና የይለፍ ቃልዎን ማዘመን እና መውጣት ይችላሉ። መረጃዎን ለማስተካከል ወይም ለማጥፋት ድጋፍን ያግኙ፤ በተቻለ ፍጥነት ምላሽ እንሰጣለን።',
        ),
      ),
      (
        s.t('Changes to this policy', 'የዚህ መመሪያ ለውጦች'),
        s.t(
          'We may update this policy as the service grows. The current version is always available in the app before registration and from Profile.',
          'አገልግሎቱ ሲያድግ ይህንን መመሪያ ልናዘምነው እንችላለን። ወቅታዊው ስሪት ሁልጊዜ ከምዝገባ በፊት እና በመገለጫ ውስጥ ይገኛል።',
        ),
      ),
    ];

    return Scaffold(
      appBar: AppBar(
        title: Text(
          s.t('Privacy, security & policy', 'ግላዊነት፣ ደህንነት እና መመሪያ'),
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(18, 12, 18, 28),
        children: [
          Container(
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(20),
              color: AppColors.teal.withValues(alpha: 0.1),
            ),
            child: Row(
              children: [
                const Icon(Icons.shield_rounded, color: AppColors.teal, size: 30),
                const SizedBox(width: 14),
                Expanded(
                  child: Text(
                    s.t(
                      'By creating an account, you agree to these terms. Please read them before continuing.',
                      'መለያ በመፍጠር እነዚህን ሁኔታዎች ተስማምተዋል። ከመቀጠልዎ በፊት እባክዎ ያንብቧቸው።',
                    ),
                    style: const TextStyle(
                      fontSize: 13,
                      height: 1.45,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 18),
          for (final section in sections) ...[
            _PolicySection(title: section.$1, body: section.$2),
            const SizedBox(height: 12),
          ],
        ],
      ),
    );
  }
}

class _PolicySection extends StatelessWidget {
  final String title;
  final String body;

  const _PolicySection({required this.title, required this.body});

  @override
  Widget build(BuildContext context) {
    return GlassCard(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
            const SizedBox(height: 6),
            Text(
              body,
              style: const TextStyle(
                color: AppColors.muted,
                fontSize: 12.5,
                height: 1.5,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
