import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../config.dart';
import '../localization.dart';
import '../theme.dart';
import '../widgets.dart';
import 'change_password_screen.dart';

class PrivacySecurityScreen extends StatelessWidget {
  const PrivacySecurityScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(context);
    final sections = <(String, String)>[
      (
        s.t('Your privacy matters', 'ግላዊነትዎ አስፈላጊ ነው'),
        s.t(
          'Listro only collects the information needed to pick up, clean, return and support your orders. We do not sell your personal data.',
          'ሊስትሮ ትዕዛዞችዎን ለመውሰድ፣ ለማጽዳት፣ ለመመለስ እና ለመደገፍ የሚያስፈልገውን መረጃ ብቻ ይሰበስባል። የግል መረጃዎን አንሸጥም።',
        ),
      ),
      (
        s.t('Information we collect', 'የምንሰበስበው መረጃ'),
        s.t(
          'Account details such as your name, email and phone number; pickup and delivery addresses; order and service history; payment receipts you upload; ratings and support messages; and notification tokens used to send order updates.',
          'እንደ ስምዎ፣ ኢሜይልዎ እና ስልክ ቁጥርዎ ያሉ የመለያ ዝርዝሮች፤ የመልቀሚያ እና የማድረሻ አድራሻዎች፤ የትዕዛዝ እና የአገልግሎት ታሪክ፤ የሚሰቅሉት የክፍያ ደረሰኞች፤ ደረጃ አሰጣጦች እና የድጋፍ መልዕክቶች፤ እንዲሁም የትዕዛዝ ማሳወቂያዎችን ለመላክ የሚያገለግሉ የማሳወቂያ መለያዎች።',
        ),
      ),
      (
        s.t('How we use your information', 'መረጃዎን እንዴት እንጠቀማለን'),
        s.t(
          'To confirm and fulfil your cleaning orders, coordinate pickup and delivery, verify payments, send live status updates, respond to support requests, prevent fraud and improve the service.',
          'የጽዳት ትዕዛዞችዎን ለማረጋገጥ እና ለማከናወን፣ መልቀሚያ እና ማድረሻን ለማቀናጃ፣ ክፍያዎችን ለማረጋገጥ፣ የቀጥታ ሁኔታ ማሳወቂያዎችን ለመላክ፣ ለድጋፍ ጥያቄዎች ምላሽ ለመስጠት፣ ማጭበርበርን ለመከላከል እና አገልግሎቱን ለማሻሻል።',
        ),
      ),
      (
        s.t('When we share information', 'መረጃ ስንጋራ'),
        s.t(
          'Your order details are shared only with the branch, cleaning operators and delivery staff assigned to your order, and with service providers that help us operate securely. We never sell your data.',
          'የትዕዛዝ ዝርዝሮችዎ የሚጋሩት ለተመደበው ቅርንጫፍ፣ የጽዳት ኦፕሬተሮች እና የማድረሻ ሠራተኞች፣ እንዲሁም በደህንነት እንድንሠራ የሚረዱ አገልግሎት አቅራቢዎች ጋር ብቻ ነው። መረጃዎን ፈጽሞ አንሸጥም።',
        ),
      ),
      (
        s.t('How we protect your information', 'መረጃዎን እንዴት እንጠብቃለን'),
        s.t(
          'Passwords are stored as one-way hashes, access is limited by role, connections use encrypted transport, and changing your password signs out other devices. Never share your password or verification codes with anyone.',
          'የይለፍ ቃሎች በአንድ አቅጣጫ ሃሽ ተደርገው ይቀመጣሉ፣ መዳረሻ በሚና የተገደበ ነው፣ ግንኙነቶች በምስጢር ይጓጓዛሉ፣ እና የይለፍ ቃልዎን መቀየር ሌሎች መሣሪያዎችን ያስወጣል። የይለፍ ቃልዎን ወይም የማረጋገጫ ኮዶችን ለማንም አያጋሩ።',
        ),
      ),
      (
        s.t('Your choices and rights', 'ምርጫዎችዎ እና መብቶችዎ'),
        s.t(
          'You can update your profile, change your password and sign out from Profile. To correct or delete your data, or to ask a privacy question, contact support and we will respond as quickly as possible.',
          'በመገለጫ ውስጥ መረጃዎን ማዘመን፣ የይለፍ ቃልዎን መቀየር እና መውጣት ይችላሉ። መረጃዎን ለማስተካከል ወይም ለማጥፋት፣ ወይም ስለ ግላዊነት ጥያቄ ለመጠየቅ ድጋፍን ያግኙ፤ በተቻለ ፍጥነት ምላሽ እንሰጣለን።',
        ),
      ),
    ];

    return Scaffold(
      appBar: AppBar(title: Text(s.t('Privacy & security', 'ግላዊነት እና ደህንነት'))),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(18, 8, 18, 28),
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
                      'Your trust is part of every clean. Here is what we collect and how we keep it safe.',
                      'እያንዳንዱ ጽዳት በእምነት ላይ የተመሠረተ ነው። የምንሰበስበውን እና እንዴት እንደምንጠብቅ ከዚህ በታች ይመልከቱ።',
                    ),
                    style: const TextStyle(fontSize: 13, height: 1.45, fontWeight: FontWeight.w600),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 18),
          for (final section in sections) ...[
            _InfoSection(title: section.$1, body: section.$2),
            const SizedBox(height: 12),
          ],
          GlassCard(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    s.t('Security controls', 'የደህንነት ቁጥጥሮች'),
                    style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    s.t(
                      'Change your password regularly and sign out on shared devices.',
                      'የይለፍ ቃልዎን በየጊዜው ይቀይሩ እና በጋራ መሣሪያዎች ላይ ይውጡ።',
                    ),
                    style: const TextStyle(color: AppColors.muted, fontSize: 12, height: 1.4),
                  ),
                  const SizedBox(height: 12),
                  OutlinedButton.icon(
                    onPressed: () => Navigator.of(context).push(
                      MaterialPageRoute(builder: (_) => const ChangePasswordScreen()),
                    ),
                    icon: const Icon(Icons.lock_reset_rounded, size: 18),
                    label: Text(s.t('Change password', 'የይለፍ ቃል ቀይር')),
                  ),
                  const SizedBox(height: 8),
                  OutlinedButton.icon(
                    onPressed: () async {
                      final opened = await launchUrl(
                        Uri.parse(privacyPolicyUrl),
                        mode: LaunchMode.externalApplication,
                      );
                      if (!opened && context.mounted) {
                        ScaffoldMessenger.of(context).showSnackBar(
                          SnackBar(
                            content: Text(s.t(
                              'Unable to open the online policy.',
                              'የመስመር ላይ መመሪያውን መክፈት አልተቻለም።',
                            )),
                          ),
                        );
                      }
                    },
                    icon: const Icon(Icons.public_rounded, size: 18),
                    label: Text(s.t('Open online privacy policy', 'የመስመር ላይ ግላዊነት መመሪያን ክፈት')),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _InfoSection extends StatelessWidget {
  final String title;
  final String body;

  const _InfoSection({required this.title, required this.body});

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
            Text(body, style: const TextStyle(color: AppColors.muted, fontSize: 12.5, height: 1.5)),
          ],
        ),
      ),
    );
  }
}
