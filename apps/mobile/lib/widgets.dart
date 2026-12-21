import 'dart:ui';

import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:url_launcher/url_launcher.dart';

import 'connectivity.dart';
import 'localization.dart';
import 'models.dart';
import 'roles.dart';
import 'theme.dart';

class AppBackground extends StatefulWidget {
  final Widget child;

  const AppBackground({super.key, required this.child});

  @override
  State<AppBackground> createState() => _AppBackgroundState();
}

class _AppBackgroundState extends State<AppBackground>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller = AnimationController(
    vsync: this,
    duration: const Duration(seconds: 18),
  )..repeat(reverse: true);

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _controller,
      builder: (context, _) {
        final t = Curves.easeInOut.transform(_controller.value);
        return Stack(
          fit: StackFit.expand,
          children: [
            DecoratedBox(
              decoration: BoxDecoration(gradient: AppGlass.canvasGradient(context)),
            ),
            Positioned(
              left: -120 + 26 * t,
              top: -150,
              child: _GlowOrb(
                size: 380,
                color: AppColors.secondary.withValues(alpha: 0.3),
              ),
            ),
            Positioned(
              right: -140,
              top: 110 - 36 * t,
              child: _GlowOrb(
                size: 340,
                color: AppColors.teal.withValues(alpha: 0.2),
              ),
            ),
            Positioned(
              left: 30,
              bottom: -200 + 30 * t,
              child: _GlowOrb(
                size: 430,
                color: AppColors.primary.withValues(alpha: 0.24),
              ),
            ),
            widget.child,
          ],
        );
      },
    );
  }
}

class _GlowOrb extends StatelessWidget {
  final double size;
  final Color color;

  const _GlowOrb({required this.size, required this.color});

  @override
  Widget build(BuildContext context) {
    return IgnorePointer(
      child: Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          gradient: RadialGradient(
            colors: [color, color.withValues(alpha: 0)],
          ),
        ),
      ),
    );
  }
}

class GlassCard extends StatelessWidget {
  final Widget? child;
  final EdgeInsetsGeometry margin;
  final EdgeInsetsGeometry padding;
  final double radius;
  final double blur;
  final bool strong;
  final Color? tint;
  final Clip clipBehavior;

  const GlassCard({
    super.key,
    this.child,
    this.margin = EdgeInsets.zero,
    this.padding = EdgeInsets.zero,
    this.radius = 22,
    this.blur = 18,
    this.strong = false,
    this.tint,
    this.clipBehavior = Clip.antiAlias,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: margin,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(radius),
        boxShadow: AppGlass.shadows(context),
      ),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(radius),
        clipBehavior: clipBehavior,
        child: BackdropFilter(
          filter: ImageFilter.blur(sigmaX: blur, sigmaY: blur),
          child: Container(
            padding: padding,
            decoration: AppGlass.panelDecoration(
              context,
              radius: radius,
              strong: strong,
              tint: tint,
            ),
            child: child,
          ),
        ),
      ),
    );
  }
}

class GlassNavItem {
  final IconData icon;
  final String label;
  final int badgeCount;

  const GlassNavItem({
    required this.icon,
    required this.label,
    this.badgeCount = 0,
  });
}

class GlassNavBar extends StatelessWidget {
  final int index;
  final ValueChanged<int> onTap;
  final List<GlassNavItem> items;

