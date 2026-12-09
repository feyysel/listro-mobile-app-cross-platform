import 'dart:async';

import 'package:flutter/material.dart';

import '../api.dart';
import '../models.dart';
import '../realtime.dart';
import '../roles.dart';
import '../theme.dart';
import '../widgets.dart';
import 'order_detail_screen.dart';

class HistoryScreen extends StatefulWidget {
  const HistoryScreen({super.key});

  @override
  State<HistoryScreen> createState() => _HistoryScreenState();
}

class _HistoryScreenState extends State<HistoryScreen> {
  late Future<void> _loading;
  final _searchController = TextEditingController();
  Timer? _searchTimer;
  Timer? _pollTimer;
  StreamSubscription<RealtimeEvent>? _realtimeSub;
  List<OrderModel> _orders = [];
  List<_DeliveryHistoryEntry> _deliveryEntries = [];
  String? _error;
  bool _searching = false;

  bool get _isDelivery => (ApiClient.instance.user?.role ?? AppRole.customer) == AppRole.delivery;

  @override
  void initState() {
    super.initState();
    _searchController.addListener(_onSearchChanged);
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
    _searchTimer?.cancel();
    _searchController.removeListener(_onSearchChanged);
    _searchController.dispose();
    super.dispose();
  }

  void _onSearchChanged() {
    if (!mounted) return;
    setState(() => _searching = true);
    _searchTimer?.cancel();
    _searchTimer = Timer(const Duration(milliseconds: 350), () {
      if (!mounted) return;
      setState(() => _loading = _load());
    });
  }

  Future<void> _load() async {
    try {
      if (_isDelivery) {
        final deliveries = await ApiClient.instance.myDeliveries();
        final q = _searchController.text.trim().toLowerCase();
        final completed = deliveries.where((d) => d.isDone).toList();
        final byOrder = <String, List<DeliveryModel>>{};
        for (final d in completed) {
          byOrder.putIfAbsent(d.orderId, () => <DeliveryModel>[]).add(d);
        }
        final entries = <_DeliveryHistoryEntry>[];
        for (final group in byOrder.values) {
          final hasPickup = group.any((d) => d.isPickup);
          final hasReturn = group.any((d) => !d.isPickup);
          final order = group.first.order;
          final fullyCompletedByMe = hasPickup && hasReturn && (order?.status == 'DELIVERED');
          if (fullyCompletedByMe) {
            entries.add(_DeliveryHistoryEntry.order(group.first));
          } else {
            for (final d in group) {
              entries.add(_DeliveryHistoryEntry.task(d));
            }
          }
        }
        final filtered = entries.where((e) {
          if (q.isEmpty) return true;
          final hay = '${e.bookingCode} ${e.title} ${e.orderId} ${e.subtitle}'.toLowerCase();
          return hay.contains(q);
        }).toList();
        if (!mounted) return;
        setState(() {
          _deliveryEntries = filtered;
          _orders = const [];
          _error = null;
          _searching = false;
        });
      } else {
        final orders = await ApiClient.instance.orders(
          search: _searchController.text,
          status: 'DELIVERED',
          includePayments: true,
        );
        if (!mounted) return;
        setState(() {
          _orders = orders;
          _deliveryEntries = const [];
          _error = null;
          _searching = false;
        });
      }
    } catch (error) {
      if (mounted) {
        setState(() {
          _error = friendlyError(error);
          _searching = false;
        });
      }
    }
  }

  double _paid(OrderModel order) => order.payments
      .where((payment) => payment.isCompleted)
      .fold(0.0, (sum, payment) => sum + payment.amount);

