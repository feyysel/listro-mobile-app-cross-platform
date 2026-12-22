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

class ManagerHomeScreen extends StatefulWidget {
  const ManagerHomeScreen({super.key});

  @override
  State<ManagerHomeScreen> createState() => _ManagerHomeScreenState();
}

class _ManagerHomeScreenState extends State<ManagerHomeScreen> {
  late Future<void> _loading;
  static const int _pageSize = 10;
  List<OrderModel> _liveOrders = [];
  List<OrderModel> _placedOrders = [];
  List<OrderModel> _confirmedOrders = [];
  List<WashingTaskModel> _tasks = [];
  Map<String, int> _summary = const {};
  List<EmployeeModel> _deliveryEmployees = [];
  List<EmployeeModel> _operators = [];
  String? _selectedDeliveryId;
  String? _error;
  final Set<String> _pending = <String>{};
  bool _initialLoading = true;
  int _placedPage = 0;
  int _confirmedPage = 0;
  int _tasksPage = 0;
  bool _placedHasMore = false;
  bool _confirmedHasMore = false;
  bool _tasksHasMore = false;
  bool _loadingMorePlaced = false;
  bool _loadingMoreConfirmed = false;
  bool _loadingMoreTasks = false;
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
      final results = await Future.wait<dynamic>([
        ApiClient.instance.orders(liveOnly: true, limit: 3),
        ApiClient.instance.orders(status: 'PLACED', page: 1, limit: _pageSize),
        ApiClient.instance.orders(status: 'CONFIRMED', page: 1, limit: _pageSize),
        ApiClient.instance
            .centerTasks(unassigned: true, page: 1, limit: _pageSize)
            .catchError((_) => <WashingTaskModel>[]),
        ApiClient.instance.ordersSummary(),
        ApiClient.instance.employees(role: 'DELIVERY'),
        ApiClient.instance.employees(role: 'OPERATOR'),
      ]);
      if (!mounted) return;
      setState(() {
        _liveOrders = results[0] as List<OrderModel>;
        final placed = results[1] as List<OrderModel>;
        final confirmed = results[2] as List<OrderModel>;
        final tasks = results[3] as List<WashingTaskModel>;
        _placedOrders = placed;
        _confirmedOrders = confirmed;
        _tasks = tasks;
        _placedPage = 1;
        _confirmedPage = 1;
        _tasksPage = 1;
        _placedHasMore = placed.length >= _pageSize;
        _confirmedHasMore = confirmed.length >= _pageSize;
        _tasksHasMore = tasks.length >= _pageSize;
        _summary = results[4] as Map<String, int>;
        _deliveryEmployees = results[5] as List<EmployeeModel>;
        _operators = results[6] as List<EmployeeModel>;
        final selectedDeliveryId = _selectedDeliveryId;
        if (selectedDeliveryId == null ||
            !_deliveryEmployees.any((employee) => employee.id == selectedDeliveryId)) {
          _selectedDeliveryId =
              _deliveryEmployees.isEmpty ? null : _deliveryEmployees.first.id;
        }
        _error = null;
      });
    } catch (error) {
      if (mounted) setState(() => _error = friendlyError(error));
    } finally {
      if (mounted) setState(() => _initialLoading = false);
    }
  }

  Future<void> _loadMorePlaced() async {
    if (_loadingMorePlaced || !_placedHasMore) return;
    setState(() => _loadingMorePlaced = true);
    try {
      final nextPage = _placedPage + 1;
      final more = await ApiClient.instance.orders(
        status: 'PLACED',
        page: nextPage,
        limit: _pageSize,
      );
      if (!mounted) return;
      setState(() {
        final existing = _placedOrders.map((order) => order.id).toSet();
        _placedOrders = [
          ..._placedOrders,
          ...more.where((order) => !existing.contains(order.id)),
        ];
        _placedPage = nextPage;
        _placedHasMore = more.length >= _pageSize;
      });
    } catch (error) {
      _showMessage(friendlyError(error), error: true);
    } finally {
      if (mounted) setState(() => _loadingMorePlaced = false);
    }
  }

  Future<void> _loadMoreConfirmed() async {
    if (_loadingMoreConfirmed || !_confirmedHasMore) return;
    setState(() => _loadingMoreConfirmed = true);
    try {
      final nextPage = _confirmedPage + 1;
      final more = await ApiClient.instance.orders(
        status: 'CONFIRMED',
        page: nextPage,
        limit: _pageSize,
      );
      if (!mounted) return;
      setState(() {
        final existing = _confirmedOrders.map((order) => order.id).toSet();
        _confirmedOrders = [
          ..._confirmedOrders,
          ...more.where((order) => !existing.contains(order.id)),
        ];
        _confirmedPage = nextPage;
        _confirmedHasMore = more.length >= _pageSize;
      });
    } catch (error) {
      _showMessage(friendlyError(error), error: true);
    } finally {
      if (mounted) setState(() => _loadingMoreConfirmed = false);
    }
  }

  Future<void> _loadMoreTasks() async {
    if (_loadingMoreTasks || !_tasksHasMore) return;
    setState(() => _loadingMoreTasks = true);
    try {
      final nextPage = _tasksPage + 1;
      final more = await ApiClient.instance.centerTasks(
        unassigned: true,
        page: nextPage,
        limit: _pageSize,
      );
      if (!mounted) return;
      setState(() {
        final existing = _tasks.map((task) => task.id).toSet();
        _tasks = [
          ..._tasks,
          ...more.where((task) => !existing.contains(task.id)),
        ];
        _tasksPage = nextPage;
        _tasksHasMore = more.length >= _pageSize;
      });
    } catch (error) {
      _showMessage(friendlyError(error), error: true);
    } finally {
      if (mounted) setState(() => _loadingMoreTasks = false);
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

  Future<void> _run(Future<void> Function() action, String success, String key) async {
    if (_pending.contains(key)) return;
    setState(() => _pending.add(key));
    try {
      await action();
      await _load();
      _showMessage(success);
    } catch (error) {
      _showMessage(friendlyError(error), error: true);
    } finally {
      if (mounted) setState(() => _pending.remove(key));
    }
  }

  Future<void> _cancel(OrderModel order) async {
    final cancelMessage = AppStrings.of(context).t('Order cancelled', 'ትዕዛዙ ተሰርዟል');
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(AppStrings.of(context).t('Cancel this order?', 'ይህ ትዕዛዝ ይሰረዝ?')),
        content: Text(AppStrings.of(context).t('Order ${order.bookingCode} will be cancelled and the customer notified.', 'ትዕዛዝ ${order.bookingCode} ይሰረዛል እና ደንበኛው ያሳወቃል።')),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: Text(AppStrings.of(context).t('Keep order', 'ትዕዛዙን አቆይ')),
          ),
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: AppColors.rose),
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: Text(AppStrings.of(context).t('Cancel order', 'ትዕዛዝ ሰርዝ')),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    await _run(
      () => ApiClient.instance.cancelOrder(order.id, 'Cancelled by manager'),
      cancelMessage,
      'cancel:${order.id}',
    );
  }

  @override
  Widget build(BuildContext context) {
    final user = ApiClient.instance.user;
    final role = user?.role ?? AppRole.manager;
    final liveOrders = _liveOrders
        .where((order) => AppRole.liveStatuses(role).contains(order.status))
        .map(
          (order) => LiveOrderItem(
            orderId: order.id,
            code: order.bookingCode,
            status: order.status,
            detail: '${order.customerName} · ${order.itemCount} item(s)',
            placedAt: order.placedAt,
            amount: order.totalAmount,
            currency: order.currency,
          ),
        )
        .toList();
    final placed = _placedOrders;
    final confirmed = _confirmedOrders;
    final placedCount = _summary['PLACED'] ?? placed.length;
    final confirmedCount = _summary['CONFIRMED'] ?? confirmed.length;
    final unassignedTasks = _tasks;
    final selectedDelivery = _deliveryEmployees.isEmpty
        ? null
        : _deliveryEmployees.firstWhere(
            (employee) => employee.id == _selectedDeliveryId,
            orElse: () => _deliveryEmployees.first,
          );
    final operator = _operators.isEmpty ? null : _operators.first;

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
                    colors: [AppColors.navy, Color(0xFF3B2E6D)],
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
                        Text('${greeting()}, ${user?.firstName ?? AppStrings.of(context).t('manager','አስተዳዳሪ')}',
                            style: const TextStyle(color: Color(0xFFB9C5DA), fontSize: 12)),
                        const SizedBox(height: 6),
                        Text(AppStrings.of(context).t('Operations overview', 'የክወና አጠቃላይ እይታ'),
                            style: const TextStyle(color: Colors.white, fontSize: 22, fontWeight: FontWeight.w800)),
                        const SizedBox(height: 4),
                        if (_initialLoading)
                          const SkeletonLine(width: 170)
                        else
                          Text(
                            AppStrings.of(context).t(
                              '$placedCount to confirm ? $confirmedCount to dispatch',
                              '$placedCount ለማረጋገጥ · $confirmedCount ለመመደብ',
                            ),
                            style: const TextStyle(color: Color(0xFFB9C5DA), fontSize: 11),
                          ),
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
                        _placedOrders.isEmpty &&
                        _confirmedOrders.isEmpty;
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
                        SectionHeader(title: AppStrings.of(context).t('Waiting for confirmation', 'ማረጋገጫ በመጠበቅ ላይ')),
                        const SizedBox(height: 10),
                        if (loading)
                          const _OrderSkeleton()
                        else if (placed.isEmpty)
                          _EmptyCard(text: AppStrings.of(context).t('No new orders right now.', 'አሁን አዲስ ትዕዛዝ የለም።'))
                        else
                          for (final order in placed)
                            _OrderCard(
                              order: order,
                              busy: _pending.contains('confirm:${order.id}') ||
                                  _pending.contains('cancel:${order.id}'),
                              actionLabel: AppStrings.of(context).t('Confirm order', 'ትዕዛዝ አረጋግጥ'),
                              onAction: () => _run(
                                () => ApiClient.instance.confirmOrder(order.id),
                                AppStrings.of(context).t('Order confirmed', 'ትዕዛዙ ተረጋግጧል'),
                                'confirm:${order.id}',
                              ),
                              onCancel: () => _cancel(order),
                            ),
                        if (!loading && _placedHasMore)
                          LoadMoreButton(
                            loading: _loadingMorePlaced,
                            onPressed: _loadMorePlaced,
                            label: AppStrings.of(context).t('Load more orders', 'ተጨማሪ ትዕዛዞች አሳይ'),
                          ),
                        const SizedBox(height: 22),
                        SectionHeader(title: AppStrings.of(context).t('Need pickup assignment', 'የመሰብሰብ ምደባ ያስፈልጋል')),
                        const SizedBox(height: 10),
                        if (loading)
                          const _OrderSkeleton()
                        else if (confirmed.isEmpty)
                          _EmptyCard(text: AppStrings.of(context).t('No confirmed orders waiting for pickup.', 'ለመሰብሰብ የሚጠብቅ የተረጋገጠ ትዕዛዝ የለም።'))
                        else
                          for (final order in confirmed)
                            _OrderCard(
                              order: order,
                              busy: _pending.contains('pickup:${order.id}') ||
                                  _pending.contains('cancel:${order.id}') ||
                                  selectedDelivery == null,
                              deliveryEmployees: _deliveryEmployees,
                              selectedDeliveryId: _selectedDeliveryId,
                              onDeliveryChanged: (id) =>
                                  setState(() => _selectedDeliveryId = id),
                              actionLabel: selectedDelivery == null
                                  ? AppStrings.of(context).t('No delivery partner', 'የማድረሻ አጋር የለም')
                                  : AppStrings.of(context).t('Assign ${selectedDelivery.name}', '${selectedDelivery.name}ን መድብ'),
                              onAction: selectedDelivery == null
                                  ? null
                                  : () => _run(
                                      () => ApiClient.instance
                                          .assignPickup(order.id, selectedDelivery.id),
                                      AppStrings.of(context).t('Pickup assigned', 'መሰብሰብ ተመድቧል'),
                                      'pickup:${order.id}',
                                    ),
                              onCancel: () => _cancel(order),
                            ),
                        if (!loading && _confirmedHasMore)
                          LoadMoreButton(
                            loading: _loadingMoreConfirmed,
                            onPressed: _loadMoreConfirmed,
                            label: 'Load more orders',
                          ),
                        const SizedBox(height: 22),
                        SectionHeader(title: AppStrings.of(context).t('Cleaning queue', 'የጽዳት ወረፋ')),
                        const SizedBox(height: 10),
                        if (loading)
                          const SkeletonCard(
                            margin: EdgeInsets.only(bottom: 10),
                            child: Row(
                              children: [
                                SkeletonBox(width: 18, height: 18, radius: 6),
                                SizedBox(width: 12),
                                Expanded(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      SkeletonLine(width: 120),
                                      SizedBox(height: 6),
                                      SkeletonLine(width: 160),
                                    ],
                                  ),
                                ),
                                SkeletonBox(width: 72, height: 36, radius: 12),
                              ],
                            ),
                          )
                        else if (unassignedTasks.isEmpty)
                          _EmptyCard(text: AppStrings.of(context).t('No cleaning tasks waiting.', 'የሚጠብቅ የጽዳት ስራ የለም።'))
                        else
                          for (final task in unassignedTasks)
                            GlassCard(
                              margin: const EdgeInsets.only(bottom: 10),
                              child: Padding(
                                padding: const EdgeInsets.all(16),
                                child: Row(
                                  children: [
                                    const Icon(Icons.cleaning_services_rounded, color: AppColors.teal),
                                    const SizedBox(width: 12),
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment: CrossAxisAlignment.start,
                                        children: [
                                          Text(task.serviceName,
                                              style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13)),
                                          const SizedBox(height: 3),
                                          Text('${task.bookingCode ?? task.orderId} · ${task.shoeCategory}',
                                              style: const TextStyle(color: AppColors.muted, fontSize: 11)),
                                        ],
                                      ),
                                    ),
                                    FilledButton.tonal(
                                      onPressed: _pending.contains('task:${task.id}') ||
                                              operator == null ||
                                              !task.canAssignOperator
                                          ? null
                                          : () => _run(
                                              () => ApiClient.instance.assignTask(task.id, operator.id),
                                              AppStrings.of(context).t('Task assigned', 'ስራው ተመድቧል'),
                                              'task:${task.id}',
                                            ),
                                      child: _pending.contains('task:${task.id}')
                                          ? const SizedBox(
                                              height: 18,
                                              width: 18,
                                              child: CircularProgressIndicator(strokeWidth: 2),
                                            )
                                          : Text(
                                              operator == null
                                                  ? AppStrings.of(context).t('No operator', 'ባለሙያ የለም')
                                                  : task.canAssignOperator
                                                      ? AppStrings.of(context).t('Assign', 'መድብ')
                                                      : AppStrings.of(context).t('At center first', 'መጀመሪያ በማዕከል'),
                                            ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                        if (!loading && _tasksHasMore)
                          LoadMoreButton(
                            loading: _loadingMoreTasks,
                            onPressed: _loadMoreTasks,
                            label: 'Load more tasks',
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

class _OrderCard extends StatelessWidget {
  final OrderModel order;
  final bool busy;
  final String actionLabel;
  final VoidCallback? onAction;
  final VoidCallback onCancel;
  final List<EmployeeModel>? deliveryEmployees;
  final String? selectedDeliveryId;
  final ValueChanged<String?>? onDeliveryChanged;

  const _OrderCard({
    required this.order,
    required this.busy,
    required this.actionLabel,
    required this.onAction,
    required this.onCancel,
    this.deliveryEmployees,
    this.selectedDeliveryId,
    this.onDeliveryChanged,
  });

  @override
  Widget build(BuildContext context) {
    return GlassCard(
      margin: const EdgeInsets.only(bottom: 10),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Text(order.bookingCode, style: const TextStyle(fontWeight: FontWeight.w800)),
                const Spacer(),
                StatusPill(status: order.status),
              ],
            ),
            const SizedBox(height: 6),
            Text(
              '${order.customerName} · ${order.itemCount} item(s) · ${money(order.totalAmount, currency: order.currency)}',
              style: const TextStyle(color: AppColors.muted, fontSize: 11),
            ),
            if (deliveryEmployees != null) ...[
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                initialValue: selectedDeliveryId,
                isExpanded: true,
                decoration: InputDecoration(
                  labelText: AppStrings.of(context).t('Delivery person', 'አስረካቢ'),
                  prefixIcon: const Icon(Icons.local_shipping_rounded),
                  border: const OutlineInputBorder(),
                ),
                items: [
                  for (final employee in deliveryEmployees!)
                    DropdownMenuItem<String>(
                      value: employee.id,
                      child: Text(
                        '${employee.name} (${employee.isFree ? AppStrings.of(context).t('Free', 'ነፃ') : '${AppStrings.of(context).t('Busy', 'ስራ ላይ')}${employee.activeDeliveriesCount > 0 ? ' · ${employee.activeDeliveriesCount}' : ''}'})',
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                ],
                onChanged: busy ? null : onDeliveryChanged,
              ),
            ],
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: () => Navigator.of(context).push(
                      MaterialPageRoute(builder: (_) => OrderDetailScreen(orderId: order.id)),
                    ),
                    child: Text(AppStrings.of(context).t('Details', 'ዝርዝሮች')),
                  ),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: FilledButton(
                    onPressed: busy ? null : onAction,
                    child: busy
                        ? const SizedBox(
                            height: 18,
                            width: 18,
                            child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                          )
                        : Text(actionLabel, textAlign: TextAlign.center),
                  ),
                ),
              ],
            ),
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton(
                onPressed: onCancel,
                child: Text(AppStrings.of(context).t('Cancel order', 'ትዕዛዝ ሰርዝ'),
                    style: const TextStyle(color: AppColors.rose, fontSize: 12)),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _EmptyCard extends StatelessWidget {
  final String text;

  const _EmptyCard({required this.text});

  @override
  Widget build(BuildContext context) => GlassCard(
        child: Padding(
          padding: const EdgeInsets.all(22),
          child: Text(text,
              textAlign: TextAlign.center,
              style: const TextStyle(color: AppColors.muted, fontSize: 12)),
        ),
      );
}

class _OrderSkeleton extends StatelessWidget {
  const _OrderSkeleton();

  @override
  Widget build(BuildContext context) => const SkeletonCard(
        margin: EdgeInsets.only(bottom: 10),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                SkeletonLine(width: 90),
                Spacer(),
                SkeletonBox(width: 76, height: 24, radius: 999),
              ],
            ),
            SizedBox(height: 8),
            SkeletonLine(width: 190),
            SizedBox(height: 14),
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