  const GlassNavBar({
    super.key,
    required this.index,
    required this.onTap,
    required this.items,
  });

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      top: false,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(14, 4, 14, 10),
        child: Container(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(26),
            boxShadow: AppGlass.shadows(context),
          ),
          child: ClipRRect(
            borderRadius: BorderRadius.circular(26),
            child: BackdropFilter(
              filter: ImageFilter.blur(sigmaX: 24, sigmaY: 24),
              child: Container(
                padding: const EdgeInsets.all(7),
                decoration: AppGlass.panelDecoration(
                  context,
                  radius: 26,
                  strong: true,
                ),
                child: Row(
                  children: [
                    for (var i = 0; i < items.length; i++)
                      Expanded(
                        child: _GlassNavButton(
                          item: items[i],
                          selected: i == index,
                          onTap: () => onTap(i),
                        ),
                      ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _GlassNavButton extends StatelessWidget {
  final GlassNavItem item;
  final bool selected;
  final VoidCallback onTap;

  const _GlassNavButton({
    required this.item,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final foreground = selected
        ? Colors.white
        : colors.onSurface.withValues(alpha: 0.56);
    final icon = Icon(item.icon, size: 22, color: foreground);
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 2),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(18),
        child: AnimatedContainer(
          duration: const Duration(milliseconds: 220),
          curve: Curves.easeOut,
          padding: const EdgeInsets.symmetric(vertical: 9),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(18),
            gradient: selected
                ? LinearGradient(
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                    colors: [
                      AppColors.primary,
                      AppColors.secondary.withValues(alpha: 0.9),
                    ],
                  )
                : null,
            boxShadow: selected ? AppGlass.glow(AppColors.primary) : null,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              item.badgeCount > 0
                  ? Badge(
                      isLabelVisible: true,
                      label: Text('${item.badgeCount}'),
                      child: icon,
                    )
                  : icon,
              const SizedBox(height: 3),
              Text(
                item.label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  color: foreground,
                  fontSize: 9.5,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class ConnectionIndicator extends StatelessWidget {
  final bool onDark;
  final bool showLabel;

  const ConnectionIndicator({super.key, this.onDark = false, this.showLabel = false});

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(context);
    final service = ConnectivityService.instance;
    return ValueListenableBuilder<NetworkStatus>(
      valueListenable: service.status,
      builder: (context, status, _) {
        final latency = service.latency.value;
        final detail = latency == null ? status.label : '${status.label} · $latency ms';
        return Tooltip(
          message: '$detail\n${s.t('Tap to check the connection', 'ግንኙነቱን ለመፈተሽ ነካ ያድርጉ')}',
          child: InkWell(
            onTap: () => service.check(force: true),
            borderRadius: BorderRadius.circular(999),
            child: Container(
              padding: EdgeInsets.symmetric(horizontal: showLabel ? 10 : 7, vertical: 7),
              decoration: BoxDecoration(
                color: onDark
                    ? Colors.white.withValues(alpha: 0.12)
                    : status.color.withValues(alpha: 0.12),
                borderRadius: BorderRadius.circular(999),
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(status.icon, size: 16, color: status.color),
                  if (showLabel) ...[
                    const SizedBox(width: 6),
                    Text(
                      status.label,
                      style: TextStyle(
                        color: onDark ? Colors.white : status.color,
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
        );
      },
    );
  }
}

Future<void> refreshWithFeedback(
  BuildContext context,
  Future<void> Function() action,
) async {
  final service = ConnectivityService.instance;
  Object? failure;
  try {
    await action();
  } catch (error) {
    failure = error;
  }
  final current = service.status.value;
  final status = failure != null && current == NetworkStatus.offline
      ? current
      : await service.check(force: true);
  final success = failure == null && status == NetworkStatus.good;
  if (!context.mounted) return;
  final s = AppStrings.of(context);
  final messenger = ScaffoldMessenger.of(context);
  messenger.hideCurrentSnackBar();
  messenger.showSnackBar(
    SnackBar(
      content: Text(
        success
            ? s.t('Account synced', 'መለያ ተመሳስሏል')
            : '${s.t('Sync failed', 'ማመሳሰል አልተሳካም')} · ${status.failureLabel}',
      ),
      backgroundColor: success ? AppColors.green : AppColors.rose,
      behavior: SnackBarBehavior.floating,
    ),
  );
}

class StatusPill extends StatelessWidget {
  final String status;

  const StatusPill({super.key, required this.status});

  Color get _color {
    switch (status) {
      case 'DELIVERED':
      case 'COMPLETED':
      case 'READY_FOR_DELIVERY':
        return AppColors.green;
      case 'CANCELLED':
      case 'REJECTED':
      case 'FAILED':
        return AppColors.rose;
      case 'WASHING_IN_PROGRESS':
      case 'PICKUP_IN_PROGRESS':
      case 'OUT_FOR_DELIVERY':
        return AppColors.secondary;
      case 'RECEIVED_AT_CENTER':
      case 'WASHING_COMPLETED':
        return AppColors.teal;
      default:
        return AppColors.primary;
    }
  }

  @override
  Widget build(BuildContext context) {
    final label = AppStrings.of(context).statusLabel(status);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(
        color: _color.withValues(alpha: 0.1),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        label,
        style: TextStyle(color: _color, fontSize: 11, fontWeight: FontWeight.w700),
      ),
    );
  }
}

class LiveOrderItem {
  final String orderId;
  final String code;
  final String status;
  final String detail;
  final DateTime? placedAt;
  final double? amount;
  final String currency;

  const LiveOrderItem({
    required this.orderId,
    required this.code,
    required this.status,
    required this.detail,
    this.placedAt,
    this.amount,
    this.currency = 'ETB',
  });
}

class LiveOrderCard extends StatelessWidget {
  final String title;
  final String subtitle;
  final List<LiveOrderItem> items;
  final ValueChanged<String> onTap;
  final VoidCallback? onSeeAll;
  final bool loading;

  const LiveOrderCard({
    super.key,
    required this.title,
    required this.subtitle,
    required this.items,
    required this.onTap,
    this.onSeeAll,
    this.loading = false,
  });

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(context);
    final colors = Theme.of(context).colorScheme;
    return GlassCard(
      margin: const EdgeInsets.only(bottom: 18),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              children: [
                Container(
                  width: 34,
                  height: 34,
                  decoration: BoxDecoration(
                    color: colors.primary.withValues(alpha: 0.12),
                    borderRadius: BorderRadius.circular(11),
                  ),
                  child: Icon(Icons.radar_rounded, color: colors.primary, size: 18),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
                      const SizedBox(height: 2),
                      Text(
                        subtitle,
                        style: TextStyle(color: colors.onSurface.withValues(alpha: 0.6), fontSize: 11),
                      ),
                    ],
                  ),
                ),
                if (onSeeAll != null)
                  TextButton(
                    onPressed: onSeeAll,
                    child: Text(s.t('See all', 'ሁሉንም ተመልከት')),
                  ),
              ],
            ),
            const SizedBox(height: 12),
            if (loading)
              for (var index = 0; index < 3; index++)
                const Padding(
                  padding: EdgeInsets.only(bottom: 8),
                  child: _LiveOrderSkeletonRow(),
                )
            else if (items.isEmpty)
              Container(
                padding: const EdgeInsets.symmetric(vertical: 20),
                decoration: BoxDecoration(
                  color: colors.onSurface.withValues(alpha: 0.04),
                  borderRadius: BorderRadius.circular(14),
                ),
                child: Text(
                  s.t(
                    'No live orders need attention right now.',
                    'አሁን ትኩረት የሚፈልግ ቀጥታ ትዕዛዝ የለም።',
                  ),
                  textAlign: TextAlign.center,
                  style: TextStyle(color: colors.onSurface.withValues(alpha: 0.6), fontSize: 12),
                ),
              )
            else
              for (final item in items)
                Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: _LiveOrderRow(item: item, onTap: () => onTap(item.orderId)),
                ),
          ],
        ),
      ),
    );
  }
}

class _LiveOrderSkeletonRow extends StatelessWidget {
  const _LiveOrderSkeletonRow();

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: colors.onSurface.withValues(alpha: 0.03),
        borderRadius: BorderRadius.circular(14),
      ),
      child: const Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              SkeletonBox(width: 18, height: 18, radius: 6),
              SizedBox(width: 8),
              Expanded(child: SkeletonLine(width: 120)),
              SkeletonBox(width: 76, height: 24, radius: 999),
            ],
          ),
          SizedBox(height: 10),
          SkeletonLine(),
          SizedBox(height: 10),
          SkeletonBox(height: 5, radius: 999),
          SizedBox(height: 10),
          Row(
            children: [
              SkeletonLine(width: 60),
              Spacer(),
              SkeletonLine(width: 70),
            ],
          ),
        ],
      ),
    );
  }
}

