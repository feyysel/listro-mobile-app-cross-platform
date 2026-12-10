import 'package:flutter/material.dart';

import '../api.dart';
import '../localization.dart';
import '../models.dart';
import '../theme.dart';
import '../widgets.dart';

class SupportScreen extends StatefulWidget {
  const SupportScreen({super.key});

  @override
  State<SupportScreen> createState() => _SupportScreenState();
}

class _SupportScreenState extends State<SupportScreen> {
  SupportContact? _support;

  @override
  void initState() {
    super.initState();
    _loadSupport();
  }

  Future<void> _loadSupport() async {
    try {
      final contact = await ApiClient.instance.supportContact();
      if (mounted) setState(() => _support = contact);
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(context);
    final faqs = <(String, String)>[
      (
        s.t('How do I book a cleaning?', 'እንዴት ጽዳት ማዘዝ እችላለሁ?'),
        s.t(
          'Open Home and tap “Book a clean”. Choose your cleaning service, pick your pickup and return addresses, add your shoes, then confirm. You will receive updates as your order moves forward.',
          'መነሻን ይክፈቱና “ጽዳት ይዘዙ” የሚለውን ይንኩ። የጽዳት አገልግሎትዎን ይምረጡ፣ የመልቀሚያ እና የማድረሻ አድራሻዎችዎን ይምረጡ፣ ጫማዎችዎን ያክሉ፣ ከዚያ ያረጋግጡ። ትዕዛዝዎ ሲከወስ ማሳወቂያዎችን ይቀበላሉ።',
        ),
      ),
      (
        s.t('How do I pay for an order?', 'ለትዕዛዝ እንዴት እከፍላለሁ?'),
        s.t(
          'Payment details appear on your order. Follow the listed payment instructions, upload a clear receipt, and the team will verify it. You can track verification from the order screen.',
          'የክፍያ ዝርዝሮች በትዕዛዝዎ ላይ ይታያሉ። የተቀመጡትን የክፍያ መመሪያዎች ይከተሉ፣ ግልጽ ደረሰኝ ይስቀሉ፣ ቡድናችን ያረጋግጣል። የማረጋገጫ ሁኔታውን በትዕዛዙ ገጽ ላይ መከታተል ይችላሉ።',
        ),
      ),
      (
        s.t('How can I track my order?', 'ትዕዛዝዬን እንዴት መከታተል እችላለሁ?'),
        s.t(
          'Open Orders or History to see every stage, from pickup through cleaning and delivery. The home screen also shows your live orders and their latest status.',
          'ከመውሰድ እስከ ጽዳት እና ማድረስ ያሉትን ደረጃዎች ለማየት ትዕዛዞች ወይም ታሪክ ይክፈቱ። የመነሻ ገጹም የቀጥታ ትዕዛዞችዎን እና የቅርብ ሁኔታቸውን ያሳያል።',
        ),
      ),
      (
        s.t('Can I cancel or reschedule?', 'መሰረዝ ወይም ጊዜ መቀየር እችላለሁ?'),
        s.t(
          'You can cancel from the order details before cleaning begins. If your order is already in progress or you need a different time, contact support with your booking code and we will help.',
          'ጽዳት ከመጀመሩ በፊት በትዕዛዙ ዝርዝር ውስጥ መሰረዝ ይችላሉ። ትዕዛዝዎ አስቀድሞ እየተሠራ ካለ ወይም ሌላ ጊዜ ከፈለጉ፣ የቦታ ማስያዣ ኮድዎን ይዘው ድጋፍን ያግኙ፤ እንረዳዎታለን።',
        ),
      ),
      (
        s.t('What if I am not happy with a clean?', 'በጽዳቱ ካልረካሁ?'),
        s.t(
          'Contact support with your booking code and a short description. We will review the order with the branch and work with you on a fair resolution.',
          'የቦታ ማስያዣ ኮድዎን እና አጭር መግለጫ ይዘው ድጋፍን ያግኙ። ትዕዛዙን ከቅርንጫፉ ጋር እንገምግማለን፤ ፍትሃዊ መፍትሔ ለማግኘት አብረን እንሠራለን።',
        ),
      ),
      (
        s.t('How do I update my account?', 'መለያዬን እንዴት ማዘመን እችላለሁ?'),
        s.t(
          'Go to Profile → Account → Edit profile to update your name and phone number. Use Change password in the same section to update your password.',
          'ስምዎን እና ስልክ ቁጥርዎን ለማዘመን ወደ መገለጫ → መለያ → መገለጫ አስተካክል ይሂዱ። የይለፍ ቃልዎን ለመቀየር በዚያው ክፍል ውስጥ “የይለፍ ቃል ቀይር” ይጠቀሙ።',
        ),
      ),
    ];

    return Scaffold(
      appBar: AppBar(title: Text(s.t('Help & support', 'እርዳታ እና ድጋፍ'))),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(18, 8, 18, 28),
        children: [
          Text(
            s.t('How can we help?', 'እንዴት ልንረዳዎ እንችላለን?'),
            style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 4),
          Text(
            s.t(
              'Browse common questions, then reach our team if you need more help.',
              'የተለመዱ ጥያቄዎችን ይመልከቱ፤ ተጨማሪ እርዳታ ከፈለጉ ቡድናችንን ያግኙ።',
            ),
            style: const TextStyle(color: AppColors.muted, fontSize: 12.5, height: 1.4),
          ),
          const SizedBox(height: 18),
          Text(
            s.t('Frequently asked questions', 'ተደጋጋሚ ጥያቄዎች'),
            style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 10),
          GlassCard(
            clipBehavior: Clip.antiAlias,
            child: Column(
              children: [
                for (var index = 0; index < faqs.length; index++) ...[
                  if (index > 0) const Divider(height: 1),
                  ExpansionTile(
                    tilePadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 2),
                    childrenPadding: const EdgeInsets.fromLTRB(14, 0, 14, 14),
                    title: Text(
                      faqs[index].$1,
                      style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13.5),
                    ),
                    iconColor: AppColors.primary,
                    collapsedIconColor: AppColors.muted,
                    children: [
                      Align(
                        alignment: Alignment.centerLeft,
                        child: Text(
                          faqs[index].$2,
                          style: const TextStyle(color: AppColors.muted, fontSize: 12.5, height: 1.5),
                        ),
                      ),
                    ],
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: 22),
          Text(
            s.t('Still need help?', 'አሁንም እርዳታ ይፈልጋሉ?'),
            style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 4),
          Text(
            s.t(
              'Email or call our support team and include your booking code when possible.',
              'የድጋፍ ቡድናችንን በኢሜይል ወይም በስልክ ያግኙ፤ ከተቻለ የቦታ ማስያዣ ኮድዎን ያካትቱ።',
            ),
            style: const TextStyle(color: AppColors.muted, fontSize: 12.5, height: 1.4),
          ),
          SupportContactCard(
            contact: _support ?? SupportContact.fallback,
            message: s.t(
              'Our team reviews messages as quickly as possible. Support hours may vary on public holidays.',
              'ቡድናችን መልዕክቶችን በተቻለ ፍጥነት ይገምግማል። በብዓል ቀናት የድጋፍ ሰዓቶች ሊለያዩ ይችላሉ።',
            ),
          ),
        ],
      ),
    );
  }
}
