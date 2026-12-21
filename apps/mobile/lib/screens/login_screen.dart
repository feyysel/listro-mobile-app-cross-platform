import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../api.dart';
import '../branch_picker.dart';
import '../config.dart';
import '../localization.dart';
import '../models.dart';
import '../theme.dart';
import '../widgets.dart';
import 'main_shell.dart';

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _formKey = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _password = TextEditingController();
  final _firstName = TextEditingController();
  final _lastName = TextEditingController();
  final _phone = TextEditingController();
  final _confirmPassword = TextEditingController();
  List<BranchModel> _branches = [];
  BranchModel? _branch;
  bool _loadingBranches = true;
  bool _acceptedPolicies = false;
  bool _registering = false;
  bool _loading = false;
  bool _obscure = true;
  bool _confirmObscure = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _loadBranches();
  }

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    _firstName.dispose();
    _lastName.dispose();
    _phone.dispose();
    _confirmPassword.dispose();
    super.dispose();
  }

  Future<void> _loadBranches() async {
    try {
      final branches = await ApiClient.instance.publicBranches();
      if (!mounted) return;
      setState(() => _branches = branches);
    } catch (error) {
      if (mounted) setState(() => _error = friendlyError(error));
    } finally {
      if (mounted) setState(() => _loadingBranches = false);
    }
  }

  Future<void> _chooseBranch() async {
    final s = AppStrings.of(context);
    final selected = await showBranchPicker(
      context: context,
      branches: _branches,
      selectedId: _branch?.id,
      title: s.t('Choose your branch', 'ቅርንጫፍዎን ይምረጡ'),
      message: s.t(
        'Your orders go only to the branch you select. You can change it later in Profile.',
        'ትዕዛዞችዎ ወደሚመርጡት ቅርንጫፍ ብቻ ይላካሉ። በኋላ በመገለጫ ውስጥ መቀየር ይችላሉ።',
      ),
    );
    if (selected != null && mounted) setState(() => _branch = selected);
  }

  Future<void> _openPolicies() async {
    final uri = Uri.parse(privacyPolicyUrl);
    final opened = await launchUrl(uri, mode: LaunchMode.externalApplication);
    if (!opened && mounted) {
      final s = AppStrings.of(context);
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(s.t('Could not open Privacy Policy.', 'የግላዊነት መመሪያውን መክፈት አልተቻለም።'))),
      );
    }
  }

  bool get _canSubmit {
    if (_loading) return false;
    if (!_registering) return true;
    return _branch != null && _acceptedPolicies;
  }

  int _passwordScore(String value) {
    var score = 0;
    if (value.length >= 8) score++;
    if (value.length >= 12) score++;
    if (RegExp(r'[A-Z]').hasMatch(value)) score++;
    if (RegExp(r'[a-z]').hasMatch(value)) score++;
    if (RegExp(r'[0-9]').hasMatch(value)) score++;
    if (RegExp(r'[^A-Za-z0-9]').hasMatch(value)) score++;
    return score;
  }

  void _toggleMode() {
    setState(() {
      _registering = !_registering;
      _error = null;
      _acceptedPolicies = false;
      _firstName.clear();
      _lastName.clear();
      _phone.clear();
      _confirmPassword.clear();
      _email.clear();
      _password.clear();
    });
  }

  Future<void> _submit() async {
    if (!_canSubmit) return;
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      if (_registering) {
        await ApiClient.instance.register(
          firstName: _firstName.text.trim(),
          lastName: _lastName.text.trim(),
          email: _email.text.trim(),
          phone: _phone.text.trim(),
          password: _password.text,
          branchId: _branch!.id,
          acceptedPolicies: _acceptedPolicies,
        );
      } else {
        await ApiClient.instance.login(_email.text.trim(), _password.text);
      }
      if (!mounted) return;
      Navigator.of(context).pushReplacement(
        MaterialPageRoute(builder: (_) => const MainShell()),
      );
    } catch (error) {
      setState(() => _error = friendlyError(error));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(context);
    final colors = Theme.of(context).colorScheme;

    return Scaffold(
      body: SafeArea(
        child: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Container(
                padding: const EdgeInsets.fromLTRB(28, 36, 28, 44),
                decoration: const BoxDecoration(
                  gradient: LinearGradient(
                    colors: [AppColors.navy, Color(0xFF1B2543)],
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                  ),
                  borderRadius: BorderRadius.only(
                    bottomLeft: Radius.circular(36),
                    bottomRight: Radius.circular(36),
                  ),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Container(
                          width: 44,
                          height: 44,
                          decoration: BoxDecoration(
                            borderRadius: BorderRadius.circular(14),
                            gradient: const LinearGradient(
                              colors: [AppColors.primary, AppColors.secondary],
                            ),
                          ),
                          child: const Icon(Icons.auto_awesome, color: Colors.white),
                        ),
                        const SizedBox(width: 12),
                        const Text(
                          'Listro',
                          style: TextStyle(
                            color: Colors.white,
                            fontSize: 26,
                            fontWeight: FontWeight.w800,
                            letterSpacing: -0.8,
                          ),
                        ),
                        const Spacer(),
                        const ConnectionIndicator(onDark: true),
                      ],
                    ),
                    const SizedBox(height: 30),
                    Text(
                      _registering
                          ? s.t('Join Listro', 'Listroን ይቀላቀሉ')
                          : s.t('Your shoes,\nbeautifully cared for.', 'ጫማዎችዎ\nበጥንቃቄ ይንከባከባሉ።'),
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 34,
                        height: 1.08,
                        fontWeight: FontWeight.w800,
                        letterSpacing: -1.2,
                      ),
                    ),
                    const SizedBox(height: 14),
                    Text(
                      _registering
                          ? s.t('Create an account to request pickup and track every clean.', 'መሰብሰብ ለመጠየቅ እና እያንዳንዱን ጽዳት ለመከታተል መለያ ይፍጠሩ።')
                          : s.t('Book a clean in moments. Follow every step to your doorstep.', 'ጽዳት በጥቂት ጊዜ ይዘዙ። እያንዳንዱን እርምጃ እስከ ቤትዎ ድረስ ይከታተሉ።'),
                      style: const TextStyle(color: Color(0xFFAEBBD1), fontSize: 14, height: 1.5),
                    ),
                  ],
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(24, 28, 24, 32),
                child: Form(
                  key: _formKey,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      if (_registering) ...[
                        Row(
                          children: [
                            Expanded(
                              child: TextFormField(
                                controller: _firstName,
                                decoration: InputDecoration(labelText: s.t('First name', 'የመጀመሪያ ስም')),
                                validator: (value) => value == null || value.trim().isEmpty ? s.t('Required', 'ያስፈልጋል') : null,
                              ),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: TextFormField(
                                controller: _lastName,
                                decoration: InputDecoration(labelText: s.t('Last name', 'የአያት ስም')),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 14),
                        TextFormField(
                          controller: _phone,
                          keyboardType: TextInputType.phone,
                          decoration: InputDecoration(labelText: s.t('Phone number', 'ስልክ ቁጥር')),
                          validator: (value) => value == null || value.trim().length < 9 ? s.t('Enter a valid phone', 'ትክክለኛ ስልክ ቁጥር ያስገቡ') : null,
                        ),
                        const SizedBox(height: 14),
                      ],
                      TextFormField(
                        controller: _email,
                        keyboardType: TextInputType.emailAddress,
                        decoration: InputDecoration(labelText: s.t('Email address', 'የኢሜይል አድራሻ')),
                        validator: (value) => value == null || !value.contains('@') ? s.t('Enter a valid email', 'ትክክለኛ ኢሜይል ያስገቡ') : null,
                      ),
                      const SizedBox(height: 14),
                      TextFormField(
                        controller: _password,
                        obscureText: _obscure,
                        onChanged: _registering ? (_) => setState(() {}) : null,
                        decoration: InputDecoration(
                          labelText: s.t('Password', 'የይለፍ ቃል'),
                          suffixIcon: IconButton(
                            icon: Icon(_obscure ? Icons.visibility : Icons.visibility_off),
                            onPressed: () => setState(() => _obscure = !_obscure),
                          ),
                        ),
                        validator: (value) {
                          if (value == null || value.length < 8) return s.t('At least 8 characters', 'ቢያንስ 8 ቁምፊዎች');
                          if (_registering && _passwordScore(value) < 4) {
                            return s.t('Use upper, lower and a number', 'አቢይ ሆሄ፣ ትንሽ ሆሄ እና ቁጥር ይጠቀሙ');
                          }
                          return null;
                        },
                      ),
                      if (_registering) ...[
                        const SizedBox(height: 10),
                        _PasswordStrength(score: _passwordScore(_password.text)),
                        const SizedBox(height: 14),
                        TextFormField(
                          controller: _confirmPassword,
                          obscureText: _confirmObscure,
                          decoration: InputDecoration(
                            labelText: s.t('Confirm password', 'የይለፍ ቃል አረጋግጥ'),
                            suffixIcon: IconButton(
                              icon: Icon(_confirmObscure ? Icons.visibility : Icons.visibility_off),
                              onPressed: () => setState(() => _confirmObscure = !_confirmObscure),
                            ),
                          ),
                          validator: (value) => value == _password.text
                              ? null
                              : 'Passwords do not match',
                        ),
                        const SizedBox(height: 14),
                        _RegistrationBranchCard(
                          branch: _branch,
                          loading: _loadingBranches,
                          onTap: _branches.isEmpty ? _loadBranches : _chooseBranch,
                        ),
                        const SizedBox(height: 8),
                        CheckboxListTile(
                          value: _acceptedPolicies,
                          onChanged: (value) =>
                              setState(() => _acceptedPolicies = value ?? false),
                          contentPadding: EdgeInsets.zero,
                          title: Text(
                            s.t(
                              'I have read and accept the privacy, security and policy terms',
                              'የግላዊነት፣ ደህንነት እና መመሪያ ሁኔታዎችን አንብቄ ተቀብያለሁ',
                            ),
                            style: const TextStyle(fontSize: 12.5, height: 1.35),
                          ),
                          subtitle: TextButton(
                            onPressed: _openPolicies,
                            child: Text(
                              s.t(
                                'View Privacy Policy',
                                'የግላዊነት መመሪያን ይመልከቱ',
                              ),
                            ),
                          ),
                        ),
                        if (!_acceptedPolicies || _branch == null)
                          Padding(
                            padding: const EdgeInsets.only(top: 2),
                            child: Text(
                              s.t(
                                'Choose a branch and accept the policy to create your account.',
                                'መለያዎን ለመፍጠር ቅርንጫፍ ይምረጡ እና መመሪያውን ይቀበሉ።',
                              ),
                              style: const TextStyle(
                                color: AppColors.muted,
                                fontSize: 11,
                              ),
                            ),
                          ),
                      ],
                      if (_error != null) ...[
                        const SizedBox(height: 12),
                        Text(_error!, style: const TextStyle(color: AppColors.rose, fontSize: 12)),
                      ],
                      const SizedBox(height: 22),
                      ElevatedButton(
                        onPressed: _canSubmit ? _submit : null,
                        child: _loading
                            ? const SizedBox(
                                height: 20,
                                width: 20,
                                child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2),
                              )
                            : Text(_registering ? s.t('Create account', 'መለያ ፍጠር') : s.t('Sign in', 'ግባ')),
                      ),
                      const SizedBox(height: 16),
                      TextButton(
                        onPressed: _toggleMode,
                        child: Text(_registering
                            ? 'Already have an account? Sign in'
                            : 'New to Listro? Create an account'),
                      ),
                      if (!_registering && kDebugMode)
                        GlassCard(
                          margin: const EdgeInsets.only(top: 18),
                          radius: 16,
                          padding: const EdgeInsets.all(14),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(s.t('Demo customer (debug only)', 'የሙከራ ደንበኛ (ለሙከራ ብቻ)'), style: const TextStyle(fontWeight: FontWeight.w700)),
                              const SizedBox(height: 4),
                              Text(
                                'customer@listro.test · Customer@123',
                                style: TextStyle(color: colors.onSurface.withValues(alpha: 0.6), fontSize: 12),
                              ),
                            ],
                          ),
                        ),
                    ],
                  ),
                ),
              ),
              const AppFooter(padding: EdgeInsets.only(bottom: 24)),
            ],
          ),
        ),
      ),
    );
  }
}

