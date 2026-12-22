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
  List<DeliveryModel> _deliveries = [];
  List<_DeliveryHistoryEntry> _deliveryEntries = [];
  DateTime? _from;
  DateTime? _to;
  String _orderStatus = 'DELIVERED';
  String _deliveryStatus = 'COMPLETED';
  String? _error;
  bool _searching = false;
  static const int _pageSize = 10;
  int _page = 0;
  bool _hasMore = false;
  bool _loadingMore = false;

  bool get _isDelivery => (ApiClient.instance.user?.role ?? AppRole.customer) == AppRole.delivery;

  String get _status => _isDelivery ? _deliveryStatus : _orderStatus;

  List<String> get _statusOptions => _isDelivery
      ? const ['COMPLETED', 'IN_PROGRESS', 'ASSIGNED', 'PENDING', 'ALL']
      : const ['DELIVERED', 'CANCELLED', 'REJECTED', 'ALL'];

  bool get _filtersActive =>
      _from != null || _to != null || (_isDelivery ? _deliveryStatus != 'COMPLETED' : _orderStatus != 'DELIVERED');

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

  String? _fromIso() {
    final value = _from;
    if (value == null) return null;
    return DateTime(value.year, value.month, value.day).toIso8601String();
  }

  String? _toIso() {
    final value = _to;
    if (value == null) return null;
    return DateTime(value.year, value.month, value.day, 23, 59, 59, 999).toIso8601String();
  }

  List<_DeliveryHistoryEntry> _buildDeliveryEntries() {
    final q = _searchController.text.trim().toLowerCase();
    final entries = <_DeliveryHistoryEntry>[];
    final completedGroups = <String, List<DeliveryModel>>{};
    for (final delivery in _deliveries) {
      if (delivery.isDone) {
        completedGroups.putIfAbsent(delivery.orderId, () => <DeliveryModel>[]).add(delivery);
      } else {
        entries.add(_DeliveryHistoryEntry.task(delivery));
      }
    }
    for (final group in completedGroups.values) {
      final hasPickup = group.any((delivery) => delivery.isPickup);
      final hasReturn = group.any((delivery) => !delivery.isPickup);
      final order = group.first.order;
      final fullyCompletedByMe = hasPickup && hasReturn && order?.status == 'DELIVERED';
      if (fullyCompletedByMe) {
        entries.add(_DeliveryHistoryEntry.order(group.first));
      } else {
        for (final delivery in group) {
          entries.add(_DeliveryHistoryEntry.task(delivery));
        }
      }
    }
    if (q.isEmpty) return entries;
    return entries.where((entry) {
      final hay = '${entry.bookingCode} ${entry.title} ${entry.orderId} ${entry.subtitle}'.toLowerCase();
      return hay.contains(q);
    }).toList();
  }

  Future<void> _load() async {
    try {
      if (_isDelivery) {
        final deliveries = await ApiClient.instance.myDeliveries(
          page: 1,
          limit: _pageSize,
          status: _deliveryStatus == 'ALL' ? null : _deliveryStatus,
          from: _fromIso(),
          to: _toIso(),
        );
        if (!mounted) return;
        setState(() {
          _deliveries = deliveries;
          _orders = const [];
          _deliveryEntries = _buildDeliveryEntries();
          _page = 1;
          _hasMore = deliveries.length >= _pageSize;
          _error = null;
          _searching = false;
        });
      } else {
        final orders = await ApiClient.instance.orders(
          search: _searchController.text,
          status: _orderStatus == 'ALL' ? null : _orderStatus,
          historyOnly: true,
          includePayments: true,
          page: 1,
          limit: _pageSize,
          from: _fromIso(),
          to: _toIso(),
        );
        if (!mounted) return;
        setState(() {
          _orders = orders;
          _deliveries = const [];
          _deliveryEntries = const [];
          _page = 1;
          _hasMore = orders.length >= _pageSize;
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

  Future<void> _loadMore() async {
    if (_loadingMore || !_hasMore) return;
    setState(() => _loadingMore = true);
    try {
      final nextPage = _page + 1;
      if (_isDelivery) {
        final more = await ApiClient.instance.myDeliveries(
          page: nextPage,
          limit: _pageSize,
          status: _deliveryStatus == 'ALL' ? null : _deliveryStatus,
          from: _fromIso(),
          to: _toIso(),
        );
        if (!mounted) return;
        setState(() {
          final existing = _deliveries.map((delivery) => delivery.id).toSet();
          _deliveries = [
            ..._deliveries,
            ...more.where((delivery) => !existing.contains(delivery.id)),
          ];
          _deliveryEntries = _buildDeliveryEntries();
          _page = nextPage;
          _hasMore = more.length >= _pageSize;
        });
      } else {
        final more = await ApiClient.instance.orders(
          search: _searchController.text,
          status: _orderStatus == 'ALL' ? null : _orderStatus,
          historyOnly: true,
          includePayments: true,
          page: nextPage,
          limit: _pageSize,
          from: _fromIso(),
          to: _toIso(),
        );
        if (!mounted) return;
        setState(() {
          final existing = _orders.map((order) => order.id).toSet();
          _orders = [
            ..._orders,
            ...more.where((order) => !existing.contains(order.id)),
          ];
          _page = nextPage;
          _hasMore = more.length >= _pageSize;
        });
      }
    } catch (error) {
      if (mounted) setState(() => _error = friendlyError(error));
    } finally {
      if (mounted) setState(() => _loadingMore = false);
    }
  }

  void _reload() {
    setState(() {
      _searching = true;
      _loading = _load();
    });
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

  Future<void> _pickDate({required bool isFrom}) async {
    final now = DateTime.now();
    final initial = (isFrom ? _from : _to) ?? now;
    final picked = await showDatePicker(
      context: context,
      initialDate: initial.isAfter(now) ? now : initial,
      firstDate: DateTime(2020),
      lastDate: DateTime(now.year + 1),
    );
    if (picked == null || !mounted) return;
    setState(() {
      if (isFrom) {
        _from = picked;
      } else {
        _to = picked;
      }
    });
    _reload();
  }

  void _clearDates() {
    setState(() {
      _from = null;
      _to = null;
    });
    _reload();
  }

  void _setStatus(String? value) {
    if (value == null) return;
    setState(() {
      if (_isDelivery) {
        _deliveryStatus = value;
      } else {
        _orderStatus = value;
      }
    });
    _reload();
  }

  void _resetFilters() {
    setState(() {
      _from = null;
      _to = null;
      _orderStatus = 'DELIVERED';
      _deliveryStatus = 'COMPLETED';
    });
    _reload();
  }

  double _paid(OrderModel order) => order.payments
      .where((payment) => payment.isCompleted)
      .fold(0.0, (sum, payment) => sum + payment.amount);

  @override
  Widget build(BuildContext context) {
    final isDelivery = _isDelivery;
    final role = ApiClient.instance.user?.role ?? AppRole.customer;
    final canViewDetail = role == AppRole.admin || role == AppRole.manager || role == AppRole.customer;
    return Scaffold(
      appBar: AppBar(
        title: Text(isDelivery ? AppStrings.of(context).t('Task history', 'የስራ ታሪክ') : AppStrings.of(context).t('Order history', 'የትዕዛዝ ታሪክ')),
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
            child: Column(
              children: [
                TextField(
                  controller: _searchController,
                  decoration: InputDecoration(
                    hintText: isDelivery ? AppStrings.of(context).t('Search completed tasks', 'የተጠናቀቁ ስራዎችን ፈልግ') : AppStrings.of(context).t('Search orders or customers', 'ትዕዛዞችን ወይም ደንበኞችን ፈልግ'),
                    prefixIcon: const Icon(Icons.search_rounded, size: 20),
                    suffixIcon: _searchController.text.isEmpty
                        ? null
                        : IconButton(
                            onPressed: _searchController.clear,
                            icon: const Icon(Icons.close_rounded, size: 18),
                          ),
                  ),
                ),
                const SizedBox(height: 10),
                Row(
                  children: [
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: () => _pickDate(isFrom: true),
                        icon: const Icon(Icons.event_rounded, size: 16),
                        label: Text(
                          _from == null ? AppStrings.of(context).t('From date', 'ከ ቀን') : formatAppDate(_from!, pattern: 'd MMM yyyy'),
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: OutlinedButton.icon(
                        onPressed: () => _pickDate(isFrom: false),
                        icon: const Icon(Icons.event_available_rounded, size: 16),
                        label: Text(
                          _to == null ? AppStrings.of(context).t('To date', 'እስከ ቀን') : formatAppDate(_to!, pattern: 'd MMM yyyy'),
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                    ),
                    if (_from != null || _to != null)
                      IconButton(
                        tooltip: AppStrings.of(context).t('Clear dates', 'ቀኖችን አጽዳ'),
                        onPressed: _clearDates,
                        icon: const Icon(Icons.close_rounded, size: 18),
                      ),
                  ],
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(
                      child: DropdownButtonFormField<String>(
                        key: ValueKey('history-status-$_status'),
                        initialValue: _status,
                        isExpanded: true,
                        decoration: InputDecoration(
                          labelText: AppStrings.of(context).t('Status', 'ሁኔታ'),
                          contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                        ),
                        items: [
                          for (final option in _statusOptions)
                            DropdownMenuItem(
                              value: option,
                              child: Text(
                                option == 'ALL' ? AppStrings.of(context).t('All history statuses', 'ሁሉም የታሪክ ሁኔታዎች') : AppStrings.of(context).statusLabel(option),
                              ),
                            ),
                        ],
                        onChanged: _setStatus,
                      ),
                    ),
                    if (_filtersActive) ...[
                      const SizedBox(width: 8),
                      TextButton(onPressed: _resetFilters, child: Text(AppStrings.of(context).t('Reset', 'ዳግም አስጀምር'))),
                    ],
                  ],
                ),
              ],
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
                  final hasLoadedItems = isDelivery ? _deliveryEntries.isNotEmpty : _orders.isNotEmpty;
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
                        GlassCard(
                          child: Padding(
                            padding: const EdgeInsets.all(28),
                            child: Column(
                              children: [
                                const Icon(Icons.history_rounded, size: 42, color: AppColors.primary),
                                const SizedBox(height: 12),
                                Text(
                                  _filtersActive || _searchController.text.trim().isNotEmpty
                                      ? AppStrings.of(context).t('No matching history', 'የሚዛመድ ታሪክ የለም')
                                      : (isDelivery ? AppStrings.of(context).t('No completed tasks yet', 'ገና የተጠናቀቀ ስራ የለም') : AppStrings.of(context).t('No completed orders yet', 'ገና የተጠናቀቀ ትዕዛዝ የለም')),
                                  style: const TextStyle(fontWeight: FontWeight.w800),
                                ),
                                const SizedBox(height: 6),
                                Text(
                                  _filtersActive || _searchController.text.trim().isNotEmpty
                                      ? AppStrings.of(context).t('Try a different date range, status, or search.', 'የተለየ የቀን ክልል፣ ሁኔታ ወይም ፍለጋ ይሞክሩ።')
                                      : (isDelivery
                                          ? AppStrings.of(context).t('Completed pickups and return deliveries will appear here.', 'የተጠናቀቁ መሰብሰቦች እና መመለሶች እዚህ ይታያሉ።')
                                          : AppStrings.of(context).t('Delivered orders will appear here with their payments.', 'የደረሱ ትዕዛዞች ከክፍያዎቻቸው ጋር እዚህ ይታያሉ።')),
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
                            child: GlassCard(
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
                                onTap: canViewDetail
                                    ? () {
                                        Navigator.of(context).push(
                                          MaterialPageRoute<void>(
                                            builder: (_) => OrderDetailScreen(orderId: entry.orderId),
                                          ),
                                        );
                                      }
                                    : null,
                              ),
                            ),
                          ),
                      if (!loading && !_searching && !isDelivery)
                        for (final order in _orders)
                          Padding(
                            padding: const EdgeInsets.only(bottom: 12),
                            child: GlassCard(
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
                                        : '${order.customerName} - ${order.itemCount} item(s)'),
                                    const SizedBox(height: 4),
                                    Text(
                                      '${money(_paid(order), currency: order.currency)} paid - '
                                      '${order.payments.where((payment) => payment.isCompleted).length}/'
                                      '${order.payments.length} payments - '
                                      '${shortDate(order.completedAt ?? order.placedAt)}',
                                      style: const TextStyle(color: AppColors.muted, fontSize: 11),
                                    ),
                                    Builder(builder: (context) {
                                      final s = AppStrings.of(context);
                                      final pickup = order.deliveries.where((d) => d.isPickup).firstOrNull;
                                      final ret = order.deliveries.where((d) => d.isReturn).firstOrNull;
                                      final pickupName = (pickup?.employeeName.isNotEmpty ?? false) ? pickup!.employeeName : s.t('Not assigned', 'ያልተመደበ');
                                      final returnName = (ret?.employeeName.isNotEmpty ?? false) ? ret!.employeeName : s.t('Not assigned', 'ያልተመደበ');
                                      return Padding(
                                        padding: const EdgeInsets.only(top: 4),
                                        child: Text(
                                          '${s.t('Picked up by', 'ወደ ማጽጃ የወሰደው')}: $pickupName • ${s.t('Returned by', 'ለደንበኛ የመለሰው')}: $returnName',
                                          style: const TextStyle(color: AppColors.muted, fontSize: 11),
                                        ),
                                      );
                                    }),
                                  ],
                                ),
                                onTap: canViewDetail
                                    ? () {
                                        Navigator.of(context).push(
                                          MaterialPageRoute<void>(
                                            builder: (_) => OrderDetailScreen(orderId: order.id),
                                          ),
                                        );
                                      }
                                    : null,
                              ),
                            ),
                          ),
                      if (!loading && !_searching && _hasMore && hasLoadedItems)
                        LoadMoreButton(
                          loading: _loadingMore,
                          onPressed: _loadMore,
                          label: isDelivery ? 'Load more tasks' : 'Load more orders',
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
    final completed = delivery.status == 'COMPLETED';
    final customer = delivery.customerName;
    final noun = isPickup ? 'Pickup' : 'Return delivery';
    final state = delivery.status.replaceAll('_', ' ').toLowerCase();
    return _DeliveryHistoryEntry(
      orderId: delivery.orderId,
      bookingCode: delivery.order?.bookingCode ?? 'Order ${delivery.orderId}',
      title: completed
          ? (customer.isEmpty ? '$noun completed' : '$noun completed - $customer')
          : (customer.isEmpty ? '$noun $state' : '$noun $state - $customer'),
      subtitle: delivery.location.isEmpty ? 'Task $state' : delivery.location,
      status: delivery.status,
      icon: isPickup ? Icons.local_shipping_rounded : Icons.delivery_dining_rounded,
    );
  }

  factory _DeliveryHistoryEntry.order(DeliveryModel delivery) {
    final customer = delivery.customerName;
    return _DeliveryHistoryEntry(
      orderId: delivery.orderId,
      bookingCode: delivery.order?.bookingCode ?? 'Order ${delivery.orderId}',
      title: customer.isEmpty ? 'Pickup & delivery completed' : 'Pickup & delivery completed - $customer',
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
