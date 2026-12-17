import 'dart:async';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';

import 'api.dart';
import 'localization.dart';

/// Handles FCM messages while the app is in the background or terminated.
/// Notification payloads are rendered by the operating system, so nothing
/// needs to happen here. It must stay a top-level function.
@pragma('vm:entry-point')
Future<void> _firebaseMessagingBackgroundHandler(RemoteMessage message) async {}

/// Real OS push notifications for the mobile app.
///
/// Firebase is initialized from `--dart-define` values when provided, or from
/// the native `google-services.json` / `GoogleService-Info.plist` otherwise.
/// When neither is available this service stays dormant so the app keeps
/// working without push configured.
class PushNotifications {
  PushNotifications._();

  static final PushNotifications instance = PushNotifications._();

  static const String _channelId = 'listro_updates';
  static String get _channelName =>
      appText('Listro updates', 'የሊስትሮ ማሳወቂያዎች');

  final FlutterLocalNotificationsPlugin _local = FlutterLocalNotificationsPlugin();
  final StreamController<String> _orderTaps = StreamController<String>.broadcast();

  bool _initialized = false;
  bool _available = false;
  bool _refreshing = false;
  String? _token;
  String? _pendingOrderId;
  StreamSubscription<String>? _tokenRefresh;
  StreamSubscription<RemoteMessage>? _foregroundMessages;
  StreamSubscription<RemoteMessage>? _openedMessages;

  /// Emits an order id when the user taps a notification and the app is open.
  Stream<String> get orderTaps => _orderTaps.stream;

  bool get isAvailable => _available;

  /// Call once during startup. Never throws when Firebase is not configured.
  Future<void> init() async {
    if (_initialized || kIsWeb) return;
    _initialized = true;
    _available = await _initializeFirebase();
    if (!_available) return;

    try {
      await _initializeLocalNotifications();
      FirebaseMessaging.onBackgroundMessage(_firebaseMessagingBackgroundHandler);
      await FirebaseMessaging.instance.setForegroundNotificationPresentationOptions(
        alert: false,
        badge: true,
        sound: false,
      );
      _foregroundMessages ??= FirebaseMessaging.onMessage.listen(_showForeground);
      _openedMessages ??= FirebaseMessaging.onMessageOpenedApp.listen(_handleOpened);
      final initial = await FirebaseMessaging.instance.getInitialMessage();
      if (initial != null) _rememberOrder(initial);
    } catch (error) {
      debugPrint('Push notifications could not start: $error');
    }
  }

  /// Requests permission (once) and registers this device for the signed-in
  /// user. Safe to call repeatedly, for example after every login.
  Future<void> activate() async {
    if (!_available || !ApiClient.instance.isSignedIn || _refreshing) return;
    _refreshing = true;
    try {
      final settings = await FirebaseMessaging.instance.requestPermission(
        alert: true,
        badge: true,
        sound: true,
      );
      await _requestAndroidPermission();
      if (settings.authorizationStatus == AuthorizationStatus.denied) return;

      // ignore: deprecated_member_use
      _tokenRefresh ??= FirebaseMessaging.instance.onTokenRefresh.listen((token) {
        _token = token;
        if (ApiClient.instance.isSignedIn) unawaited(_saveToken(token));
      });
      await _registerCurrentToken();
    } catch (error) {
      debugPrint('Push notifications could not be enabled: $error');
    } finally {
      _refreshing = false;
    }
  }

  /// Stops pushing to this device before the user signs out.
  Future<void> detach() async {
    final token = _token;
    _token = null;
    if (token == null || token.isEmpty) return;
    try {
      await ApiClient.instance.unregisterPushToken(token);
    } catch (error) {
      debugPrint('Push token could not be removed: $error');
    }
  }

  /// Returns and clears an order id that opened the app from a notification.
  String? takePendingOrder() {
    final value = _pendingOrderId;
    _pendingOrderId = null;
    return value;
  }

  Future<bool> _initializeFirebase() async {
    try {
      final options = _firebaseOptions();
      if (options != null) {
        await Firebase.initializeApp(options: options);
      } else {
        await Firebase.initializeApp();
      }
      return true;
    } catch (error) {
      debugPrint('Push notifications unavailable: $error');
      return false;
    }
  }