class _LiveOrderRow extends StatelessWidget {
  final LiveOrderItem item;
  final VoidCallback onTap;

  const _LiveOrderRow({required this.item, required this.onTap});

  IconData get _icon {
    final value = item.status;
    if (value.contains('DELIVERY') || value.contains('PICKUP') || value.contains('OUT_FOR')) {
      return Icons.local_shipping_rounded;
    }
    if (value.contains('WASH') || value.contains('RECEIVED')) {
      return Icons.cleaning_services_rounded;
    }
    return Icons.receipt_long_rounded;
  }

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Material(
      color: colors.onSurface.withValues(alpha: 0.03),
      borderRadius: BorderRadius.circular(14),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(14),
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Icon(_icon, color: colors.primary, size: 18),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      item.code,
                      style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13),
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
                  StatusPill(status: item.status),
                ],
              ),
              const SizedBox(height: 8),
              Text(
                item.detail,
                style: TextStyle(color: colors.onSurface.withValues(alpha: 0.62), fontSize: 11),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
              const SizedBox(height: 10),
              ClipRRect(
                borderRadius: BorderRadius.circular(999),
                child: LinearProgressIndicator(
                  value: workflowProgress(item.status),
                  minHeight: 5,
                  backgroundColor: colors.onSurface.withValues(alpha: 0.08),
                  color: colors.primary,
                ),
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  if (item.placedAt != null)
                    Expanded(
                      child: Text(
                        shortDate(item.placedAt!),
                        style: TextStyle(color: colors.onSurface.withValues(alpha: 0.55), fontSize: 10),
                      ),
                    )
                  else
                    const Spacer(),
                  if (item.amount != null)
                    Text(
                      money(item.amount!, currency: item.currency),
                      style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 12),
                    ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class SectionHeader extends StatelessWidget {
  final String title;
  final String? action;
  final VoidCallback? onAction;

  const SectionHeader({super.key, required this.title, this.action, this.onAction});

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: Text(
            title,
            style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w800, letterSpacing: -0.4),
          ),
        ),
        if (action != null)
          TextButton(onPressed: onAction, child: Text(action!)),
      ],
    );
  }
}

