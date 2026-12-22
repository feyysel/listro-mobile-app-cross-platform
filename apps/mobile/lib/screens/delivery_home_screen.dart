import 'dart:async';

import 'package:flutter/material.dart';

import '../api.dart';
import '../localization.dart';
import '../models.dart';
import '../realtime.dart';
import '../roles.dart';
import '../theme.dart';
import '../widgets.dart';
import 'order_detail_screen.dart';

class DeliveryHomeScreen extends StatefulWidget {
  const DeliveryHomeScreen({super.key});

  @override
  State<DeliveryHomeScreen> createState() => _DeliveryHomeScreenState();
}

class _DeliveryHomeScreenState extends State<DeliveryHomeScreen> {
  late Future<void> _loading;
  List<DeliveryModel> _deliveries = [];
  String? _error;
  final Set<String> _pending = <String>{};
  bool _initialLoading = true;
  static const int _pageSize = 10;
  int _page = 0;
  bool _hasMore = false;
  bool _loadingMore = false;
  Timer? _pollTimer;
  StreamSubscription<RealtimeEvent>? _realtimeSub;

  @override
  void initState() {
    super.initState();
    _loading = _load();
    _pollTimer = Timer.periodic(const Duration(seconds: 15), (_) => _load());
    _realtimeSub = RealtimeClient.instance.events.listen((event) {
      if (event.type == 'notification') _load();
    });
  }

