import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import 'connectivity.dart';
import 'localization.dart';
import 'models.dart';

class _CacheEntry {
  final dynamic value;
  final DateTime expiresAt;

  const _CacheEntry(this.value, this.expiresAt);

  bool get isExpired => DateTime.now().isAfter(expiresAt);
}

class ApiException implements Exception {
  final String message;
  final int statusCode;

  ApiException(this.message, this.statusCode);

  @override
  String toString() => message;
}

String friendlyError(Object error) {
  if (error is ApiException) return localizeServerError(error.message);
  if (error is SocketException ||
      error is TimeoutException ||
      error is HandshakeException ||
      error is http.ClientException) {
    return appText(
      'No internet connection. Check your connection and try again.',
      'የኢንተርኔት ግንኙነት የለም። ግንኙነትዎን ያረጋግጡ እና እንደገና ይሞክሩ።',
    );
  }
  return appText(
    'Something went wrong. Please try again.',
    'የተሳሰበ ችግር ተፈጥሯል። እባክዎ እንደገና ይሞክሩ።',
  );
}

class ApiClient {
  ApiClient._();

  static final ApiClient instance = ApiClient._();

  static const String baseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'https://listro-mobile-app-cross-platform.vercel.app/api/v1',
  );

  static const String _tokenKey = 'listro_token';
  static const String _refreshTokenKey = 'listro_refresh_token';
  static const String _userKey = 'listro_user';
  static const String _branchKey = 'listro_branch_id';

  final ValueNotifier<int> sessionRevision = ValueNotifier<int>(0);

  String? _token;
  String? _refreshToken;
  SessionUser? _user;
  Future<bool>? _refreshing;

  // Short-lived, per-user in-memory cache for list/detail GETs. Keys include the
  // signed-in user and full path so switching accounts can never reuse another
  // user's data. Writes always clear it.
  final Map<String, _CacheEntry> _getCache = <String, _CacheEntry>{};
  static const Duration _cacheTtl = Duration(seconds: 20);

  String? get token => _token;
  String? get refreshToken => _refreshToken;
  SessionUser? get user => _user;
  bool get isSignedIn => _token != null && _token!.isNotEmpty;

  Future<void> init() async {
    final prefs = await SharedPreferences.getInstance();
    _token = prefs.getString(_tokenKey);
    _refreshToken = prefs.getString(_refreshTokenKey);
    final userJson = prefs.getString(_userKey);
    if (userJson != null && userJson.isNotEmpty) {
      try {
        _user = SessionUser.fromJson(jsonDecode(userJson) as Map<String, dynamic>);
      } catch (_) {
        _user = null;
      }
    }
    if (isSignedIn) {
      try {
        final me = await get('/me').timeout(const Duration(seconds: 8))
            as Map<String, dynamic>;
        await _saveSession(_token!, _refreshToken, _sessionUserFromMe(me));
      } catch (_) {}
    }
  }

  Map<String, dynamic> _sessionUserFromMe(Map<String, dynamic> me) {
    final customer = me['customer'] as Map<String, dynamic>?;
    final employee = me['employee'] as Map<String, dynamic>?;
    final memberships = employee?['branchMemberships'] as List<dynamic>? ?? [];
    return <String, dynamic>{
      'id': me['id'],
      'firstName': me['firstName'],
      'lastName': me['lastName'],
      'email': me['email'],
      'role': me['role'],
      'phone': me['phone'],
      'customerId': customer?['id'],
      'preferredBranchId': customer?['preferredBranchId'],
      'employeeId': employee?['id'],
      'branchIds': memberships
          .map((item) => (item as Map<String, dynamic>)['branchId'])
          .whereType<String>()
          .toList(),
    };
  }

  Future<void> _saveSession(String token, String? refreshToken, dynamic user) async {
    _clearGetCache();
    _token = token;
    if (refreshToken != null && refreshToken.isNotEmpty) {
      _refreshToken = refreshToken;
    }
    if (user is Map<String, dynamic>) {
      _user = SessionUser.fromJson(user['user'] is Map<String, dynamic>
          ? user['user'] as Map<String, dynamic>
          : user);
    }
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_tokenKey, token);
    if (_refreshToken != null) {
      await prefs.setString(_refreshTokenKey, _refreshToken!);
    }
    if (_user != null) await prefs.setString(_userKey, jsonEncode(_user!.toJson()));
    sessionRevision.value++;
  }

  Future<void> _clearSession() async {
    _clearGetCache();
    _token = null;
    _refreshToken = null;
    _user = null;
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_tokenKey);
    await prefs.remove(_refreshTokenKey);
    await prefs.remove(_userKey);
    await prefs.remove(_branchKey);
    sessionRevision.value++;
  }

  Future<bool> refreshSession() => _refreshAccessToken();

  Future<bool> _refreshAccessToken() async {
    final pending = _refreshing;
    if (pending != null) return pending;
    final attempt = _rotateToken();
    _refreshing = attempt;
    try {
      return await attempt;
    } finally {
      _refreshing = null;
    }
  }

  Future<bool> _rotateToken() async {
    final refreshToken = _refreshToken;
    if (refreshToken == null || refreshToken.isEmpty) return false;
    try {
      final result = await _request(
        'POST',
        '/auth/refresh',
        body: <String, String>{'refreshToken': refreshToken},
        authenticated: false,
        retry: false,
      ) as Map<String, dynamic>;
      final accessToken = result['accessToken'] as String?;
      if (accessToken == null || accessToken.isEmpty) return false;
      await _saveSession(accessToken, result['refreshToken'] as String?, _user?.toJson());
      return true;
    } catch (_) {
      return false;
    }
  }

  Future<void> logout() async {
    final token = _token;
    final refreshToken = _refreshToken;
    await _clearSession();
    if (token != null && token.isNotEmpty && refreshToken != null) {
      () async {
        try {
          await http
              .post(
                _uri('/auth/logout'),
                headers: <String, String>{
                  'Accept': 'application/json',
                  'Content-Type': 'application/json',
                  'Authorization': 'Bearer $token',
                },
                body: jsonEncode(<String, String>{'refreshToken': refreshToken}),
              )
              .timeout(const Duration(seconds: 8));
        } catch (_) {}
      }();
    }
  }

  Uri _uri(String path) => Uri.parse('$baseUrl$path');

  Map<String, String> _headers({bool authenticated = true}) {
    final headers = <String, String>{
      'Accept': 'application/json',
      'Content-Type': 'application/json',
    };
    if (authenticated && _token != null) {
      headers['Authorization'] = 'Bearer $_token';
    }
    return headers;
  }

  dynamic _decode(http.Response response) {
    if (response.body.isEmpty) return null;
    try {
      return jsonDecode(response.body);
    } catch (_) {
      return response.body;
    }
  }

  String _message(dynamic decoded, int statusCode) {
    if (decoded is Map<String, dynamic>) {
      final message = decoded['message'];
      if (message is List) return localizeServerError(message.join(', '));
      if (message != null) return localizeServerError(message.toString());
    }
    return appText(
      'Request failed ($statusCode)',
      'ጥያቄው አልተሳካም ($statusCode)',
    );
  }

  Future<dynamic> _request(
    String method,
    String path, {
    Object? body,
    bool authenticated = true,
    bool retry = true,
  }) async {
    if (method != 'GET') _clearGetCache();
    final watch = Stopwatch()..start();
    try {
      final request = http.Request(method, _uri(path))
        ..headers.addAll(_headers(authenticated: authenticated));
      if (body != null) request.body = jsonEncode(body);
      final streamed = await request.send().timeout(const Duration(seconds: 20));
      final response = await http.Response.fromStream(streamed);
      ConnectivityService.instance.reportResponse(watch.elapsed);

      final decoded = _decode(response);
      final unauthorized = response.statusCode == 401;
      if (unauthorized &&
          authenticated &&
          retry &&
          !path.startsWith('/auth/') &&
          await _refreshAccessToken()) {
        return _request(method, path, body: body, authenticated: authenticated, retry: false);
      }
      if (response.statusCode < 200 || response.statusCode >= 300) {
        if (unauthorized) await _clearSession();
        throw ApiException(_message(decoded, response.statusCode), response.statusCode);
      }
      return decoded;
    } on ApiException {
      rethrow;
    } on TimeoutException {
      ConnectivityService.instance.reportTimeout();
      throw ApiException(
        appText(
          'No internet connection. The request timed out. Check your connection and try again.',
          'የኢንተርኔት ግንኙነት የለም። ጥያቄው ጊዜው አልፎበታል። ግንኙነትዎን ያረጋግጡ እና እንደገና ይሞክሩ።',
        ),
        0,
      );
    } on SocketException {
      ConnectivityService.instance.reportNetworkError();
      throw ApiException(
        appText(
          'No internet connection. Check your connection and try again.',
          'የኢንተርኔት ግንኙነት የለም። ግንኙነትዎን ያረጋግጡ እና እንደገና ይሞክሩ።',
        ),
        0,
      );
    } on HandshakeException {
      ConnectivityService.instance.reportNetworkError();
      throw ApiException(
        appText(
          'Secure connection failed. Check your internet connection and try again.',
          'ደህንነቱ የተጠበቀ ግንኙነት አልተሳካም። የኢንተርኔት ግንኙነትዎን ያረጋግጡ እና እንደገና ይሞክሩ።',
        ),
        0,
      );
    } on http.ClientException {
      ConnectivityService.instance.reportNetworkError();
      throw ApiException(
        appText(
          'No internet connection. Check your connection and try again.',
          'የኢንተርኔት ግንኙነት የለም። ግንኙነትዎን ያረጋግጡ እና እንደገና ይሞክሩ።',
        ),
        0,
      );
    }
  }

  void _clearGetCache() => _getCache.clear();
  void clearGetCache() => _clearGetCache();

  Future<dynamic> get(String path) async {
    final key = '${_user?.id ?? 'guest'}|$path';
    final cached = _getCache[key];
    if (cached != null && !cached.isExpired) return cached.value;
    final result = await _request('GET', path);
    // Only cache map/list payloads (list endpoints return {items, meta}).
    if (result is Map || result is List) {
      _getCache[key] = _CacheEntry(result, DateTime.now().add(_cacheTtl));
    }
    return result;
  }

  Future<dynamic> post(String path, Object body) async {
    _clearGetCache();
    return _request('POST', path, body: body);
  }

  Future<dynamic> patch(String path, Object body) async {
    _clearGetCache();
    return _request('PATCH', path, body: body);
  }

  Future<void> login(String email, String password) async {
    final result = await _request(
      'POST',
      '/auth/login',
      body: {'email': email, 'password': password},
      authenticated: false,
    ) as Map<String, dynamic>;
    await _saveSession(
      result['accessToken'] as String,
      result['refreshToken'] as String?,
      result,
    );
  }

  Future<void> register({
    required String firstName,
    required String lastName,
    required String email,
    required String phone,
    required String password,
    required String branchId,
    required bool acceptedPolicies,
  }) async {
    final result = await _request(
      'POST',
      '/auth/register',
      body: {
        'firstName': firstName,
        'lastName': lastName,
        'email': email,
        'phone': phone,
        'password': password,
        'branchId': branchId,
        'acceptedPolicies': acceptedPolicies,
      },
      authenticated: false,
    ) as Map<String, dynamic>;
    await _saveSession(
      result['accessToken'] as String,
      result['refreshToken'] as String?,
      result,
    );
    await rememberBranch(branchId);
  }

  Future<SessionUser?> refreshMe() async {
    if (!isSignedIn) return null;
    final me = await get('/me') as Map<String, dynamic>;
    final user = SessionUser.fromJson(_sessionUserFromMe(me));
    _user = user;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_userKey, jsonEncode(user.toJson()));
    sessionRevision.value++;
    return user;
  }

  Future<void> updateProfile({
    required String firstName,
    String? lastName,
    String? phone,
  }) async {
    await patch('/me', {
      'firstName': firstName,
      if (lastName != null) 'lastName': lastName,
      if (phone != null && phone.isNotEmpty) 'phone': phone,
    });
    await refreshMe();
  }

  Future<void> changePassword({
    required String currentPassword,
    required String newPassword,
  }) async {
    await post('/auth/change-password', {
      'currentPassword': currentPassword,
      'newPassword': newPassword,
    });
  }

  Future<void> deleteMyAccount({required String currentPassword}) async {
    await post('/me/delete-account', {
      'currentPassword': currentPassword,
      'confirmation': 'DELETE',
    });
    await _clearSession();
  }

  List<dynamic> _items(dynamic result) {
    if (result is List<dynamic>) return result;
    if (result is Map<String, dynamic> && result['items'] is List<dynamic>) {
      return result['items'] as List<dynamic>;
    }
    return const <dynamic>[];
  }

  Future<List<PromotionModel>> promotions() async {
    final data = await _request('GET', '/promotions/active', authenticated: false) as List<dynamic>;
    return data.map((json) => PromotionModel.fromJson(json as Map<String, dynamic>)).toList();
  }

  Future<List<ServiceModel>> services({String? branchId, int page = 1, int limit = 10}) async {
    final query = <String, String>{'page': '$page', 'limit': '$limit'};
    if (branchId != null && branchId.isNotEmpty) query['branchId'] = branchId;
    final qs = query.entries.map((e) => '${e.key}=${Uri.encodeQueryComponent(e.value)}').join('&');
    final result = await get('/services?$qs');
    return _items(result)
        .map((item) => ServiceModel.fromJson(item as Map<String, dynamic>))
        .toList();
  }

  Future<List<BranchModel>> branches({String? addressId}) async {
    final query = addressId == null || addressId.isEmpty
        ? ''
        : '?addressId=${Uri.encodeQueryComponent(addressId)}';
    final result = await get('/branches/available$query');
    return _items(result)
        .map((item) => BranchModel.fromJson(item as Map<String, dynamic>))
        .toList();
  }

  /// Active branches available before a customer signs in.
  Future<List<BranchModel>> publicBranches() async {
    final result = await _request('GET', '/branches/public', authenticated: false);
    return _items(result)
        .map((item) => BranchModel.fromJson(item as Map<String, dynamic>))
        .toList();
  }

  Future<String?> savedBranchId() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_branchKey);
  }

  Future<void> rememberBranch(String branchId) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_branchKey, branchId);
  }

  Future<void> setPreferredBranch(String branchId) async {
    await patch('/me/branch', {'branchId': branchId});
    await refreshMe();
    await rememberBranch(branchId);
  }

  Future<List<AddressModel>> addresses({int page = 1, int limit = 10}) async {
    final result = await get('/addresses?page=$page&limit=$limit');
    return _items(result)
        .map((item) => AddressModel.fromJson(item as Map<String, dynamic>))
        .toList();
  }

  Future<List<OrderModel>> orders({
    String? search,
    String? status,
    bool? liveOnly,
    bool? historyOnly,
    bool? includePayments,
    int page = 1,
    int limit = 10,
    String? from,
    String? to,
  }) async {
    final query = <String, String>{'page': '$page', 'limit': '$limit'};
    if (search != null && search.trim().isNotEmpty) {
      query['search'] = Uri.encodeComponent(search.trim());
    }
    if (status != null && status.isNotEmpty) query['status'] = status;
    if (liveOnly == true) query['liveOnly'] = 'true';
    if (historyOnly == true) query['historyOnly'] = 'true';
    if (includePayments == true) query['includePayments'] = 'true';
    if (from != null && from.isNotEmpty) query['from'] = from;
    if (to != null && to.isNotEmpty) query['to'] = to;
    final queryString = query.entries.map((entry) => '${entry.key}=${entry.value}').join('&');
    final result = await get('/orders?$queryString');
    return _items(result)
        .map((item) => OrderModel.fromJson(item as Map<String, dynamic>))
        .toList();
  }

  Future<Map<String, int>> ordersSummary() async {
    final result = await get('/orders?page=1&limit=1&summary=true') as Map<String, dynamic>;
    final summary = result['summary'] as Map<String, dynamic>? ?? const {};
    return summary.map(
      (status, count) => MapEntry(status, int.tryParse(count.toString()) ?? 0),
    );
  }

  Future<OrderModel> order(String id) async {
    final result = await get('/orders/$id') as Map<String, dynamic>;
    return OrderModel.fromJson(result, detailed: true);
  }

  Future<OrderModel> createOrder({
    required String pickupAddressId,
    required String returnAddressId,
    required String branchId,
    required List<Map<String, dynamic>> items,
    String? customerNotes,
  }) async {
    final result = await post('/orders', {
      'pickupAddressId': pickupAddressId,
      'returnAddressId': returnAddressId,
      'branchId': branchId,
      'items': items,
      if (customerNotes != null && customerNotes.isNotEmpty) 'customerNotes': customerNotes,
    }) as Map<String, dynamic>;
    return order(result['id'] as String);
  }

  Future<void> cancelOrder(String id, String reason) async {
    await post('/orders/$id/cancel', {'reason': reason});
  }

  Future<AddressModel> createAddress({
    required String label,
    required String addressLine,
    required String city,
    String? subCity,
    String? phone,
    bool isDefault = false,
  }) async {
    final result = await post('/addresses', {
      'label': label,
      'addressLine': addressLine,
      'city': city,
      if (subCity != null && subCity.isNotEmpty) 'subCity': subCity,
      if (phone != null && phone.isNotEmpty) 'phone': phone,
      'isDefault': isDefault,
    }) as Map<String, dynamic>;
    return AddressModel.fromJson(result);
  }

  Future<void> confirmOrder(String id, {String? reason}) async {
    await post('/orders/$id/confirm', {if (reason != null) 'reason': reason});
  }

  Future<void> rejectOrder(String id, String reason) async {
    await post('/orders/$id/reject', {'reason': reason});
  }

  Future<PaymentRequirements> paymentRequirements(String orderId) async {
    final result = await get('/orders/$orderId/payment-requirements') as Map<String, dynamic>;
    return PaymentRequirements.fromJson(result);
  }

  Future<List<PaymentModel>> payments(String orderId, {int page = 1, int limit = 10}) async {
    final result = await get('/orders/$orderId/payments?page=$page&limit=$limit');
    return _items(result)
        .map((item) => PaymentModel.fromJson(item as Map<String, dynamic>))
        .toList();
  }

  Future<PaymentModel> recordPayment(
    String orderId, {
    required double amount,
    required String method,
    required String kind,
    required String reference,
    required String receiptAssetId,
    String? notes,
  }) async {
    final result = await post('/orders/$orderId/payments', {
      'amount': amount,
      'method': method,
      'kind': kind,
      'transactionReference': reference,
      'receiptAssetId': receiptAssetId,
      if (notes != null && notes.isNotEmpty) 'notes': notes,
    }) as Map<String, dynamic>;
    return PaymentModel.fromJson(result);
  }

  Future<Map<String, dynamic>> signReceiptUpload({
    required String fileName,
    required String contentType,
    required int sizeBytes,
  }) async {
    return await post('/uploads/sign', {
      'fileName': fileName,
      'contentType': contentType,
      'sizeBytes': sizeBytes,
      'entityType': 'PAYMENT_RECEIPT',
    }) as Map<String, dynamic>;
  }

  Future<void> uploadToSignedUrl(
    String uploadUrl,
    List<int> bytes,
    String contentType,
  ) async {
    final watch = Stopwatch()..start();
    try {
      final response = await http
          .put(
            Uri.parse(uploadUrl),
            headers: <String, String>{'Content-Type': contentType},
            body: bytes,
          )
          .timeout(const Duration(seconds: 60));
      ConnectivityService.instance.reportResponse(watch.elapsed);
      if (response.statusCode < 200 || response.statusCode >= 300) {
        throw ApiException(
          appText('Receipt upload failed', 'ደረሰኝ መስቀል አልተሳካም'),
          response.statusCode,
        );
      }
    } on ApiException {
      rethrow;
    } on TimeoutException {
      ConnectivityService.instance.reportTimeout();
      throw ApiException(
        appText(
          'Upload timed out. Check your connection and try again.',
          'መስቀሉ ጊዜው አልፎበታል። ግንኙነትዎን ያረጋግጡ እና እንደገና ይሞክሩ።',
        ),
        0,
      );
    } on SocketException {
      ConnectivityService.instance.reportNetworkError();
      throw ApiException(
        appText(
          'No internet connection. Check your connection and try again.',
          'የኢንተርኔት ግንኙነት የለም። ግንኙነትዎን ያረጋግጡ እና እንደገና ይሞክሩ።',
        ),
        0,
      );
    } on HandshakeException {
      ConnectivityService.instance.reportNetworkError();
      throw ApiException(
        appText(
          'Secure connection failed. Check your internet connection and try again.',
          'ደህንነቱ የተጠበቀ ግንኙነት አልተሳካም። የኢንተርኔት ግንኙነትዎን ያረጋግጡ እና እንደገና ይሞክሩ።',
        ),
        0,
      );
    } on http.ClientException {
      ConnectivityService.instance.reportNetworkError();
      throw ApiException(
        appText(
          'No internet connection. Check your connection and try again.',
          'የኢንተርኔት ግንኙነት የለም። ግንኙነትዎን ያረጋግጡ እና እንደገና ይሞክሩ።',
        ),
        0,
      );
    }
  }

  Future<String> signedFileUrl(String assetId) async {
    final result = await get('/uploads/$assetId/url') as Map<String, dynamic>;
    return result['url'] as String? ?? '';
  }

  Future<void> verifyPayment(
    String paymentId, {
    String status = 'COMPLETED',
    String? notes,
  }) async {
    await post('/payments/$paymentId/verify', {
      'status': status,
      if (notes != null && notes.isNotEmpty) 'notes': notes,
    });
  }

  Future<SupportContact> supportContact() async {
    final result = await get('/support/contact') as Map<String, dynamic>;
    return SupportContact.fromJson(result);
  }

  Future<RatingModel?> rating(String orderId) async {
    final result = await get('/orders/$orderId/rating');
    if (result == null) return null;
    return RatingModel.fromJson(result as Map<String, dynamic>);
  }

  Future<RatingModel> submitRating(String orderId, int score, String? comment) async {
    final result = await post('/orders/$orderId/rating', {
      'score': score,
      if (comment != null && comment.isNotEmpty) 'comment': comment,
    }) as Map<String, dynamic>;
    return RatingModel.fromJson(result);
  }

  Future<List<DeliveryModel>> myDeliveries({
    int page = 1,
    int limit = 10,
    String? status,
    String? from,
    String? to,
    bool? activeOnly,
  }) async {
    final q = <String>[
      'page=$page',
      'limit=$limit',
      if (status != null && status.isNotEmpty) 'status=${Uri.encodeQueryComponent(status)}',
      if (from != null && from.isNotEmpty) 'from=${Uri.encodeQueryComponent(from)}',
      if (to != null && to.isNotEmpty) 'to=${Uri.encodeQueryComponent(to)}',
      if (activeOnly == true) 'activeOnly=true',
    ].join('&');
    final result = await get('/deliveries/my?$q');
    return _items(result).map((item) => DeliveryModel.fromJson(item as Map<String, dynamic>)).toList();
  }

  Future<List<DeliveryModel>> orderDeliveries(String orderId, {int page = 1, int limit = 10}) async {
    final result = await get('/orders/$orderId/deliveries?page=$page&limit=$limit');
    return _items(result).map((item) => DeliveryModel.fromJson(item as Map<String, dynamic>)).toList();
  }

  Future<void> updateDeliveryStatus(
    String deliveryId,
    String status, {
    String? notes,
    String? reason,
  }) async {
    await patch('/deliveries/$deliveryId/status', {
      'status': status,
      if (notes != null && notes.isNotEmpty) 'notes': notes,
      if (reason != null && reason.isNotEmpty) 'reason': reason,
    });
  }

  Future<DeliveryModel> assignPickup(String orderId, String employeeId) async {
    final result = await post('/orders/$orderId/deliveries/pickup', {'employeeId': employeeId})
        as Map<String, dynamic>;
    return DeliveryModel.fromJson(result);
  }

  Future<DeliveryModel> createReturn(String orderId, {String? employeeId}) async {
    final result = await post('/orders/$orderId/deliveries/return', {
      if (employeeId != null) 'employeeId': employeeId,
    }) as Map<String, dynamic>;
    return DeliveryModel.fromJson(result);
  }

  Future<List<WashingTaskModel>> myTasks({
    int page = 1,
    int limit = 10,
    String? status,
    String? from,
    String? to,
    bool? activeOnly,
  }) async {
    final q = <String>[
      'page=$page',
      'limit=$limit',
      if (status != null && status.isNotEmpty) 'status=${Uri.encodeQueryComponent(status)}',
      if (from != null && from.isNotEmpty) 'from=${Uri.encodeQueryComponent(from)}',
      if (to != null && to.isNotEmpty) 'to=${Uri.encodeQueryComponent(to)}',
      if (activeOnly == true) 'activeOnly=true',
    ].join('&');
    final result = await get('/washing-tasks/my?$q');
    return _items(result).map((item) => WashingTaskModel.fromJson(item as Map<String, dynamic>)).toList();
  }

  Future<List<WashingTaskModel>> centerTasks({
    int page = 1,
    int limit = 10,
    String? status,
    String? from,
    String? to,
    bool? activeOnly,
    bool? unassigned,
  }) async {
    final q = <String>[
      'page=$page',
      'limit=$limit',
      if (status != null && status.isNotEmpty) 'status=${Uri.encodeQueryComponent(status)}',
      if (from != null && from.isNotEmpty) 'from=${Uri.encodeQueryComponent(from)}',
      if (to != null && to.isNotEmpty) 'to=${Uri.encodeQueryComponent(to)}',
      if (activeOnly == true) 'activeOnly=true',
      if (unassigned == true) 'unassigned=true',
    ].join('&');
    final result = await get('/washing-tasks/center?$q');
    return _items(result).map((item) => WashingTaskModel.fromJson(item as Map<String, dynamic>)).toList();
  }

  Future<void> assignTask(String taskId, String operatorId) async {
    await post('/washing-tasks/$taskId/assign', {'operatorId': operatorId});
  }

  Future<void> updateTaskStatus(String taskId, String status, {String? notes}) async {
    await patch('/washing-tasks/$taskId/status', {
      'status': status,
      if (notes != null && notes.isNotEmpty) 'notes': notes,
    });
  }

  Future<void> markOrderReady(String orderId) async {
    await post('/orders/$orderId/ready', {});
  }

  Future<List<EmployeeModel>> employees({String? role}) async {
    final result = await get('/employees?limit=100${role == null ? '' : '&role=$role'}')
        as Map<String, dynamic>;
    final items = result['items'] as List<dynamic>? ?? [];
    return items.map((item) => EmployeeModel.fromJson(item as Map<String, dynamic>)).toList();
  }

  Future<int> unreadCount() async {
    final result = await get('/notifications?limit=1') as Map<String, dynamic>;
    return int.tryParse(result['unreadCount']?.toString() ?? '0') ?? 0;
  }

  Future<List<AppNotification>> notifications({int page = 1, int limit = 10}) async {
    final result = await get('/notifications?page=$page&limit=$limit');
    final items = _items(result);
    return items
        .map((item) => AppNotification.fromJson(item as Map<String, dynamic>))
        .toList();
  }

  Future<void> markNotificationRead(String id) async {
    await _request('PATCH', '/notifications/$id/read');
  }

  Future<void> markAllNotificationsRead() async {
    await _request('PATCH', '/notifications/read-all');
  }

  Future<int> clearNotifications() async {
    final result = await _request('DELETE', '/notifications') as Map<String, dynamic>?;
    return int.tryParse(result?['removed']?.toString() ?? '0') ?? 0;
  }

  Future<void> registerPushToken({
    required String token,
    required String platform,
  }) async {
    await post('/push/subscribe', {
      'platform': platform,
      'token': token,
    });
  }

  Future<void> unregisterPushToken(String token) async {
    await post('/push/unsubscribe', {'token': token});
  }

  Future<void> sendTestPush() async {
    await post('/push/test', {});
  }
}