  FirebaseOptions? _firebaseOptions() {
    const apiKey = String.fromEnvironment('FIREBASE_API_KEY');
    const appId = String.fromEnvironment('FIREBASE_APP_ID');
    const messagingSenderId = String.fromEnvironment('FIREBASE_MESSAGING_SENDER_ID');
    const projectId = String.fromEnvironment('FIREBASE_PROJECT_ID');
    if (apiKey.isEmpty ||
        appId.isEmpty ||
        messagingSenderId.isEmpty ||
        projectId.isEmpty) {
      return null;
    }

    const authDomain = String.fromEnvironment('FIREBASE_AUTH_DOMAIN');
    const storageBucket = String.fromEnvironment('FIREBASE_STORAGE_BUCKET');
    const iosBundleId = String.fromEnvironment('FIREBASE_IOS_BUNDLE_ID');
    const iosClientId = String.fromEnvironment('FIREBASE_IOS_CLIENT_ID');

    return FirebaseOptions(
      apiKey: apiKey,
      appId: appId,
      messagingSenderId: messagingSenderId,
      projectId: projectId,
      authDomain: authDomain.isEmpty ? null : authDomain,
      storageBucket: storageBucket.isEmpty ? null : storageBucket,
      iosBundleId: iosBundleId.isEmpty ? null : iosBundleId,
      iosClientId: iosClientId.isEmpty ? null : iosClientId,
    );
  }

  Future<void> _initializeLocalNotifications() async {
    const initialization = InitializationSettings(
      android: AndroidInitializationSettings('@mipmap/ic_launcher'),
      iOS: DarwinInitializationSettings(
        requestAlertPermission: false,
        requestBadgePermission: false,
        requestSoundPermission: false,
      ),
    );

    await _local.initialize(
      settings: initialization,
      onDidReceiveNotificationResponse: (response) {
        final orderId = response.payload;
        if (orderId != null && orderId.isNotEmpty) _handleOrderId(orderId);
      },
    );

    final channel = AndroidNotificationChannel(
      _channelId,
      _channelName,
      description: appText(
        'Order and delivery updates from Listro.',
        'የትዕዛዝና የዴሊቨሪ ማሳወቂያዎች ከሊስትሮ።',
      ),
      importance: Importance.max,
      playSound: true,
    );
    await _local
        .resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>()
        ?.createNotificationChannel(channel);
  }

  Future<void> _requestAndroidPermission() async {
    try {
      await _local
          .resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>()
          ?.requestNotificationsPermission();
    } catch (error) {
      debugPrint('Android notification permission unavailable: $error');
    }
  }

  Future<void> _registerCurrentToken() async {
    try {
      // ignore: deprecated_member_use
      final token = await FirebaseMessaging.instance.getToken();
      if (token == null || token.isEmpty) return;
      _token = token;
      await _saveToken(token);
    } catch (error) {
      debugPrint('Push token could not be read: $error');
    }
  }

  Future<void> _saveToken(String token) async {
    try {
      await ApiClient.instance.registerPushToken(token: token, platform: _platform);
    } catch (error) {
      debugPrint('Push token could not be saved: $error');
    }
  }

  String get _platform {
    switch (defaultTargetPlatform) {
      case TargetPlatform.iOS:
        return 'IOS';
      default:
        return 'ANDROID';
    }
  }

  Future<void> _showForeground(RemoteMessage message) async {
    final notification = message.notification;
    final title = notification?.title ??
        message.data['title'] as String? ??
        'Listro';
    final body = notification?.body ?? message.data['body'] as String? ?? '';
    if (title.isEmpty && body.isEmpty) return;
    final localizedTitle = localizeNotificationTitle(title);
    final localizedBody = localizeNotificationMessage(body);

    final orderId = message.data['orderId'];
    final id = message.messageId?.hashCode ??
        DateTime.now().millisecondsSinceEpoch.remainder(1 << 31);

    try {
      await _local.show(
        id: id & 0x7fffffff,
        title: localizedTitle,
        body: localizedBody,
        notificationDetails: NotificationDetails(
          android: AndroidNotificationDetails(
            _channelId,
            _channelName,
            channelDescription: appText(
              'Order and delivery updates from Listro.',
              'የትዕዛዝና የዴሊቨሪ ማሳወቂያዎች ከሊስትሮ።',
            ),
            importance: Importance.max,
            priority: Priority.high,
            playSound: true,
          ),
          iOS: const DarwinNotificationDetails(
            presentAlert: true,
            presentBadge: true,
            presentSound: true,
          ),
        ),
        payload: orderId is String && orderId.isNotEmpty ? orderId : null,
      );
    } catch (error) {
      debugPrint('Foreground notification could not be shown: $error');
    }
  }

  void _handleOpened(RemoteMessage message) {
    final orderId = message.data['orderId'];
    if (orderId is String && orderId.isNotEmpty) _handleOrderId(orderId);
  }

  void _rememberOrder(RemoteMessage message) {
    final orderId = message.data['orderId'];
    if (orderId is String && orderId.isNotEmpty) _pendingOrderId = orderId;
  }

  void _handleOrderId(String orderId) {
    _pendingOrderId = orderId;
    if (!_orderTaps.isClosed) _orderTaps.add(orderId);
  }
}