  @override
  void dispose() {
    _pollTimer?.cancel();
    _realtimeSub?.cancel();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final deliveries = await ApiClient.instance.myDeliveries(
        page: 1,
        limit: _pageSize,
        activeOnly: true,
      );
      if (!mounted) return;
      setState(() {
        _deliveries = deliveries;
        _page = 1;
        _hasMore = deliveries.length >= _pageSize;
        _error = null;
      });
    } catch (error) {
      if (mounted) setState(() => _error = friendlyError(error));
    } finally {
      if (mounted) setState(() => _initialLoading = false);
    }
  }

  Future<void> _loadMore() async {
    if (_loadingMore || !_hasMore) return;
    setState(() => _loadingMore = true);
    try {
      final nextPage = _page + 1;
      final more = await ApiClient.instance.myDeliveries(
        page: nextPage,
        limit: _pageSize,
        activeOnly: true,
      );
      if (!mounted) return;
      setState(() {
        final existing = _deliveries.map((delivery) => delivery.id).toSet();
        _deliveries = [
          ..._deliveries,
          ...more.where((delivery) => !existing.contains(delivery.id)),
        ];
        _page = nextPage;
        _hasMore = more.length >= _pageSize;
      });
    } catch (error) {
      _showMessage(friendlyError(error), error: true);
    } finally {
      if (mounted) setState(() => _loadingMore = false);
    }
  }

  void _showMessage(String message, {bool error = false}) {
    if (!mounted) return;
    final messenger = ScaffoldMessenger.of(context);
    messenger.hideCurrentSnackBar();
    messenger.showSnackBar(
      SnackBar(
        content: Text(message),
        backgroundColor: error ? AppColors.rose : null,
      ),
    );
  }

  Future<void> _advance(DeliveryModel delivery) async {
    if (_pending.contains(delivery.id)) return;
    final isPickup = delivery.isPickup;
    final starting = delivery.status == 'ASSIGNED' || delivery.status == 'PENDING';
    final status = starting ? 'IN_PROGRESS' : 'COMPLETED';
    final label = isPickup
        ? (starting ? AppStrings.of(context).t('Start pickup', 'መሰብሰብ ጀምር') : AppStrings.of(context).t('Hand over at center', 'ለማጽጃ ማዕከል አስረክብ'))
        : (starting ? AppStrings.of(context).t('Start return delivery', 'የመልስ ማድረስ ጀምር') : AppStrings.of(context).t('Confirm delivery', 'ማድረስ አረጋግጥ'));
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text('$label?'),
        content: Text(
          delivery.order?.bookingCode ?? AppStrings.of(context).t('Order ${delivery.orderId}', 'ትዕዛዝ ${delivery.orderId}'),
          style: const TextStyle(fontSize: 13),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: Text(AppStrings.of(context).t('Not yet', 'ገና አይደለም')),
          ),
          FilledButton(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: Text(AppStrings.of(context).t('Confirm', 'አረጋግጥ')),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    final s = AppStrings.of(context);
    final notes = isPickup
        ? (starting ? s.t('Pickup started', 'መሰብሰብ ተጀምሯል') : s.t('Shoes handed over to cleaning center', 'ጫማዎች ለጽዳት ማዕከል ተረክበዋል'))
        : (starting ? s.t('Return delivery started', 'የመልስ ማድረስ ተጀምሯል') : s.t('Delivered to customer', 'ለደንበኛ ተደርሷል'));
    final successMessage = s.t('$label confirmed', '$label ተረጋግጧል');
    setState(() => _pending.add(delivery.id));
    try {
      await ApiClient.instance.updateDeliveryStatus(
        delivery.id,
        status,
        notes: notes,
      );
      if (!mounted) return;
      await _load();
      _showMessage(successMessage);
    } catch (error) {
      _showMessage(friendlyError(error), error: true);
    } finally {
      if (mounted) setState(() => _pending.remove(delivery.id));
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = ApiClient.instance.user;
    final now = DateTime.now();
    final active = _deliveries.where((item) {
      if (item.status == 'COMPLETED') {
        final completedAt = item.completedAt;
        return completedAt != null && now.difference(completedAt).inMinutes < 15;
      }
      return !item.isDone;
    }).toList();
    final role = AppRole.delivery;
    final liveOrders = active.take(3).map(
      (item) => LiveOrderItem(
        orderId: item.orderId,
        code: item.order?.bookingCode ?? AppStrings.of(context).t('Order ${item.orderId}', 'ትዕዛዝ ${item.orderId}'),
        status: item.status,
        detail: [
          item.isPickup ? AppStrings.of(context).t('Pickup', 'መሰብሰብ') : AppStrings.of(context).t('Return delivery', 'የመመለሻ ማድረስ'),
          item.customerName,
          item.location,
        ].where((value) => value.isNotEmpty).join(' · '),
        amount: item.order?.totalAmount,
        currency: item.order?.currency ?? 'ETB',
      ),
    ).toList();

    return Scaffold(
      body: RefreshIndicator(
        onRefresh: () => refreshWithFeedback(context, _load),
        child: CustomScrollView(
          slivers: [
            SliverAppBar(
              expandedHeight: 170,
              floating: false,
              pinned: false,
              actions: const [
                Padding(
                  padding: EdgeInsets.only(right: 14),
                  child: ConnectionIndicator(onDark: true),
                ),
              ],
              flexibleSpace: Container(
                decoration: const BoxDecoration(
                  gradient: LinearGradient(
                    colors: [AppColors.navy, Color(0xFF173A5E)],
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                  ),
                ),
                child: SafeArea(
                  child: Padding(
                    padding: const EdgeInsets.fromLTRB(20, 16, 20, 22),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisAlignment: MainAxisAlignment.end,
                      children: [
                        Text('${greeting()}, ${user?.firstName ?? AppStrings.of(context).t('partner','አጋር')}',
                            style: const TextStyle(color: Color(0xFFB9C5DA), fontSize: 12)),
                        const SizedBox(height: 6),
                        Text(AppStrings.of(context).t('Your delivery overview', 'የእርስዎ የማድረስ አጠቃላይ እይታ'),
                            style: const TextStyle(color: Colors.white, fontSize: 22, fontWeight: FontWeight.w800)),
                        const SizedBox(height: 4),
                        if (_initialLoading)
                          const SkeletonLine(width: 150)
                        else
                          Text(AppStrings.of(context).t('${active.length} active task(s)', '${active.length} ንቁ ስራ(ዎች)'),
                              style: const TextStyle(color: Color(0xFFB9C5DA), fontSize: 11)),
                      ],
                    ),
                  ),
                ),
              ),
            ),
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.fromLTRB(18, 18, 18, 30),
                child: FutureBuilder<void>(
                  future: _loading,
                  builder: (context, snapshot) {
                    final loading = snapshot.connectionState == ConnectionState.waiting &&
                        _deliveries.isEmpty;
                    return Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        if (_error != null)
                          InlineError(
                            message: _error!,
                            onRetry: () => setState(() => _loading = _load()),
                          ),
                        LiveOrderCard(
                          title: AppRole.liveTitle(role),
                          subtitle: AppRole.liveSubtitle(role),
                          items: liveOrders,
                          loading: loading,
                          onTap: (orderId) => Navigator.of(context).push(
                            MaterialPageRoute(
                              builder: (_) => OrderDetailScreen(orderId: orderId),
                            ),
                          ),
                        ),
                        SectionHeader(title: AppStrings.of(context).t('Active tasks', 'ንቁ ስራዎች')),
                        const SizedBox(height: 10),
                        if (loading)
                          const _DeliverySkeleton()
                        else if (active.isEmpty)
                          const _EmptyCard(text: 'No active pickups or returns right now. Completed tasks are in History.')
                        else
                          for (final delivery in active)
                            _DeliveryCard(
                              delivery: delivery,
                              busy: _pending.contains(delivery.id),
                              onAdvance: () => _advance(delivery),
                            ),
                        if (!loading && _hasMore && active.isNotEmpty)
                          LoadMoreButton(
                            loading: _loadingMore,
                            onPressed: _loadMore,
                            label: AppStrings.of(context).t('Load more tasks', 'ተጨማሪ ስራዎች አሳይ'),
                          ),
                      ],
                    );
                  },
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _DeliveryCard extends StatelessWidget {
  final DeliveryModel delivery;
  final bool busy;
  final VoidCallback? onAdvance;

  const _DeliveryCard({
    required this.delivery,
    required this.busy,
    required this.onAdvance,
  });

  @override
  Widget build(BuildContext context) {
    final starting = delivery.status == 'ASSIGNED' || delivery.status == 'PENDING';
    final isPickup = delivery.isPickup;
    final actionLabel = isPickup
        ? (starting ? 'Start pickup' : 'Hand over at center')
        : (starting ? 'Start delivery' : 'Confirm delivery');
    return GlassCard(
      margin: const EdgeInsets.only(bottom: 12),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(isPickup ? Icons.local_shipping_rounded : Icons.delivery_dining_rounded,
                    color: isPickup ? AppColors.primary : AppColors.teal),
                const SizedBox(width: 8),
                Text(
                  isPickup ? 'Pickup' : 'Return delivery',
                  style: const TextStyle(fontWeight: FontWeight.w800),
                ),
                const Spacer(),
                StatusPill(status: delivery.status),
              ],
            ),
            const SizedBox(height: 12),
            Text(
              delivery.order?.bookingCode ?? 'Order ${delivery.orderId}',
              style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15),
            ),
            const SizedBox(height: 12),
            _DeliveryCustomerDetails(delivery: delivery),
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: () => Navigator.of(context).push(
                      MaterialPageRoute(
                        builder: (_) => OrderDetailScreen(orderId: delivery.orderId),
                      ),
                    ),
                    child: Text(AppStrings.of(context).t('Details', 'ዝርዝሮች')),
                  ),
                ),
                if (onAdvance != null) ...[
                  const SizedBox(width: 10),
                  Expanded(
                    child: FilledButton(
                      onPressed: busy ? null : onAdvance,
                      child: busy
                          ? const SizedBox(
                              height: 18,
                              width: 18,
                              child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                            )
                          : Text(actionLabel),
                    ),
                  ),
                ],
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _DeliveryCustomerDetails extends StatelessWidget {
  final DeliveryModel delivery;

  const _DeliveryCustomerDetails({required this.delivery});

  @override
  Widget build(BuildContext context) {
    final name = delivery.customerName;
    final address = delivery.location;
    final phone = delivery.customerPhone;
    if (name.isEmpty && address.isEmpty && phone.isEmpty) {
      return const SizedBox.shrink();
    }

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Theme.of(context).colorScheme.onSurface.withValues(alpha: 0.04),
        borderRadius: BorderRadius.circular(14),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Icon(Icons.person_outline_rounded, size: 18, color: AppColors.primary),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  name.isEmpty ? 'Customer' : name,
                  style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13),
                ),
              ),
            ],
          ),
          if (address.isNotEmpty) ...[
            const SizedBox(height: 8),
            _DeliveryInfoRow(
              icon: Icons.location_on_outlined,
              text: address,
            ),
          ],
          if (phone.isNotEmpty) ...[
            const SizedBox(height: 4),
            Row(
              children: [
                const Icon(Icons.phone_outlined, size: 18, color: AppColors.muted),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    phone,
                    style: const TextStyle(color: AppColors.muted, fontSize: 12),
                  ),
                ),
                TextButton.icon(
                  onPressed: () => callPhoneNumber(context, phone),
                  icon: const Icon(Icons.call_rounded, size: 16),
                  label: Text(AppStrings.of(context).t('Call', 'ደውል')),
                  style: TextButton.styleFrom(
                    minimumSize: const Size(0, 32),
                    padding: const EdgeInsets.symmetric(horizontal: 10),
                    tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                  ),
                ),
              ],
            ),
          ],
        ],
      ),
    );
  }
}

