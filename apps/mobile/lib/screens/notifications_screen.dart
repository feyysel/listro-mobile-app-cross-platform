import 'dart:async';

import 'package:flutter/material.dart';

import '../api.dart';
import '../localization.dart';
import '../models.dart';
import '../realtime.dart';
import '../theme.dart';
import '../widgets.dart';
import 'order_detail_screen.dart';

class NotificationsScreen extends StatefulWidget {
  const NotificationsScreen({super.key, this.onUnreadChanged});

  final ValueChanged<int>? onUnreadChanged;

  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  late Future<void> _loading;
  List<AppNotification> _items = [];
  String? _error;
  final Set<String> _pending = {};
  StreamSubscription<RealtimeEvent>? _realtimeSub;
  static const int _pageSize = 10;
  int _page = 0;
  bool _hasMore = true;
  bool _loadingMore = false;

  @override
  void initState() {
    super.initState();
    _loading = _load();
    _realtimeSub = RealtimeClient.instance.events.listen((event) {
      if (event.type == 'notification') _load();
    });
  }

  @override
  void dispose() {
    _realtimeSub?.cancel();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final items = await ApiClient.instance.notifications(page: 1, limit: _pageSize);
      if (!mounted) return;
      setState(() {
        _items = items;
        _page = 1;
        _hasMore = items.length >= _pageSize;
        _error = null;
      });
    } catch (error) {
      if (mounted) setState(() => _error = friendlyError(error));
    }
  }

  Future<void> _loadMore() async {
    if (_loadingMore || !_hasMore) return;
    setState(() => _loadingMore = true);
    try {
      final nextPage = _page + 1;
      final items = await ApiClient.instance.notifications(page: nextPage, limit: _pageSize);
      if (!mounted) return;
      setState(() {
        final existing = _items.map((item) => item.id).toSet();
        _items = [..._items, ...items.where((item) => !existing.contains(item.id))];
        _page = nextPage;
        _hasMore = items.length >= _pageSize;
      });
    } catch (error) {
      if (mounted) setState(() => _error = friendlyError(error));
    } finally {
      if (mounted) setState(() => _loadingMore = false);
    }
  }

  void _showMessage(String message, {bool error = false}) {
    if (!mounted) return;
    final messenger = ScaffoldMessenger.of(context);
    messenger.hideCurrentSnackBar();
    messenger.showSnackBar(
      SnackBar(content: Text(message), backgroundColor: error ? AppColors.rose : null),
    );
  }

  Future<void> _refreshUnread() async {
    final callback = widget.onUnreadChanged;
    if (callback == null) return;
    try {
      callback(await ApiClient.instance.unreadCount());
    } catch (_) {}
  }

  Future<void> _markAll() async {
    final s = AppStrings.of(context);
    if (_pending.contains('all')) return;
    setState(() => _pending.add('all'));
    try {
      await ApiClient.instance.markAllNotificationsRead();
      await _load();
      await _refreshUnread();
      _showMessage(s.t('All updates marked as read', 'ሁሉም ማሳወቂያዎች እንደተነበቡ ተምረዋል'));
    } catch (error) {
      _showMessage(friendlyError(error), error: true);
    } finally {
      if (mounted) setState(() => _pending.remove('all'));
    }
  }

  Future<void> _markRead(AppNotification item) async {
    if (item.isRead || _pending.contains('read:${item.id}')) return;
    setState(() => _pending.add('read:${item.id}'));
    try {
      await ApiClient.instance.markNotificationRead(item.id);
      if (mounted) setState(() => item.isRead = true);
      await _refreshUnread();
    } catch (error) {
      _showMessage(friendlyError(error), error: true);
    } finally {
      if (mounted) setState(() => _pending.remove('read:${item.id}'));
    }
  }

  Future<bool> _confirmClear() async {
    final s = AppStrings.of(context);
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(s.t('Clear all updates?', 'ሁሉንም ማሳወቂያዎች ይጽዱ?')),
        content: Text(s.t(
          'This permanently deletes every notification on this account. It cannot be undone.',
          'ይህ በዚህ መለያ ላይ ያሉትን ሁሉንም ማሳወቂያዎች በቋሚነት ይሰርዛል። ሊቀለበስ አይችልም።',
        )),
        actions: [
          TextButton(onPressed: () => Navigator.of(dialogContext).pop(false), child: Text(s.t('Cancel', 'ሰርዝ'))),
          TextButton(onPressed: () => Navigator.of(dialogContext).pop(true), child: Text(s.t('Clear all', 'ሁሉንም አጽዳ'))),
        ],
      ),
    );
    return confirmed ?? false;
  }

  Future<void> _clearAll() async {
    if (_pending.contains('clear') || _items.isEmpty) return;
    final confirmed = await _confirmClear();
    if (!confirmed || !mounted) return;
    final s = AppStrings.of(context);
    final singular = s.t('1 update cleared', '1 ማሳወቂያ ተጸድቷል');
    setState(() => _pending.add('clear'));
    try {
      final removed = await ApiClient.instance.clearNotifications();
      await _load();
      await _refreshUnread();
      final plural = AppStrings.current.t('$removed updates cleared', '$removed ማሳወቂያዎች ተጸድተዋል');
      _showMessage(removed == 1 ? singular : plural);
    } catch (error) {
      _showMessage(friendlyError(error), error: true);
    } finally {
      if (mounted) setState(() => _pending.remove('clear'));
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(context);
    final unread = _items.where((item) => !item.isRead).length;
    return Scaffold(
      appBar: AppBar(
        title: Text(s.t('Updates', 'ማሳወቂያዎች')),
        actions: [
          const Padding(padding: EdgeInsets.only(right: 4), child: ConnectionIndicator()),
          if (unread > 0)
            TextButton(
              onPressed: _pending.contains('all') ? null : _markAll,
              child: _pending.contains('all')
                  ? const SizedBox(height: 16, width: 16, child: CircularProgressIndicator(strokeWidth: 2))
                  : Text(s.t('Mark all read', 'ሁሉንም እንደተነበበ ምልክት አድርግ')),
            ),
          if (_items.isNotEmpty)
            IconButton(
              tooltip: s.t('Clear all updates', 'ሁሉንም ማሳወቂያዎች አጽዳ'),
              onPressed: _pending.contains('clear') ? null : _clearAll,
              icon: _pending.contains('clear')
                  ? const SizedBox(height: 16, width: 16, child: CircularProgressIndicator(strokeWidth: 2))
                  : const Icon(Icons.delete_sweep_outlined),
            ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () => refreshWithFeedback(context, _load),
        child: FutureBuilder<void>(
          future: _loading,
          builder: (context, snapshot) {
            final loading = snapshot.connectionState == ConnectionState.waiting && _items.isEmpty;
            return ListView(
              padding: const EdgeInsets.fromLTRB(18, 8, 18, 28),
              children: [
                if (_error != null)
                  InlineError(message: _error!, onRetry: () => setState(() => _loading = _load())),
                if (loading)
                  for (var index = 0; index < 6; index++)
                    const Padding(padding: EdgeInsets.only(bottom: 10), child: _NotificationSkeleton()),
                if (!loading && _items.isEmpty)
                  GlassCard(
                    child: Padding(
                      padding: const EdgeInsets.all(28),
                      child: Column(
                        children: [
                          const Icon(Icons.notifications_none_rounded, size: 46, color: AppColors.primary),
                          const SizedBox(height: 12),
                          Text(s.t("You're all caught up", 'ሁሉንም አይተዋል'), style: const TextStyle(fontWeight: FontWeight.w800)),
                          const SizedBox(height: 6),
                          Text(s.t('Order updates will land here.', 'የትዕዛዝ ማሳወቂያዎች እዚህ ይደርሳሉ።'), style: const TextStyle(color: AppColors.muted, fontSize: 12)),
                        ],
                      ),
                    ),
                  ),
                if (!loading)
                  for (final item in _items)
                    GlassCard(
                      margin: const EdgeInsets.only(bottom: 10),
                      child: ListTile(
                        onTap: () async {
                          await _markRead(item);
                          final orderId = item.orderId;
                          if (orderId == null || !context.mounted) return;
                          await Navigator.of(context).push(
                            MaterialPageRoute(builder: (_) => OrderDetailScreen(orderId: orderId)),
                          );
                        },
                        leading: CircleAvatar(
                          backgroundColor: item.isRead
                              ? Theme.of(context).colorScheme.onSurface.withValues(alpha: 0.06)
                              : AppColors.primary.withValues(alpha: 0.12),
                          child: _pending.contains('read:${item.id}')
                              ? const SizedBox(height: 16, width: 16, child: CircularProgressIndicator(strokeWidth: 2))
                              : Icon(item.isRead ? Icons.mark_email_read_rounded : Icons.circle, color: AppColors.primary, size: item.isRead ? 20 : 10),
                        ),
                        title: Text(localizeNotificationTitle(item.title), style: const TextStyle(fontWeight: FontWeight.w700)),
                        subtitle: Padding(
                          padding: const EdgeInsets.only(top: 4),
                          child: Text(
                            '${localizeNotificationMessage(item.message)}\n${_time(item.createdAt)}',
                            style: const TextStyle(color: AppColors.muted, fontSize: 11, height: 1.4),
                          ),
                        ),
                        trailing: item.orderId == null ? null : const Icon(Icons.chevron_right_rounded, color: AppColors.primary),
                        isThreeLine: true,
                      ),
                    ),
                if (!loading && _hasMore && _items.isNotEmpty)
                  LoadMoreButton(loading: _loadingMore, onPressed: _loadMore, label: s.t('Load more updates', 'ተጨማሪ ማሳወቂያዎች አሳይ')),
              ],
            );
          },
        ),
      ),
    );
  }

  String _time(DateTime value) {
    final hour = value.hour.toString().padLeft(2, '0');
    final minute = value.minute.toString().padLeft(2, '0');
    return '${value.day}/${value.month} · $hour:$minute';
  }
}

class _NotificationSkeleton extends StatelessWidget {
  const _NotificationSkeleton();

  @override
  Widget build(BuildContext context) => const SkeletonCard(
        padding: EdgeInsets.symmetric(horizontal: 16, vertical: 14),
        child: Row(
          children: [
            SkeletonAvatar(size: 40),
            SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  SkeletonLine(width: 120),
                  SizedBox(height: 8),
                  SkeletonLine(width: double.infinity),
                  SizedBox(height: 6),
                  SkeletonLine(width: 180),
                ],
              ),
            ),
          ],
        ),
      );
}
