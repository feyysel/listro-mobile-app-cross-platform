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

class OperatorHomeScreen extends StatefulWidget {
  const OperatorHomeScreen({super.key});

  @override
  State<OperatorHomeScreen> createState() => _OperatorHomeScreenState();
}

class _OperatorHomeScreenState extends State<OperatorHomeScreen> {
  late Future<void> _loading;
  static const int _pageSize = 10;
  List<WashingTaskModel> _activeTasks = [];
  List<WashingTaskModel> _completedTasks = [];
  String? _error;
  final Set<String> _pending = <String>{};
  bool _initialLoading = true;
  int _activePage = 0;
  int _completedPage = 0;
  bool _activeHasMore = false;
  bool _completedHasMore = false;
  bool _loadingMoreActive = false;
  bool _loadingMoreCompleted = false;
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
      final results = await Future.wait([
        ApiClient.instance.myTasks(
          activeOnly: true,
          page: 1,
          limit: _pageSize,
        ),
        ApiClient.instance.myTasks(
          status: 'COMPLETED',
          page: 1,
          limit: _pageSize,
        ),
      ]);
      if (!mounted) return;
      setState(() {
        final active = results[0];
        final completed = results[1];
        _activeTasks = active;
        _completedTasks = completed;
        _activePage = 1;
        _completedPage = 1;
        _activeHasMore = active.length >= _pageSize;
        _completedHasMore = completed.length >= _pageSize;
        _error = null;
      });
    } catch (error) {
      if (mounted) setState(() => _error = friendlyError(error));
    } finally {
      if (mounted) setState(() => _initialLoading = false);
    }
  }

  Future<void> _loadMoreActive() async {
    if (_loadingMoreActive || !_activeHasMore) return;
    setState(() => _loadingMoreActive = true);
    try {
      final nextPage = _activePage + 1;
      final more = await ApiClient.instance.myTasks(
        activeOnly: true,
        page: nextPage,
        limit: _pageSize,
      );
      if (!mounted) return;
      setState(() {
        final existing = _activeTasks.map((task) => task.id).toSet();
        _activeTasks = [
          ..._activeTasks,
          ...more.where((task) => !existing.contains(task.id)),
        ];
        _activePage = nextPage;
        _activeHasMore = more.length >= _pageSize;
      });
    } catch (error) {
      _showMessage(friendlyError(error), error: true);
    } finally {
      if (mounted) setState(() => _loadingMoreActive = false);
    }
  }

  Future<void> _loadMoreCompleted() async {
    if (_loadingMoreCompleted || !_completedHasMore) return;
    setState(() => _loadingMoreCompleted = true);
    try {
      final nextPage = _completedPage + 1;
      final more = await ApiClient.instance.myTasks(
        status: 'COMPLETED',
        page: nextPage,
        limit: _pageSize,
      );
      if (!mounted) return;
      setState(() {
        final existing = _completedTasks.map((task) => task.id).toSet();
        _completedTasks = [
          ..._completedTasks,
          ...more.where((task) => !existing.contains(task.id)),
        ];
        _completedPage = nextPage;
        _completedHasMore = more.length >= _pageSize;
      });
    } catch (error) {
      _showMessage(friendlyError(error), error: true);
    } finally {
      if (mounted) setState(() => _loadingMoreCompleted = false);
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

  Future<void> _setStatus(WashingTaskModel task, String status) async {
    if (_pending.contains(task.id)) return;
    if (status == 'COMPLETED') {
      final confirmed = await showDialog<bool>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: Text(AppStrings.of(context).t('Finish task?', 'ስራው ይጠናቀቅ?')),
          content: Text(AppStrings.of(context).t('Mark this cleaning task as completed?', 'ይህ የጽዳት ስራ እንደተጠናቀቀ ይምረጥ?')),
          actions: [
            TextButton(onPressed: () => Navigator.of(dialogContext).pop(false), child: Text(AppStrings.of(context).t('Not now', 'አሁን አይደለም'))),
            FilledButton(onPressed: () => Navigator.of(dialogContext).pop(true), child: Text(AppStrings.of(context).t('Confirm', 'አረጋግጥ'))),
          ],
        ),
      );
      if (confirmed != true || !mounted) return;
    }
    setState(() => _pending.add(task.id));
    final message = status == 'IN_PROGRESS' ? AppStrings.of(context).t('Cleaning started', 'ጽዳት ተጀምሯል') : AppStrings.of(context).t('Task completed', 'ስራው ተጠናቋል');
    try {
      await ApiClient.instance.updateTaskStatus(
        task.id,
        status,
        notes: status == 'IN_PROGRESS' ? 'Cleaning started' : 'Cleaning completed', // server note
      );
      await _load();
      _showMessage(message);
    } catch (error) {
      _showMessage(friendlyError(error), error: true);
    } finally {
      if (mounted) setState(() => _pending.remove(task.id));
    }
  }

  Future<void> _markReady(String orderId) async {
    final key = 'ready:$orderId';
    if (_pending.contains(key)) return;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(AppStrings.of(context).t('Mark cleaning complete?', 'ጽዳቱ እንደተጠናቀቀ ይምረጥ?')),
        content: Text(AppStrings.of(context).t('Notify delivery that this order is ready?', 'ይህ ትዕዛዝ ዝግጁ መሆኑን ለማድረስ ይነገር?')),
        actions: [
          TextButton(onPressed: () => Navigator.of(dialogContext).pop(false), child: Text(AppStrings.of(context).t('Not now', 'አሁን አይደለም'))),
          FilledButton(onPressed: () => Navigator.of(dialogContext).pop(true), child: Text(AppStrings.of(context).t('Confirm', 'አረጋግጥ'))),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    final successMessage = AppStrings.of(context).t('Delivery has been notified that cleaning is complete', 'ጽዳቱ እንደተጠናቀቀ ለአስረካቢው ተነግሯል');
    setState(() => _pending.add(key));
    try {
      await ApiClient.instance.markOrderReady(orderId);
      if (!mounted) return;
      await _load();
      _showMessage(successMessage);
    } catch (error) {
      _showMessage(friendlyError(error), error: true);
    } finally {
      if (mounted) setState(() => _pending.remove(key));
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = ApiClient.instance.user;
    final active = _activeTasks;
    final completed = _completedTasks;
    final role = AppRole.operator;
    final liveOrders = active.take(3).map(
      (task) => LiveOrderItem(
        orderId: task.orderId,
        code: task.bookingCode ?? task.orderId,
        status: task.status,
        detail: '${task.serviceName} · ${task.shoeCategory} · Qty ${task.quantity}',
      ),
    ).toList();
    final readyOrders = <String>{};
    for (final task in completed) {
      readyOrders.add(task.orderId);
    }
    final canMarkReady = readyOrders.where((orderId) {
      if (active.any((task) => task.orderId == orderId)) return false;
      final orderTasks = completed.where((task) => task.orderId == orderId).toList();
      if (orderTasks.isEmpty || orderTasks.any((task) => !task.isCompleted)) {
        return false;
      }
      return orderTasks.first.orderStatus == 'WASHING_IN_PROGRESS' ||
          orderTasks.first.orderStatus == 'WASHING_COMPLETED';
    }).toList();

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
                    colors: [AppColors.navy, Color(0xFF124E4D)],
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
                        Text('${greeting()}, ${user?.firstName ?? AppStrings.of(context).t('operator','ባለሙያ')}',
                            style: const TextStyle(color: Color(0xFFB9C5DA), fontSize: 12)),
                        const SizedBox(height: 6),
                        Text(AppStrings.of(context).t('Cleaning overview', 'የጽዳት አጠቃላይ እይታ'),
                            style: const TextStyle(color: Colors.white, fontSize: 22, fontWeight: FontWeight.w800)),
                        const SizedBox(height: 4),
                        if (_initialLoading)
                          const SkeletonLine(width: 150)
                        else
                          Text('${active.length} active · ${completed.length} finished',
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
                        _activeTasks.isEmpty;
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
                        SectionHeader(title: AppStrings.of(context).t('Assigned shoes', 'የተመደቡ ጫማዎች')),
                        const SizedBox(height: 10),
                        if (loading)
                          const _TaskSkeleton()
                        else if (active.isEmpty)
                          GlassCard(
                            child: Padding(
                              padding: const EdgeInsets.all(22),
                              child: Text(AppStrings.of(context).t('No cleaning tasks assigned right now.', 'አሁን የተመደበ የጽዳት ስራ የለም።'),
                                  textAlign: TextAlign.center,
                                  style: const TextStyle(color: AppColors.muted, fontSize: 12)),
                            ),
                          )
                        else
                          for (final task in active)
                            _TaskCard(
                              task: task,
                              busy: _pending.contains(task.id),
                              onStart: () => _setStatus(task, 'IN_PROGRESS'),
                              onComplete: () => _setStatus(task, 'COMPLETED'),
                            ),
                        if (!loading && _activeHasMore)
                          LoadMoreButton(
                            loading: _loadingMoreActive,
                            onPressed: _loadMoreActive,
                            label: AppStrings.of(context).t('Load more active tasks', 'ተጨማሪ ንቁ ስራዎች አሳይ'),
                          ),
                        if (!loading && canMarkReady.isNotEmpty) ...[
                          const SizedBox(height: 22),
                          SectionHeader(title: AppStrings.of(context).t('Ready to dispatch', 'ለማስረከብ ዝግጁ')),
                          const SizedBox(height: 10),
                          for (final orderId in canMarkReady)
                            GlassCard(
                              margin: const EdgeInsets.only(bottom: 10),
                              child: Padding(
                                padding: const EdgeInsets.all(16),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.stretch,
                                  children: [
                                    Text(
                                      completed.firstWhere((task) => task.orderId == orderId).bookingCode ?? orderId,
                                      style: const TextStyle(fontWeight: FontWeight.w800),
                                    ),
                                    const SizedBox(height: 6),
                                    Text(
                                      AppStrings.of(context).t('All shoes are clean. Marking ready notifies the delivery partner automatically.', 'ሁሉም ጫማዎች ጠርቀዋል። ዝግጁ ብሎ ምልክት ማድረግ አስረካቢውን በራስ-ሰር ያሳውቃል።'),
                                      style: const TextStyle(color: AppColors.muted, fontSize: 11, height: 1.4),
                                    ),
                                    const SizedBox(height: 12),
                                    FilledButton.icon(
                                      onPressed: _pending.contains('ready:$orderId')
                                          ? null
                                          : () => _markReady(orderId),
                                      icon: _pending.contains('ready:$orderId')
                                          ? const SizedBox(
                                              height: 18,
                                              width: 18,
                                              child: CircularProgressIndicator(
                                                strokeWidth: 2,
                                                color: Colors.white,
                                              ),
                                            )
                                          : const Icon(Icons.check_circle_outline),
                                      label: Text(AppStrings.of(context).t('Mark cleaning complete', 'ጽዳቱን እንደተጠናቀቀ ምልክት አድርግ')),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                        ],
                        if (!loading) ...[
                          const SizedBox(height: 22),
                          SectionHeader(title: AppStrings.of(context).t('Finished', 'የተጠናቀቀ')),
                          const SizedBox(height: 10),
                          for (final task in completed)
                            _TaskCard(task: task, busy: false, onStart: null, onComplete: null),
                          if (_completedHasMore)
                            LoadMoreButton(
                              loading: _loadingMoreCompleted,
                              onPressed: _loadMoreCompleted,
                              label: AppStrings.of(context).t('Load more tasks', 'ተጨማሪ ስራዎች አሳይ'),
                            ),
                        ],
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

class _TaskCard extends StatelessWidget {
  final WashingTaskModel task;
  final bool busy;
  final VoidCallback? onStart;
  final VoidCallback? onComplete;

  const _TaskCard({
    required this.task,
    required this.busy,
    required this.onStart,
    required this.onComplete,
  });

  @override
  Widget build(BuildContext context) {
    final canStart = task.status == 'ASSIGNED' || task.status == 'PENDING';
    final canComplete = task.status == 'IN_PROGRESS';
    return GlassCard(
      margin: const EdgeInsets.only(bottom: 12),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                const Icon(Icons.cleaning_services_rounded, color: AppColors.teal),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(task.serviceName,
                      style: const TextStyle(fontWeight: FontWeight.w800)),
                ),
                StatusPill(status: task.status),
              ],
            ),
            const SizedBox(height: 10),
            Text(
              '${task.shoeCategory} · Qty ${task.quantity} · ${task.bookingCode ?? task.orderId}',
              style: const TextStyle(color: AppColors.muted, fontSize: 12),
            ),
            if (task.notes != null && task.notes!.isNotEmpty) ...[
              const SizedBox(height: 6),
              Text(task.notes!, style: const TextStyle(color: AppColors.muted, fontSize: 11)),
            ],
            if (canStart || canComplete) ...[
              const SizedBox(height: 14),
              Row(
                children: [
                  if (canStart)
                    Expanded(
                      child: FilledButton.tonal(
                        onPressed: busy ? null : onStart,
                        child: busy
                            ? const SizedBox(
                                height: 18,
                                width: 18,
                                child: CircularProgressIndicator(strokeWidth: 2),
                              )
                            : Text(AppStrings.of(context).t('Start cleaning', 'ጽዳት ጀምር')),
                      ),
                    ),
                  if (canStart && canComplete) const SizedBox(width: 10),
                  if (canComplete)
                    Expanded(
                      child: FilledButton(
                        onPressed: busy ? null : onComplete,
                        child: busy
                            ? const SizedBox(
                                height: 18,
                                width: 18,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  color: Colors.white,
                                ),
                              )
                            : Text(AppStrings.of(context).t('Finish task', 'ስራውን ጨርስ')),
                      ),
                    ),
                ],
              ),
            ],
            const SizedBox(height: 10),
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton(
                onPressed: () => Navigator.of(context).push(
                  MaterialPageRoute(builder: (_) => OrderDetailScreen(orderId: task.orderId)),
                ),
                child: Text(AppStrings.of(context).t('View order', 'ትዕዛዝ ይመልከቱ')),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _TaskSkeleton extends StatelessWidget {
  const _TaskSkeleton();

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
                SkeletonLine(width: 130),
                Spacer(),
                SkeletonBox(width: 76, height: 24, radius: 999),
              ],
            ),
            SizedBox(height: 14),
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
