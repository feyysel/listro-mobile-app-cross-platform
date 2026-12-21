import 'package:flutter/material.dart';

import '../api.dart';
import '../branch_picker.dart';
import '../localization.dart';
import '../models.dart';
import '../push.dart';
import '../theme.dart';
import '../widgets.dart';
import 'about_screen.dart';
import 'change_password_screen.dart';
import 'edit_profile_screen.dart';
import 'privacy_security_screen.dart';
import 'support_screen.dart';
import 'login_screen.dart';

class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key});

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  BranchModel? _branch;
  bool _branchLoading = false;

  @override
  void initState() {
    super.initState();
    _loadBranch();
  }

  Future<void> _loadBranch() async {
    final user = ApiClient.instance.user;
    if (user?.role != 'CUSTOMER') return;
    final preferredId = ApiClient.instance.user?.preferredBranchId;
    if (preferredId == null || preferredId.isEmpty) return;
    setState(() => _branchLoading = true);
    try {
      final branches = await ApiClient.instance.branches();
      if (!mounted) return;
      setState(() {
        _branch = branches.where((b) => b.id == preferredId).firstOrNull;
        _branchLoading = false;
      });
    } catch (_) {
      if (mounted) setState(() => _branchLoading = false);
    }
  }

  void _showMessage(String message, {bool error = false}) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text(message), backgroundColor: error ? AppColors.rose : null),
    );
  }

  Future<void> _chooseBranch() async {
    final s = AppStrings.of(context);
    List<BranchModel> branches;
    try {
      branches = await ApiClient.instance.branches();
    } catch (error) {
      _showMessage(friendlyError(error), error: true);
      return;
    }
    if (!mounted) return;
    if (branches.isEmpty) {
      _showMessage(
        s.t(
          'No cleaning branches are available right now.',
          'አሁን ምንም የጽዳት ቅርንጫፎች አይገኙም።',
        ),
        error: true,
      );
      return;
    }

    final selected = await showBranchPicker(
      context: context,
      branches: branches,
      selectedId: _branch?.id,
      title: s.t('Change preferred branch', 'የሚመረጠውን ቅርንጫፍ ቀይር'),
      message: s.t(
        'This is where your future orders will be cleaned. Your current orders are unchanged.',
        'የወደፊት ትዕዛዞችዎ የሚጸዱበት ቅርንጫፍ ይህ ነው። ያሉት ትዕዛዞችዎ አይቀየሩም።',
      ),
    );
    if (selected == null || !mounted || selected.id == _branch?.id) return;

    try {
      await ApiClient.instance.setPreferredBranch(selected.id);
      if (!mounted) return;
      setState(() => _branch = selected);
      _showMessage(s.t('Preferred branch updated', 'የሚመረጠው ቅርንጫፍ ተዘምኗል'));
    } catch (error) {
      _showMessage(friendlyError(error), error: true);
    }
  }

  Future<void> _deleteAccount() async {
    final s = AppStrings.of(context);
    final passwordController = TextEditingController();
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(s.t('Delete account?', 'መለያ ይሰረዝ?')),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              s.t(
                'This will permanently remove your account access and personal data. Order/payment records required by law may be retained.',
                'ይህ የመለያ መዳረሻዎን እና የግል ውሂብዎን በቋሚነት ያስወግዳል። በህግ የሚያስፈልጉ የትዕዛዝ/ክፍያ መዝገቦች ሊቀመጡ ይችላሉ።',
              ),
            ),
            const SizedBox(height: 14),
            TextField(
              controller: passwordController,
              obscureText: true,
              decoration: InputDecoration(
                labelText: s.t('Current password', 'የአሁኑ የይለፍ ቃል'),
              ),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: Text(s.t('Cancel', 'ሰርዝ')),
          ),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: AppColors.rose),
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: Text(s.t('Delete account', 'መለያ ሰርዝ')),
          ),
        ],
      ),
    );
    final password = passwordController.text;
    passwordController.dispose();
    if (confirmed != true || !mounted) return;
    if (password.trim().isEmpty) {
      _showMessage(s.t('Enter your current password.', 'የአሁኑን የይለፍ ቃል ያስገቡ።'), error: true);
      return;
    }

    final finalConfirm = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(s.t('Confirm deletion', 'ስረዛን ያረጋግጡ')),
        content: Text(s.t('Are you sure? This action cannot be undone.', 'እርግጠኛ ነዎት? ይህ እርምጃ ሊቀለበስ አይችልም።')),
        actions: [
          TextButton(onPressed: () => Navigator.of(dialogContext).pop(false), child: Text(s.t('Cancel', 'ሰርዝ'))),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: AppColors.rose),
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: Text(s.t('Delete', 'ሰርዝ')),
          ),
        ],
      ),
    );
    if (finalConfirm != true || !mounted) return;

    try {
      await ApiClient.instance.deleteMyAccount(currentPassword: password);
      if (!mounted) return;
      Navigator.of(context).pushAndRemoveUntil(
        MaterialPageRoute(builder: (_) => const LoginScreen()),
        (_) => false,
      );
    } catch (error) {
      _showMessage(friendlyError(error), error: true);
    }
  }

  Future<void> _logout() async {
    final s = AppStrings.of(context);
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(s.t('Sign out?', 'ይወጡ?')),
        content: Text(s.t('You can sign back in any time.', 'በማንኛውም ጊዜ እንደገና መግባት ይችላሉ።')),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: Text(s.t('Stay', 'ቆይ')),
          ),
          FilledButton(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: Text(s.t('Sign out', 'ውጣ')),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    await PushNotifications.instance.detach();
    await ApiClient.instance.logout();
  }

  Future<void> _openEditProfile() async {
    final updated = await Navigator.of(context).push<bool>(
      MaterialPageRoute(builder: (_) => const EditProfileScreen()),
    );
    if (updated == true && mounted) setState(() {});
  }

  void _open(Widget screen) {
    Navigator.of(context).push(MaterialPageRoute(builder: (_) => screen));
  }

  Future<void> _chooseLanguage() async {
    final current = AppLanguageController.code.value;
    final selected = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      builder: (sheetContext) {
        final s = AppStrings.of(sheetContext);
        final colors = Theme.of(sheetContext).colorScheme;
        return SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(18, 0, 18, 22),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  s.t('Choose language', 'ቋንቋ ይምረጡ'),
                  style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 4),
                Text(
                  s.t(
                    'Use English or Amharic across the app.',
                    'በመተግበሪያው ውስጥ እንግሊዝኛን ወይም አማርኛን ይጠቀሙ።',
                  ),
                  style: TextStyle(
                    color: colors.onSurface.withValues(alpha: 0.6),
                    fontSize: 12,
                  ),
                ),
                const SizedBox(height: 14),
                GlassCard(
                  child: Column(
                    children: [
                      for (var index = 0; index < appLanguages.length; index++) ...[
                        if (index > 0) const Divider(height: 1),
                        ListTile(
                          leading: CircleAvatar(
                            backgroundColor: colors.primary.withValues(alpha: 0.12),
                            child: Text(
                              appLanguages[index].code.toUpperCase(),
                              style: TextStyle(
                                color: colors.primary,
                                fontWeight: FontWeight.w800,
                                fontSize: 12,
                              ),
                            ),
                          ),
                          title: Text(
                            appLanguages[index].code == 'am' ? 'አማርኛ' : s.t('English', 'እንግሊዝኛ'),
                            style: const TextStyle(fontWeight: FontWeight.w700),
                          ),
                          subtitle: Text(
                            appLanguages[index].code == 'am' ? s.t('Amharic', 'አማርኛ') : s.t('English', 'እንግሊዝኛ'),
                          ),
                          trailing: current == appLanguages[index].code
                              ? Icon(Icons.check_circle_rounded, color: colors.primary)
                              : null,
                          onTap: () => Navigator.of(sheetContext).pop(appLanguages[index].code),
                        ),
                      ],
                    ],
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
    if (selected != null) await AppLanguageController.setLanguage(selected);
  }

  String _initials(SessionUser? user) {
    final first = user?.firstName.trim() ?? '';
    final last = user?.lastName.trim() ?? '';
    final initials = '${first.isNotEmpty ? first[0] : ''}${last.isNotEmpty ? last[0] : ''}';
    return initials.isEmpty ? 'L' : initials.toUpperCase();
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(context);
    final user = ApiClient.instance.user;
    final dark = AppThemeController.isDark(context);
    return Scaffold(
      appBar: AppBar(
        title: Text(s.t('Profile', 'መገለጫ')),
        actions: const [
          Padding(
            padding: EdgeInsets.only(right: 12),
            child: ConnectionIndicator(),
          ),
        ],
      ),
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
            child: Row(
              children: [
                CircleAvatar(
                  radius: 32,
                  backgroundColor: Colors.white.withValues(alpha: 0.16),
                  child: Text(
                    _initials(user),
                    style: const TextStyle(color: Colors.white, fontSize: 20, fontWeight: FontWeight.w800),
                  ),
                ),
                const SizedBox(width: 16),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        user?.fullName ?? s.t('Listro customer', 'የListro ደንበኛ'),
                        style: const TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w800),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        user?.email ?? '',
                        style: const TextStyle(color: Color(0xFFB9C5DA), fontSize: 12),
                      ),
                      const SizedBox(height: 8),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                        decoration: BoxDecoration(
                          color: AppColors.teal.withValues(alpha: 0.18),
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: Text(
                          s.roleLabel(user?.role ?? 'CUSTOMER'),
                          style: const TextStyle(color: Color(0xFF9AF0E8), fontSize: 10, fontWeight: FontWeight.w700),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 22),
          _SectionTitle(s.t('Account', 'መለያ')),
          GlassCard(
            child: Column(
              children: [
                ListTile(
                  leading: const Icon(Icons.person_outline_rounded, color: AppColors.primary),
                  title: Text(s.t('Edit profile', 'መገለጫ አርትዕ')),
                  subtitle: Text(s.t('Update your name and phone number', 'ስምዎን እና ስልክ ቁጥርዎን ያዘምኑ')),
                  trailing: const Icon(Icons.chevron_right_rounded),
                  onTap: _openEditProfile,
                ),
                const Divider(height: 1),
                ListTile(
                  leading: const Icon(Icons.lock_reset_rounded, color: AppColors.primary),
                  title: Text(s.t('Change password', 'የይለፍ ቃል ቀይር')),
                  subtitle: Text(s.t('Keep your account secure', 'መለያዎን ደህንነቱ እንደተጠበቀ ያቆዩ')),
                  trailing: const Icon(Icons.chevron_right_rounded),
                  onTap: () => _open(const ChangePasswordScreen()),
                ),
              ],
            ),
          ),
          const SizedBox(height: 22),
          _SectionTitle(s.t('Preferences', 'ምርጫዎች')),
          GlassCard(
            child: Column(
              children: [
                SwitchListTile(
                  secondary: Icon(
                    dark ? Icons.dark_mode_rounded : Icons.light_mode_rounded,
                    color: AppColors.primary,
                  ),
                  title: Text(s.t('Dark mode', 'ጨለማ ሁነታ')),
                  subtitle: Text(s.t('Switch between light and dark appearance', 'በብርሃን እና በጨለማ መልክ መካከል ይቀያይሩ')),
                  value: dark,
                  onChanged: (_) => AppThemeController.setMode(dark ? ThemeMode.light : ThemeMode.dark),
                ),
                const Divider(height: 1),
                ListTile(
                  leading: const Icon(Icons.translate_rounded, color: AppColors.teal),
                  title: Text(s.t('Language', 'ቋንቋ')),
                  subtitle: Text(AppLanguageController.code.value == 'am' ? 'አማርኛ' : s.t('English', 'እንግሊዝኛ')),
                  trailing: const Icon(Icons.chevron_right_rounded),
                  onTap: _chooseLanguage,
                ),
                if (user?.role == 'CUSTOMER') ...[
                  const Divider(height: 1),
                  ListTile(
                    leading: const Icon(Icons.storefront_rounded, color: AppColors.teal),
                    title: Text(s.t('Preferred branch', 'የሚመረጠው ቅርንጫፍ')),
                    subtitle: Text(
                      _branchLoading
                          ? s.t('Loading...', 'በመጫን ላይ...')
                          : _branch?.name ?? s.t('Choose where your orders are cleaned', 'ትዕዛዞችዎ የሚጸዱበትን ቅርንጫፍ ይምረጡ'),
                    ),
                    trailing: const Icon(Icons.chevron_right_rounded),
                    onTap: _branchLoading ? null : _chooseBranch,
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: 22),
          _SectionTitle(s.t('Privacy & security', 'ግላዊነት እና ደህንነት')),
          GlassCard(
            child: Column(
              children: [
                ListTile(
                  leading: const Icon(Icons.shield_outlined, color: AppColors.teal),
                  title: Text(s.t('Privacy & security', 'ግላዊነት እና ደህንነት')),
                  subtitle: Text(s.t('How we protect your account and data', 'መለያዎን እና ውሂብዎን እንዴት እንደምንጠብቅ')),
                  trailing: const Icon(Icons.chevron_right_rounded),
                  onTap: () => _open(const PrivacySecurityScreen()),
                ),
                if (user?.role == 'CUSTOMER') ...[
                  const Divider(height: 1),
                  ListTile(
                    leading: const Icon(Icons.delete_outline_rounded, color: AppColors.rose),
                    title: Text(s.t('Delete account', 'መለያ ሰርዝ')),
                    subtitle: Text(s.t('Permanently delete your account and personal data', 'መለያዎን እና የግል ውሂብዎን በቋሚነት ይሰርዙ')),
                    trailing: const Icon(Icons.chevron_right_rounded),
                    onTap: _deleteAccount,
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: 22),
          _SectionTitle(s.t('About', 'ስለ እኛ')),
          GlassCard(
            child: ListTile(
              leading: const Icon(Icons.auto_awesome_rounded, color: AppColors.secondary),
              title: Text(s.t('About Listro', 'ስለ Listro')),
              subtitle: Text(s.t('Our story, features and app details', 'ታሪካችን፣ ባህሪያት እና የመተግበሪያ ዝርዝሮች')),
              trailing: const Icon(Icons.chevron_right_rounded),
              onTap: () => _open(const AboutScreen()),
            ),
          ),
          const SizedBox(height: 22),
          _SectionTitle(s.t('Support', 'ድጋፍ')),
          GlassCard(
            child: ListTile(
              leading: const Icon(Icons.support_agent_rounded, color: AppColors.amber),
              title: Text(s.t('Help & support', 'እርዳታ እና ድጋፍ')),
              subtitle: Text(s.t('FAQs and ways to reach our team', 'ተደጋጋሚ ጥያቄዎች እና ቡድናችንን የሚያገኙበት መንገዶች')),
              trailing: const Icon(Icons.chevron_right_rounded),
              onTap: () => _open(const SupportScreen()),
            ),
          ),
          const SizedBox(height: 28),
          OutlinedButton.icon(
            onPressed: _logout,
            icon: const Icon(Icons.logout_rounded, color: AppColors.rose),
            label: Text(s.t('Sign out', 'ውጣ'), style: const TextStyle(color: AppColors.rose)),
            style: OutlinedButton.styleFrom(
              minimumSize: const Size.fromHeight(52),
              side: const BorderSide(color: AppColors.rose),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(15)),
            ),
          ),
          const AppFooter(padding: EdgeInsets.only(top: 8, bottom: 12)),
        ],
      ),
    );
  }
}

class _SectionTitle extends StatelessWidget {
  final String title;

  const _SectionTitle(this.title);

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Text(
        title,
        style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: AppColors.muted),
      ),
    );
  }
}
