import 'dart:async';

import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;

import 'localization.dart';
import 'theme.dart';

enum NetworkStatus { good, weak, offline }

extension NetworkStatusInfo on NetworkStatus {
  String get label {
    final s = AppStrings.current;
    switch (this) {
      case NetworkStatus.good:
        return s.t('Good connection', 'ጥሩ ግንኙነት');
      case NetworkStatus.weak:
        return s.t('Weak connection', 'ደካማ ግንኙነት');
      case NetworkStatus.offline:
        return s.t('No internet connection', 'የኢንተርኔት ግንኙነት የለም');
    }
  }

  String get failureLabel {
    final s = AppStrings.current;
    switch (this) {
      case NetworkStatus.good:
        return s.t('Unable to sync', 'ማመሳሰል አልተቻለም');
      case NetworkStatus.weak:
        return s.t('Weak connection', 'ደካማ ግንኙነት');
      case NetworkStatus.offline:
        return s.t('No internet connection', 'የኢንተርኔት ግንኙነት የለም');
    }
  }

  IconData get icon {
    switch (this) {
      case NetworkStatus.good:
        return Icons.wifi_rounded;
      case NetworkStatus.weak:
        return Icons.wifi_1_bar_rounded;
      case NetworkStatus.offline:
        return Icons.wifi_off_rounded;
    }
  }

  Color get color {
    switch (this) {
      case NetworkStatus.good:
        return AppColors.green;
      case NetworkStatus.weak:
        return AppColors.amber;
      case NetworkStatus.offline:
        return AppColors.rose;
    }
  }

  bool get isOnline => this != NetworkStatus.offline;
}

class ConnectivityService {
  ConnectivityService._();

  static final ConnectivityService instance = ConnectivityService._();

  static const String _baseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'https://listro-mobile-app-cross-platform.vercel.app/api/v1',
  );
  static const String healthUrl = '$_baseUrl/health';

  final ValueNotifier<NetworkStatus> status =
      ValueNotifier<NetworkStatus>(NetworkStatus.good);
  final ValueNotifier<int?> latency = ValueNotifier<int?>(null);
  final ValueNotifier<DateTime?> lastChecked = ValueNotifier<DateTime?>(null);

  Timer? _timer;
  bool _started = false;
  Future<NetworkStatus>? _activeProbe;

  void start({Duration interval = const Duration(seconds: 15)}) {
    if (_started) return;
    _started = true;
    unawaited(check(force: true));
    _timer = Timer.periodic(interval, (_) => unawaited(check(force: true)));
  }

  void stop() {
    _timer?.cancel();
    _timer = null;
    _started = false;
  }

  Future<NetworkStatus> check({bool force = true}) {
    final active = _activeProbe;
    if (active != null && !force) return active;
    final future = _probe();
    _activeProbe = future;
    return future.whenComplete(() {
      if (identical(_activeProbe, future)) _activeProbe = null;
    });
  }

  Future<NetworkStatus> _probe() async {
    final watch = Stopwatch()..start();
    try {
      final response = await http
          .get(
            Uri.parse(healthUrl),
            headers: const <String, String>{'Accept': 'application/json'},
          )
          .timeout(const Duration(seconds: 6));
      final elapsed = watch.elapsedMilliseconds;
      if (response.statusCode >= 200 && response.statusCode < 400) {
        _set(
          elapsed > 1400 ? NetworkStatus.weak : NetworkStatus.good,
          elapsed,
        );
      } else {
        _set(NetworkStatus.weak, elapsed);
      }
    } catch (_) {
      _set(NetworkStatus.offline, null);
    }
    return status.value;
  }

  void reportResponse(Duration elapsed) {
    _set(
      elapsed.inMilliseconds > 2500 ? NetworkStatus.weak : NetworkStatus.good,
      elapsed.inMilliseconds,
    );
  }

  void reportNetworkError() {
    _set(NetworkStatus.offline, null);
  }

  void reportTimeout() {
    _set(NetworkStatus.weak, null);
  }

  void _set(NetworkStatus next, int? milliseconds) {
    status.value = next;
    latency.value = milliseconds;
    lastChecked.value = DateTime.now();
  }
}