Future<void> callPhoneNumber(BuildContext context, String phone) async {
  final s = AppStrings.of(context);
  final cleaned = phone.replaceAll(RegExp(r'[^\d+]'), '');
  if (cleaned.isEmpty) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(s.t('No phone number available', 'የስልክ ቁጥር የለም')),
      ),
    );
    return;
  }
  final opened = await launchUrl(
    Uri.parse('tel:$cleaned'),
    mode: LaunchMode.externalApplication,
  );
  if (opened || !context.mounted) return;
  ScaffoldMessenger.of(context).showSnackBar(
    SnackBar(
      content: Text(
        s.t(
          'Unable to start a call on this device',
          'በዚህ መሣሪያ ላይ ጥሪ መጀመር አልተቻለም',
        ),
      ),
    ),
  );
}

class SupportContactCard extends StatelessWidget {
  final SupportContact contact;
  final String? message;

  const SupportContactCard({
    super.key,
    required this.contact,
    this.message,
  });

  Future<void> _open(BuildContext context, Uri uri) async {
    final opened = await launchUrl(uri, mode: LaunchMode.externalApplication);
    if (opened || !context.mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          AppStrings.of(context).t(
            'Unable to open $uri',
            'መክፈት አልተቻለም $uri',
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(context);
    return GlassCard(
      margin: const EdgeInsets.only(top: 12),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              s.t('Need help?', 'እርዳታ ይፈልጋሉ?'),
              style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15),
            ),
            const SizedBox(height: 6),
            Text(
              message ?? contact.verificationNote,
              style: const TextStyle(color: AppColors.muted, fontSize: 12, height: 1.4),
            ),
            const SizedBox(height: 12),
            OutlinedButton.icon(
              onPressed: () =>
                  _open(context, Uri.parse('mailto:${contact.email}')),
              icon: const Icon(Icons.mail_outline_rounded, size: 18),
              label: Text(contact.email, overflow: TextOverflow.ellipsis),
            ),
            const SizedBox(height: 8),
            OutlinedButton.icon(
              onPressed: () =>
                  _open(context, Uri.parse('tel:${contact.phone}')),
              icon: const Icon(Icons.phone_outlined, size: 18),
              label: Text(contact.phone, overflow: TextOverflow.ellipsis),
            ),
          ],
        ),
      ),
    );
  }
}

class SkeletonBox extends StatefulWidget {
  final double width;
  final double height;
  final double radius;

  const SkeletonBox({
    super.key,
    this.width = double.infinity,
    this.height = 12,
    this.radius = 8,
  });

  @override
  State<SkeletonBox> createState() => _SkeletonBoxState();
}

class _SkeletonBoxState extends State<SkeletonBox> with SingleTickerProviderStateMixin {
  late final AnimationController _controller;

  @override
  void initState() {
    super.initState();
    _controller = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1200),
    )..repeat();
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AnimatedBuilder(
      animation: _controller,
      builder: (context, _) {
        final t = Curves.easeInOut.transform(_controller.value);
        final dark = Theme.of(context).brightness == Brightness.dark;
        final color = Color.lerp(
          dark ? const Color(0xFF1B2436) : const Color(0xFFE8EBF1),
          dark ? const Color(0xFF27314A) : const Color(0xFFF6F7FA),
          t,
        )!;
        return Container(
          width: widget.width,
          height: widget.height,
          decoration: BoxDecoration(
            color: color,
            borderRadius: BorderRadius.circular(widget.radius),
          ),
        );
      },
    );
  }
}

