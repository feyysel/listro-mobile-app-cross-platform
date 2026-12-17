import 'dart:async';

import 'package:flutter/material.dart';

import '../api.dart';
import '../localization.dart';
import '../push.dart';
import '../realtime.dart';
import '../roles.dart';
import '../widgets.dart';
import 'delivery_home_screen.dart';
import 'history_screen.dart';
import 'home_screen.dart';
import 'manager_home_screen.dart';
import 'login_screen.dart';
import 'notifications_screen.dart';
import 'operator_home_screen.dart';
import 'order_detail_screen.dart';
import 'orders_screen.dart';
import 'profile_screen.dart';

class MainShell extends StatefulWidget {
  const MainShell({super.key});

  @override
  State<MainShell> createState() => _MainShellState();
}

class _MainShellState extends State<MainShell> {
  int _index = 0;
  int _unread = 0;
  StreamSubscription<RealtimeEvent>? _realtimeSub;
  StreamSubscription<String>? _pushSub;

  @override
  void initState() {
    super.initState();
    ApiClient.instance.sessionRevision.addListener(_handleSessionChange);
    _realtimeSub = RealtimeClient.instance.events.listen((event) {
      if (event.type == 'notification') _loadUnread();
    });
    _pushSub = PushNotifications.instance.orderTaps.listen(_openOrderFromPush);
    RealtimeClient.instance.start();
    _loadUnread();
    final pending = PushNotifications.instance.takePendingOrder();
    if (pending != null) {
      WidgetsBinding.instance.addPostFrameCallback((_) => _openOrderFromPush(pending));
    }
    unawaited(PushNotifications.instance.activate());
  }

  @override
  void dispose() {
    _realtimeSub?.cancel();
    _pushSub?.cancel();
    RealtimeClient.instance.stop();
    ApiClient.instance.sessionRevision.removeListener(_handleSessionChange);
    super.dispose();
  }

  void _openOrderFromPush(String orderId) {
    if (!mounted || !ApiClient.instance.isSignedIn) return;
    Navigator.of(context).push(
      MaterialPageRoute(builder: (_) => OrderDetailScreen(orderId: orderId)),
    );
  }

  Future<void> _loadUnread() async {
    if (!ApiClient.instance.isSignedIn) return;
    try {
      final count = await ApiClient.instance.unreadCount();
      if (mounted) setState(() => _unread = count);
    } catch (_) {}
  }

  void _handleSessionChange() {
    if (!ApiClient.instance.isSignedIn) {
      RealtimeClient.instance.stop();
    }
    if (!ApiClient.instance.isSignedIn && mounted) {
      Navigator.of(context).pushAndRemoveUntil(
        MaterialPageRoute(builder: (_) => const LoginScreen()),
        (_) => false,
      );
    }
  }

  Widget _homeFor(String role) {
    switch (role) {
      case AppRole.delivery:
        return const DeliveryHomeScreen();
      case AppRole.operator:
        return const OperatorHomeScreen();
      case AppRole.manager:
      case AppRole.admin:
        return const ManagerHomeScreen();
      default:
        return const HomeScreen();
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(context);
    final role = ApiClient.instance.user?.role ?? AppRole.customer;
    final pages = <Widget>[
      _homeFor(role),
      const OrdersScreen(),
      const HistoryScreen(),
      NotificationsScreen(
        onUnreadChanged: (count) => setState(() => _unread = count),
      ),
      const ProfileScreen(),
    ];
    return Scaffold(
      body: IndexedStack(index: _index, children: pages),
      bottomNavigationBar: GlassNavBar(
        index: _index,
        onTap: (index) {
          setState(() => _index = index);
          if (index == 3) unawaited(_loadUnread());
        },
        items: [
          GlassNavItem(icon: Icons.home_rounded, label: s.t('Home', 'መነሻ')),
          GlassNavItem(
            icon: Icons.receipt_long_rounded,
            label: s.t('Orders', 'ትዕዛዞች'),
          ),
          GlassNavItem(
            icon: Icons.history_rounded,
            label: s.t('History', 'ታሪክ'),
          ),
          GlassNavItem(
            icon: Icons.notifications_rounded,
            label: s.t('Updates', 'ማሳወቂያዎች'),
            badgeCount: _unread,
          ),
          GlassNavItem(
            icon: Icons.person_rounded,
            label: s.t('Profile', 'መገለጫ'),
          ),
        ],
      ),
    );
  }
}
