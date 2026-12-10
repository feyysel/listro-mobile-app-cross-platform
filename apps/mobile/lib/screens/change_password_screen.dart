import 'package:flutter/material.dart';

import '../api.dart';
import '../localization.dart';
import '../theme.dart';
import '../widgets.dart';

class ChangePasswordScreen extends StatefulWidget {
  const ChangePasswordScreen({super.key});

  @override
  State<ChangePasswordScreen> createState() => _ChangePasswordScreenState();
}

class _ChangePasswordScreenState extends State<ChangePasswordScreen> {
  final _formKey = GlobalKey<FormState>();
  final _current = TextEditingController();
  final _next = TextEditingController();
  final _confirm = TextEditingController();
  bool _saving = false;
  bool _showCurrent = false;
  bool _showNext = false;
  bool _showConfirm = false;

  @override
  void dispose() {
    _current.dispose();
    _next.dispose();
    _confirm.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final s = AppStrings.of(context);
    if (!_formKey.currentState!.validate()) return;
    setState(() => _saving = true);
    try {
      await ApiClient.instance.changePassword(
        currentPassword: _current.text,
        newPassword: _next.text,
      );
      if (!mounted) return;
      await showDialog<void>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: Text(s.t('Password updated', 'የይለፍ ቃል ተዘምኗል')),
          content: Text(
            s.t(
              'Your password has been changed and other sessions were signed out. Use the new password next time you sign in.',
              'የይለፍ ቃልዎ ተቀይሯል እና ሌሎች ክፍለ ጊዜዎች ወጥተዋል። በሚቀጥለው ጊዜ አዲሱን የይለፍ ቃል ይጠቀሙ።',
            ),
          ),
          actions: [
            FilledButton(
              onPressed: () => Navigator.of(dialogContext).pop(),
              child: Text(s.t('Done', 'ጨርስ')),
            ),
          ],
        ),
      );
      if (mounted) Navigator.of(context).pop();
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context)
        ..hideCurrentSnackBar()
        ..showSnackBar(SnackBar(content: Text(friendlyError(error))));
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(context);
    return Scaffold(
      appBar: AppBar(title: Text(s.t('Change password', 'የይለፍ ቃል ቀይር'))),
      body: Form(
        key: _formKey,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(18, 8, 18, 28),
          children: [
            Text(
              s.t(
                'Use at least 8 characters. Changing your password signs out other devices.',
                'ቢያንስ 8 ፊደሎችን ይጠቀሙ። የይለፍ ቃልዎን መቀየር ሌሎች መሣሪያዎችን ያስወጣል።',
              ),
              style: const TextStyle(color: AppColors.muted, fontSize: 13, height: 1.45),
            ),
            const SizedBox(height: 18),
            GlassCard(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  children: [
                    TextFormField(
                      controller: _current,
                      obscureText: !_showCurrent,
                      decoration: InputDecoration(
                        labelText: s.t('Current password', 'የአሁኑ የይለፍ ቃል'),
                        prefixIcon: const Icon(Icons.lock_outline_rounded),
                        suffixIcon: IconButton(
                          onPressed: () => setState(() => _showCurrent = !_showCurrent),
                          icon: Icon(
                            _showCurrent
                                ? Icons.visibility_off_rounded
                                : Icons.visibility_rounded,
                          ),
                        ),
                      ),
                      validator: (value) => (value == null || value.isEmpty)
                          ? s.t('Enter your current password', 'የአሁኑን የይለፍ ቃል ያስገቡ')
                          : null,
                    ),
                    const SizedBox(height: 14),
                    TextFormField(
                      controller: _next,
                      obscureText: !_showNext,
                      decoration: InputDecoration(
                        labelText: s.t('New password', 'አዲስ የይለፍ ቃል'),
                        prefixIcon: const Icon(Icons.lock_reset_rounded),
                        suffixIcon: IconButton(
                          onPressed: () => setState(() => _showNext = !_showNext),
                          icon: Icon(
                            _showNext
                                ? Icons.visibility_off_rounded
                                : Icons.visibility_rounded,
                          ),
                        ),
                      ),
                      validator: (value) {
                        if (value == null || value.length < 8) {
                          return s.t('Use at least 8 characters', 'ቢያንስ 8 ፊደሎች ይጠቀሙ');
                        }
                        if (value == _current.text) {
                          return s.t(
                            'New password must be different',
                            'አዲሱ የይለፍ ቃል የተለየ መሆን አለበት',
                          );
                        }
                        return null;
                      },
                    ),
                    const SizedBox(height: 14),
                    TextFormField(
                      controller: _confirm,
                      obscureText: !_showConfirm,
                      decoration: InputDecoration(
                        labelText: s.t('Confirm new password', 'አዲሱን የይለፍ ቃል አረጋግጥ'),
                        prefixIcon: const Icon(Icons.verified_user_outlined),
                        suffixIcon: IconButton(
                          onPressed: () => setState(() => _showConfirm = !_showConfirm),
                          icon: Icon(
                            _showConfirm
                                ? Icons.visibility_off_rounded
                                : Icons.visibility_rounded,
                          ),
                        ),
                      ),
                      validator: (value) => value != _next.text
                          ? s.t('Passwords do not match', 'የይለፍ ቃሎቹ አይመሳሰሉም')
                          : null,
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 22),
            FilledButton.icon(
              onPressed: _saving ? null : _submit,
              icon: _saving
                  ? const SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Icon(Icons.lock_reset_rounded),
              label: Text(s.t('Update password', 'የይለፍ ቃል አዘምን')),
              style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(54)),
            ),
          ],
        ),
      ),
    );
  }
}