class _PasswordStrength extends StatelessWidget {
  final int score;

  const _PasswordStrength({required this.score});

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(context);
    final colors = Theme.of(context).colorScheme;
    final filled = score >= 5 ? 4 : score >= 4 ? 3 : score >= 2 ? 2 : score >= 1 ? 1 : 0;
    final color = score >= 5
        ? AppColors.green
        : score >= 4
            ? AppColors.teal
            : score >= 2
                ? AppColors.amber
                : AppColors.rose;
    final label = score >= 5
        ? s.t('Strong', 'ጠንካራ')
        : score >= 4
            ? s.t('Good', 'ጥሩ')
            : score >= 2
                ? s.t('Fair', 'መካከለኛ')
                : s.t('Weak', 'ደካማ');

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Text(s.t('Password strength', 'የይለፍ ቃል ጥንካሬ'), style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700)),
            const Spacer(),
            Text(label, style: TextStyle(color: color, fontSize: 11, fontWeight: FontWeight.w700)),
          ],
        ),
        const SizedBox(height: 6),
        Row(
          children: [
            for (var index = 1; index <= 4; index++)
              Expanded(
                child: Container(
                  height: 5,
                  margin: EdgeInsets.only(right: index == 4 ? 0 : 6),
                  decoration: BoxDecoration(
                    color: index <= filled ? color : colors.outline.withValues(alpha: 0.3),
                    borderRadius: BorderRadius.circular(999),
                  ),
                ),
              ),
          ],
        ),
        const SizedBox(height: 5),
        Text(
          'Use 8+ characters with upper, lower and a number.',
          style: TextStyle(color: colors.onSurface.withValues(alpha: 0.55), fontSize: 10),
        ),
      ],
    );
  }
}

