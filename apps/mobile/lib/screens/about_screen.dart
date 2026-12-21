import 'package:flutter/material.dart';

import '../localization.dart';
import '../theme.dart';
import '../widgets.dart';

class AboutScreen extends StatelessWidget {
  const AboutScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(context);
    final features = <(IconData, String, String)>[
      (
        Icons.cleaning_services_rounded,
        s.t('Book in moments', 'በቅጽበት ይዘዙ'),
        s.t(
          'Choose a cleaning service, pick your pickup and return addresses, and confirm your order.',
          'የጽዳት አገልግሎት ይምረጡ፣ የመልቀሚያ እና የማድረሻ አድራሻዎችዎን ይምረጡ፣ ከዚያ ትዕዛዝዎን ያረጋግጡ።',
        ),
      ),
      (
        Icons.timeline_rounded,
        s.t('Track every step', 'እያንዳንዱን ደረጃ ይከታተሉ'),
        s.t(
          'Follow your shoes from pickup through cleaning, quality checks and return delivery.',
          'ጫማዎችዎን ከመውሰድ እስከ ጽዳት፣ የጥራት ፍተሻ እና ማድረስ ይከታተሉ።',
        ),
      ),
      (
        Icons.receipt_long_rounded,
        s.t('Simple payments', 'ቀላል ክፍያዎች'),
        s.t(
          'Upload your payment receipt and let the team verify it against your order.',
          'የክፍያ ደረሰኝዎን ይስቀሉ፤ ቡድናችን ከትዕዛዝዎ ጋር አጣርቶ ያረጋግጣል።',
        ),
      ),
      (
        Icons.star_outline_rounded,
        s.t('Share feedback', 'አስተያየት ይስጡ'),
        s.t(
          'Rate completed orders and help us keep improving the care your shoes receive.',
          'የተጠናቀቁ ትዕዛዞችን ይገምግሙ፤ ጫማዎችዎ የሚያገኙትን እንክብካቤ ለማሻሻል ይረዱን።',
        ),
      ),
    ];

    return Scaffold(
      appBar: AppBar(title: Text(s.t('About Listro', 'ስለ ሊስትሮ'))),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(18, 8, 18, 28),
        children: [
          Container(
            padding: const EdgeInsets.all(22),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(24),
              gradient: const LinearGradient(
                colors: [AppColors.navy, Color(0xFF273556)],
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
              ),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Container(
                      width: 54,
                      height: 54,
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(16),
                        color: Colors.white.withValues(alpha: 0.12),
                      ),
                      child: const Icon(Icons.auto_awesome_rounded, color: Color(0xFF9AF0E8), size: 28),
                    ),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            'Listro',
                            style: TextStyle(color: Colors.white, fontSize: 24, fontWeight: FontWeight.w800),
                          ),
                          Text(
                            s.t('Premium shoe care, end to end', 'ከመጀመሪያ እስከ መጨረሻ ጥራት ያለው የጫማ እንክብካቤ'),
                            style: const TextStyle(color: Color(0xFFB9C5DA), fontSize: 12),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 18),
                Text(
                  s.t(
                    'Listro connects you with trusted cleaning specialists, pickup and delivery teams, and a clear record of every order — so your shoes always come back looking their best.',
                    'ሊስትሮ ከታመኑ የጽዳት ባለሙያዎች፣ ከመልቀሚያ እና ከማድረሻ ቡድኖች ጋር ያገናኝዎታል፤ እንዲሁም ለእያንዳንዱ ትዕዛዝ ግልጽ መዝገብ ይሰጥዎታል — ስለዚህ ጫማዎችዎ ሁልጊዜ በጥሩ ሁኔታ ይመለሳሉ።',
                  ),
                  style: const TextStyle(color: Colors.white, fontSize: 13, height: 1.5),
                ),
              ],
            ),
          ),
          const SizedBox(height: 22),
          Text(
            s.t('What you can do', 'ምን ማድረግ ይችላሉ'),
            style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 10),
          for (final feature in features) ...[
            GlassCard(
              child: ListTile(
                leading: CircleAvatar(
                  backgroundColor: AppColors.primary.withValues(alpha: 0.1),
                  child: Icon(feature.$1, color: AppColors.primary, size: 20),
                ),
                title: Text(feature.$2, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14)),
                subtitle: Padding(
                  padding: const EdgeInsets.only(top: 2),
                  child: Text(
                    feature.$3,
                    style: const TextStyle(color: AppColors.muted, fontSize: 12, height: 1.4),
                  ),
                ),
              ),
            ),
            const SizedBox(height: 8),
          ],
          const SizedBox(height: 14),
          GlassCard(
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    s.t('Our promise', 'ቃላችን'),
                    style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    s.t(
                      'Every pair is handled with care, tracked at each stage, and returned by a team that treats your shoes like their own. If something is not right, our support team is ready to help.',
                      'እያንዳንዱ ጥንድ ጫማ በጥንቃቄ ይያዛል፣ በየደረጃው ይከታተላል፣ እና ጫማዎን እንደራሱ በሚንከባከብ ቡድን ይመለሳል። የሆነ ነገር ካልተሳካ፣ የድጋፍ ቡድናችን ለመርዳት ዝግጁ ነው።',
                    ),
                    style: const TextStyle(color: AppColors.muted, fontSize: 12.5, height: 1.5),
                  ),
                ],
              ),
            ),
          ),
          const SizedBox(height: 12),
          GlassCard(
            child: Column(
              children: [
                ListTile(
                  leading: const Icon(Icons.info_outline_rounded, color: AppColors.teal),
                  title: Text(s.t('App version', 'የአፕሊኬሽኑ ስሪት')),
                  trailing: const Text('0.1.0', style: TextStyle(fontWeight: FontWeight.w700)),
                ),
                const Divider(height: 1),
                ListTile(
                  leading: const Icon(Icons.location_on_outlined, color: AppColors.teal),
                  title: Text(s.t('Made for Ethiopia', 'ለኢትዮጵያ የተሠራ')),
                  subtitle: Text(
                    s.t(
                      'Serving customers, branches and delivery teams with reliable shoe care.',
                      'ለደንበኞች፣ ለቅርንጫፎች እና ለማድረሻ ቡድኖች አስተማማኝ የጫማ እንክብካቤ ያቀርባል።',
                    ),
                  ),
                ),
              ],
            ),
          ),
          const AppFooter(padding: EdgeInsets.only(top: 10, bottom: 8)),
        ],
      ),
    );
  }
}