  @override
  Widget build(BuildContext context) {
    final isDelivery = _isDelivery;
    return Scaffold(
      appBar: AppBar(
        title: Text(isDelivery ? 'Task history' : 'Order history'),
        actions: const [
          Padding(
            padding: EdgeInsets.only(right: 12),
            child: ConnectionIndicator(),
          ),
        ],
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(18, 12, 18, 8),
            child: TextField(
              controller: _searchController,
              decoration: InputDecoration(
                hintText: isDelivery ? 'Search completed tasks' : 'Search completed orders',
                prefixIcon: const Icon(Icons.search_rounded, size: 20),
                suffixIcon: _searchController.text.isEmpty
                    ? null
                    : IconButton(
                        onPressed: _searchController.clear,
                        icon: const Icon(Icons.close_rounded, size: 18),
                      ),
              ),
            ),
          ),
          Expanded(
            child: RefreshIndicator(
              onRefresh: () => refreshWithFeedback(context, _load),
              child: FutureBuilder<void>(
                future: _loading,
                builder: (context, snapshot) {
                  final loading = snapshot.connectionState == ConnectionState.waiting &&
                      _orders.isEmpty &&
                      _deliveryEntries.isEmpty;
                  final empty = isDelivery ? _deliveryEntries.isEmpty : _orders.isEmpty;
                  return ListView(
                    padding: const EdgeInsets.fromLTRB(18, 8, 18, 28),
                    children: [
                      if (_error != null)
                        InlineError(
                          message: _error!,
                          onRetry: () => setState(() => _loading = _load()),
                        ),
                      if (loading || _searching)
                        for (var index = 0; index < 4; index++)
                          const Padding(
                            padding: EdgeInsets.only(bottom: 12),
                            child: _HistorySkeleton(),
                          ),
                      if (!loading && !_searching && empty)
                        Card(
                          child: Padding(
                            padding: const EdgeInsets.all(28),
                            child: Column(
                              children: [
                                const Icon(Icons.history_rounded, size: 42, color: AppColors.primary),
                                const SizedBox(height: 12),
                                Text(
                                  isDelivery ? 'No completed tasks yet' : 'No completed orders yet',
                                  style: const TextStyle(fontWeight: FontWeight.w800),
                                ),
                                const SizedBox(height: 6),
                                Text(
                                  isDelivery
                                      ? 'Completed pickups and return deliveries will appear here.'
                                      : 'Delivered orders will appear here with their payments.',
                                  textAlign: TextAlign.center,
                                  style: const TextStyle(color: AppColors.muted, fontSize: 12),
                                ),
                              ],
                            ),
                          ),
                        ),
                      if (!loading && !_searching && isDelivery)
                        for (final entry in _deliveryEntries)
                          Padding(
                            padding: const EdgeInsets.only(bottom: 12),
                            child: Card(
                              child: ListTile(
                                leading: Icon(entry.icon, color: AppColors.green),
                                title: Row(
                                  children: [
                                    Expanded(
                                      child: Text(entry.bookingCode,
                                          style: const TextStyle(fontWeight: FontWeight.w800)),
                                    ),
                                    StatusPill(status: entry.status),
                                  ],
                                ),
                                subtitle: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    const SizedBox(height: 4),
                                    Text(entry.title),
                                    const SizedBox(height: 4),
                                    Text(
                                      entry.subtitle,
                                      style: const TextStyle(color: AppColors.muted, fontSize: 11),
                                    ),
                                  ],
                                ),
                                onTap: () {
                                  Navigator.of(context).push(
                                    MaterialPageRoute<void>(
                                      builder: (_) => OrderDetailScreen(orderId: entry.orderId),
                                    ),
                                  );
                                },
                              ),
                            ),
                          ),
                      if (!loading && !_searching && !isDelivery)
                        for (final order in _orders)
                          Padding(
                            padding: const EdgeInsets.only(bottom: 12),
                            child: Card(
                              child: ListTile(
                                leading: const Icon(Icons.check_circle_outline_rounded, color: AppColors.green),
                                title: Row(
                                  children: [
                                    Expanded(
                                      child: Text(order.bookingCode,
                                          style: const TextStyle(fontWeight: FontWeight.w800)),
                                    ),
                                    StatusPill(status: order.status),
                                  ],
                                ),
                                subtitle: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    const SizedBox(height: 4),
                                    Text(order.customerName.isEmpty
                                        ? '${order.itemCount} item(s)'
                                        : '${order.customerName} · ${order.itemCount} item(s)'),
                                    const SizedBox(height: 4),
                                    Text(
                                      '${money(_paid(order), currency: order.currency)} paid · '
                                      '${order.payments.where((payment) => payment.isCompleted).length}/'
                                      '${order.payments.length} payments · '
                                      '${shortDate(order.completedAt ?? order.placedAt)}',
                                      style: const TextStyle(color: AppColors.muted, fontSize: 11),
                                    ),
                                  ],
                                ),
                                onTap: () {
                                  Navigator.of(context).push(
                                    MaterialPageRoute<void>(
                                      builder: (_) => OrderDetailScreen(orderId: order.id),
                                    ),
                                  );
                                },
                              ),
                            ),
                          ),
                    ],
                  );
                },
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _DeliveryHistoryEntry {
  final String orderId;
  final String bookingCode;
  final String title;
  final String subtitle;
  final String status;
  final IconData icon;

  const _DeliveryHistoryEntry({
    required this.orderId,
    required this.bookingCode,
    required this.title,
    required this.subtitle,
    required this.status,
    required this.icon,
  });

  factory _DeliveryHistoryEntry.task(DeliveryModel delivery) {
    final isPickup = delivery.isPickup;
    final customer = delivery.order?.customerName ?? '';
    return _DeliveryHistoryEntry(
      orderId: delivery.orderId,
      bookingCode: delivery.order?.bookingCode ?? 'Order ${delivery.orderId}',
      title: isPickup
          ? (customer.isEmpty ? 'Pickup completed' : 'Pickup completed · $customer')
          : (customer.isEmpty ? 'Return delivery completed' : 'Return delivery completed · $customer'),
      subtitle: delivery.location.isEmpty ? 'Completed task' : delivery.location,
      status: delivery.status,
      icon: isPickup ? Icons.local_shipping_rounded : Icons.delivery_dining_rounded,
    );
  }

  factory _DeliveryHistoryEntry.order(DeliveryModel delivery) {
    final customer = delivery.order?.customerName ?? '';
    return _DeliveryHistoryEntry(
      orderId: delivery.orderId,
      bookingCode: delivery.order?.bookingCode ?? 'Order ${delivery.orderId}',
      title: customer.isEmpty ? 'Pickup & delivery completed' : 'Pickup & delivery completed · $customer',
      subtitle: 'Completed order',
      status: 'DELIVERED',
      icon: Icons.check_circle_outline_rounded,
    );
  }
}

class _HistorySkeleton extends StatelessWidget {
  const _HistorySkeleton();

  @override
  Widget build(BuildContext context) {
    return const SkeletonCard(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              SkeletonLine(width: 120),
              Spacer(),
              SkeletonBox(width: 76, height: 24, radius: 999),
            ],
          ),
          SizedBox(height: 10),
          SkeletonLine(width: 160),
          SizedBox(height: 8),
          SkeletonLine(width: 220),
        ],
      ),
    );
  }
}