class _DeliveryInfoRow extends StatelessWidget {
  final IconData icon;
  final String text;

  const _DeliveryInfoRow({required this.icon, required this.text});

  @override
  Widget build(BuildContext context) => Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 18, color: AppColors.muted),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              text,
              style: const TextStyle(color: AppColors.muted, fontSize: 12, height: 1.35),
            ),
          ),
        ],
      );
}

class _EmptyCard extends StatelessWidget {
  final String text;

  const _EmptyCard({required this.text});

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 12),
        child: GlassCard(
          child: Padding(
            padding: const EdgeInsets.all(22),
            child: Text(text,
                textAlign: TextAlign.center,
                style: const TextStyle(color: AppColors.muted, fontSize: 12)),
          ),
        ),
      );
}

class _DeliverySkeleton extends StatelessWidget {
  const _DeliverySkeleton();

  @override
  Widget build(BuildContext context) => const SkeletonCard(
        margin: EdgeInsets.only(bottom: 12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                SkeletonBox(width: 18, height: 18, radius: 6),
                SizedBox(width: 10),
                SkeletonLine(width: 90),
                Spacer(),
                SkeletonBox(width: 76, height: 24, radius: 999),
              ],
            ),
            SizedBox(height: 14),
            SkeletonLine(width: 140),
            SizedBox(height: 8),
            SkeletonLine(width: 180),
            SizedBox(height: 16),
            Row(
              children: [
                Expanded(child: SkeletonBox(height: 40, radius: 12)),
                SizedBox(width: 10),
                Expanded(child: SkeletonBox(height: 40, radius: 12)),
              ],
            ),
          ],
        ),
      );
}