class SkeletonLine extends StatelessWidget {
  final double width;

  const SkeletonLine({super.key, this.width = double.infinity});

  @override
  Widget build(BuildContext context) => SkeletonBox(width: width, height: 12);
}

class SkeletonAvatar extends StatelessWidget {
  final double size;

  const SkeletonAvatar({super.key, this.size = 44});

  @override
  Widget build(BuildContext context) => SkeletonBox(
        width: size,
        height: size,
        radius: size / 2,
      );
}

class SkeletonCard extends StatelessWidget {
  final Widget child;
  final EdgeInsetsGeometry padding;
  final EdgeInsetsGeometry margin;

  const SkeletonCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(16),
    this.margin = EdgeInsets.zero,
  });

  @override
  Widget build(BuildContext context) => GlassCard(
        margin: margin,
        child: Padding(padding: padding, child: child),
      );
}

class InlineError extends StatelessWidget {
  final String message;
  final VoidCallback onRetry;

  const InlineError({super.key, required this.message, required this.onRetry});

  @override
  Widget build(BuildContext context) => Container(
        margin: const EdgeInsets.only(bottom: 12),
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: AppColors.rose.withValues(alpha: 0.08),
          borderRadius: BorderRadius.circular(14),
        ),
        child: Row(
          children: [
            const Icon(Icons.error_outline_rounded, color: AppColors.rose, size: 18),
            const SizedBox(width: 10),
            Expanded(
              child: Text(
                message,
                style: const TextStyle(color: AppColors.rose, fontSize: 11, height: 1.3),
              ),
            ),
            TextButton(
              onPressed: onRetry,
              child: Text(
                AppStrings.of(context).t('Retry', 'እንደገና ሞክር'),
              ),
            ),
          ],
        ),
      );
}

String money(double value, {String currency = 'ETB'}) {
  final s = AppStrings.current;
  final formatter = NumberFormat('#,##0', 'en_US');
  final prefix = currency == 'ETB' && s.isAmharic ? 'ብር' : currency;
  return '$prefix ${formatter.format(value)}';
}

class LoadMoreButton extends StatelessWidget {
  final bool loading;
  final VoidCallback onPressed;
  final String? label;

  const LoadMoreButton({
    super.key,
    required this.loading,
    required this.onPressed,
    this.label,
  });

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(context);
    return Padding(
      padding: const EdgeInsets.only(top: 4, bottom: 8),
      child: OutlinedButton(
        onPressed: loading ? null : onPressed,
        style: OutlinedButton.styleFrom(
          minimumSize: const Size.fromHeight(44),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
        ),
        child: loading
            ? const SizedBox(
                height: 18,
                width: 18,
                child: CircularProgressIndicator(strokeWidth: 2),
              )
            : Text(
                label ?? s.t('Load more', 'ተጨማሪ አሳይ'),
                style: const TextStyle(fontWeight: FontWeight.w700),
              ),
      ),
    );
  }
}

class AppFooter extends StatelessWidget {
  final EdgeInsetsGeometry padding;
  final bool light;

  const AppFooter({
    super.key,
    this.padding = const EdgeInsets.symmetric(vertical: 20),
    this.light = false,
  });

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(context);
    final base = light ? Colors.white : AppColors.muted;
    final year = DateTime.now().year;
    return Padding(
      padding: padding,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            '© $year Listro. ${s.t('All rights reserved.', 'መብቱ በህግ የተጠበቀ ነው።')}',
            textAlign: TextAlign.center,
            style: TextStyle(fontSize: 11, color: base.withValues(alpha: light ? 0.72 : 0.9), height: 1.4),
          ),
          const SizedBox(height: 4),
          Text(
            '${s.t('Powered by', 'የተጎላበተው በ')} BFORA CREATIVE',
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w600,
              color: base.withValues(alpha: light ? 0.82 : 1),
              letterSpacing: 0.2,
              height: 1.4,
            ),
          ),
        ],
      ),
    );
  }
}

String shortDate(DateTime value) {
  return formatAppDate(value);
}

String greeting() {
  final s = AppStrings.current;
  final hour = DateTime.now().hour;
  if (hour < 12) return s.t('Good morning', 'እንደ ማለዳዎ ደህና');
  if (hour < 17) return s.t('Good afternoon', 'እንደ ቀኑዎ ደህና');
  return s.t('Good evening', 'እንደ ምሽትዎ ደህና');
}