class _RegistrationBranchCard extends StatelessWidget {
  final BranchModel? branch;
  final bool loading;
  final VoidCallback onTap;

  const _RegistrationBranchCard({
    required this.branch,
    required this.loading,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final subtitle = branch == null
        ? 'Required · choose where your orders will be cleaned'
        : branch!.fullLocation;

    return GlassCard(
      radius: 16,
      padding: const EdgeInsets.all(12),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(14),
        child: Row(
          children: [
            Container(
              width: 42,
              height: 42,
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(12),
                color: AppColors.primary.withValues(alpha: 0.12),
              ),
              child: const Icon(Icons.storefront_rounded, color: AppColors.primary),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Preferred branch',
                    style: TextStyle(color: AppColors.muted, fontSize: 11),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    branch?.name ?? (loading ? 'Loading branches…' : 'Choose a branch'),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13.5),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    subtitle,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(color: AppColors.muted, fontSize: 10.5),
                  ),
                ],
              ),
            ),
            const SizedBox(width: 8),
            if (loading)
              const SizedBox(
                height: 18,
                width: 18,
                child: CircularProgressIndicator(strokeWidth: 2),
              )
            else
              TextButton(
                onPressed: onTap,
                child: Text(branch == null ? 'Choose' : 'Change'),
              ),
          ],
        ),
      ),
    );
  }
}
