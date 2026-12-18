import 'dart:async';

import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import '../api.dart';
import '../localization.dart';
import '../models.dart';
import '../realtime.dart';
import '../roles.dart';
import '../theme.dart';
import '../widgets.dart';
import 'payment_screen.dart';

class OrderDetailScreen extends StatefulWidget {
  final String orderId;

  const OrderDetailScreen({super.key, required this.orderId});

  @override
  State<OrderDetailScreen> createState() => _OrderDetailScreenState();
}

class _OrderDetailScreenState extends State<OrderDetailScreen> {
  static const int _pageSize = 10;
  late Future<void> _loading;
  OrderModel? _order;
  PaymentRequirements? _requirements;
  List<PaymentModel> _payments = [];
  RatingModel? _rating;
  List<DeliveryModel> _deliveries = [];
  List<EmployeeModel> _deliveryEmployees = [];
  SupportContact? _support;
  StreamSubscription<RealtimeEvent>? _realtimeSub;
  String? _selectedDeliveryId;
  String? _error;
  bool _busy = false;
  int _paymentsPage = 0;
  int _deliveriesPage = 0;
  bool _paymentsHasMore = false;
  bool _deliveriesHasMore = false;
  bool _loadingMorePayments = false;
  bool _loadingMoreDeliveries = false;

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

  bool get _isManager => AppRole.isManager(ApiClient.instance.user?.role ?? AppRole.customer);

  Future<PaymentRequirements?> _requirementsOrNull(String orderId) async {
    try {
      return await ApiClient.instance.paymentRequirements(orderId);
    } catch (_) {
      return null;
    }
  }

  Future<List<PaymentModel>> _paymentsOrEmpty(String orderId) async {
    try {
      return await ApiClient.instance.payments(
        orderId,
        page: 1,
        limit: _pageSize,
      );
    } catch (_) {
      return <PaymentModel>[];
    }
  }

  Future<RatingModel?> _ratingOrNull(String orderId) async {
    try {
      return await ApiClient.instance.rating(orderId);
    } catch (_) {
      return null;
    }
  }

  Future<List<DeliveryModel>> _deliveriesOrEmpty(String orderId) async {
    try {
      return await ApiClient.instance.orderDeliveries(
        orderId,
        page: 1,
        limit: _pageSize,
      );
    } catch (_) {
      return <DeliveryModel>[];
    }
  }

  Future<List<EmployeeModel>> _deliveryEmployeesOrEmpty() async {
    try {
      return await ApiClient.instance.employees(role: AppRole.delivery);
    } catch (_) {
      return <EmployeeModel>[];
    }
  }

  Future<SupportContact?> _supportOrNull() async {
    try {
      return await ApiClient.instance.supportContact();
    } catch (_) {
      return null;
    }
  }

  Future<void> _load() async {
    final manager = _isManager;
    try {
      final results = await Future.wait<dynamic>([
        ApiClient.instance.order(widget.orderId),
        _requirementsOrNull(widget.orderId),
        _paymentsOrEmpty(widget.orderId),
        _ratingOrNull(widget.orderId),
        _deliveriesOrEmpty(widget.orderId),
        if (manager) _deliveryEmployeesOrEmpty(),
        _supportOrNull(),
      ]);
      if (!mounted) return;
      setState(() {
        _order = results[0] as OrderModel;
        _requirements = results[1] as PaymentRequirements?;
        final payments = results[2] as List<PaymentModel>;
        _payments = payments;
        _paymentsPage = 1;
        _paymentsHasMore = payments.length >= _pageSize;
        _rating = results[3] as RatingModel?;
        final deliveries = results[4] as List<DeliveryModel>;
        _deliveries = deliveries;
        _deliveriesPage = 1;
        _deliveriesHasMore = deliveries.length >= _pageSize;
        _deliveryEmployees = manager
            ? results[5] as List<EmployeeModel>
            : <EmployeeModel>[];
        _support = results[manager ? 6 : 5] as SupportContact?;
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
    }
  }

  Future<void> _loadMorePayments() async {
    if (_loadingMorePayments || !_paymentsHasMore) return;
    setState(() => _loadingMorePayments = true);
    try {
      final nextPage = _paymentsPage + 1;
      final more = await ApiClient.instance.payments(
        widget.orderId,
        page: nextPage,
        limit: _pageSize,
      );
      if (!mounted) return;
      setState(() {
        final existing = _payments.map((payment) => payment.id).toSet();
        _payments = [
          ..._payments,
          ...more.where((payment) => !existing.contains(payment.id)),
        ];
        _paymentsPage = nextPage;
        _paymentsHasMore = more.length >= _pageSize;
      });
    } catch (error) {
      _showMessage(friendlyError(error), error: true);
    } finally {
      if (mounted) setState(() => _loadingMorePayments = false);
    }
  }

  Future<void> _loadMoreDeliveries() async {
    if (_loadingMoreDeliveries || !_deliveriesHasMore) return;
    setState(() => _loadingMoreDeliveries = true);
    try {
      final nextPage = _deliveriesPage + 1;
      final more = await ApiClient.instance.orderDeliveries(
        widget.orderId,
        page: nextPage,
        limit: _pageSize,
      );
      if (!mounted) return;
      setState(() {
        final existing = _deliveries.map((delivery) => delivery.id).toSet();
        _deliveries = [
          ..._deliveries,
          ...more.where((delivery) => !existing.contains(delivery.id)),
        ];
        _deliveriesPage = nextPage;
        _deliveriesHasMore = more.length >= _pageSize;
      });
    } catch (error) {
      _showMessage(friendlyError(error), error: true);
    } finally {
      if (mounted) setState(() => _loadingMoreDeliveries = false);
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

  Future<void> _openReceipt(String assetId) async {
    try {
      final url = await ApiClient.instance.signedFileUrl(assetId);
      if (url.isEmpty) throw ApiException(AppStrings.current.t('Receipt link is unavailable', 'የደረሰኝ ሊንክ አይገኝም'), 404);
      final opened = await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
      if (!opened) throw ApiException(AppStrings.current.t('Could not open receipt', 'ደረሰኙን መክፈት አልተቻለም'), 400);
    } catch (error) {
      _showMessage(friendlyError(error), error: true);
    }
  }

  Future<void> _run(Future<void> Function() action, String success, {bool pop = false}) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await action();
      await _load();
      if (!mounted) return;
      _showMessage(success);
      if (pop) Navigator.of(context).pop(true);
    } catch (error) {
      _showMessage(friendlyError(error), error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _openPayment(String kind, double amount) async {
    final order = _order;
    if (order == null) return;
    final paid = await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        builder: (_) => PaymentScreen(
          orderId: order.id,
          kind: kind,
          suggestedAmount: amount,
          bookingCode: order.bookingCode,
        ),
      ),
    );
    if (paid == true) {
      final msg = AppStrings.current.t('Payment submitted for verification', 'ክፍያው ለማረጋገጥ ቀርቧል');
      await _load();
      _showMessage(msg);
    }
  }

  Future<void> _rate() async {
    final order = _order;
    if (order == null) return;
    final controller = TextEditingController(text: _rating?.comment ?? '');
    int score = _rating?.score ?? 5;
    final submitted = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (context, setDialogState) => AlertDialog(
          title: Text(AppStrings.of(context).t('Rate your clean', 'ጽዳትዎን ደረጃ ይስጡ')),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(AppStrings.of(context).t('How was your Listro experience?', 'የListro ተሞክሮዎ እንዴት ነበር?')),
              const SizedBox(height: 12),
              Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  for (var value = 1; value <= 5; value++)
                    IconButton(
                      onPressed: () => setDialogState(() => score = value),
                      icon: Icon(
                        value <= score ? Icons.star_rounded : Icons.star_border_rounded,
                        color: value <= score ? Colors.amber : AppColors.muted,
                        size: 34,
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 8),
              TextField(
                controller: controller,
                maxLines: 3,
                decoration: InputDecoration(labelText: AppStrings.of(context).t('Comment (optional)', 'አስተያየት (አማራጭ)')),
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(dialogContext).pop(false),
              child: Text(AppStrings.of(context).t('Not now', 'አሁን አይደለም')),
            ),
            FilledButton(
              onPressed: () => Navigator.of(dialogContext).pop(true),
              child: Text(AppStrings.of(context).t('Submit rating', 'ደረጃ አስገባ')),
            ),
          ],
        ),
      ),
    );
    if (submitted != true) return;
    final thanks = AppStrings.current.t('Thank you for your feedback', 'ለአስተያየትዎ እናመሰግናለን');
    await _run(
      () async {
        await ApiClient.instance.submitRating(order.id, score, controller.text.trim());
      },
      thanks,
    );
  }

  Future<void> _rejectPayment(PaymentModel payment) async {
    final controller = TextEditingController();
    final reason = await showDialog<String>(
      context: context,
      builder: (dialogContext) {
        var errorText = '';
        return StatefulBuilder(
          builder: (context, setDialogState) => AlertDialog(
            title: Text(AppStrings.of(context).t('Reject payment', 'ክፍያ ውድቅ አድርግ')),
            content: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                TextField(
                  controller: controller,
                  autofocus: true,
                  maxLines: 3,
                  decoration: InputDecoration(
                    labelText: AppStrings.of(context).t('Reason', 'ምክንያት'),
                    hintText: AppStrings.of(context).t('Explain why this payment could not be verified', 'ይህ ክፍያ ለምን ሊረጋገጥ እንዳልቻለ ያብራሩ'),
                  ),
                ),
                if (errorText.isNotEmpty) ...[
                  const SizedBox(height: 8),
                  Text(
                    errorText,
                    style: const TextStyle(color: AppColors.rose, fontSize: 12),
                  ),
                ],
              ],
            ),
            actions: [
              TextButton(
                onPressed: () => Navigator.of(dialogContext).pop(),
                child: Text(AppStrings.of(context).t('Cancel', 'ሰርዝ')),
              ),
              FilledButton(
                onPressed: () {
                  final value = controller.text.trim();
                  if (value.length < 3) {
                    setDialogState(
                      () => errorText = AppStrings.of(context).t('Enter at least 3 characters', 'ቢያንስ 3 ቁምፊዎች ያስገቡ'),
                    );
                    return;
                  }
                  Navigator.of(dialogContext).pop(value);
                },
                child: Text(AppStrings.of(context).t('Reject payment', 'ክፍያ ውድቅ አድርግ')),
              ),
            ],
          ),
        );
      },
    );
    controller.dispose();
    if (reason == null || reason.length < 3) return;
    await _run(
      () => ApiClient.instance.verifyPayment(
        payment.id,
        status: 'FAILED',
        notes: reason,
      ),
      'Payment rejected',
    );
  }

  Future<void> _cancel() async {
    final order = _order;
    if (order == null) return;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(AppStrings.of(context).t('Cancel this order?', 'ይህ ትዕዛዝ ይሰረዝ?')),
        content: Text(
          _isManager
              ? AppStrings.of(context).t('Order ${order.bookingCode} will be cancelled and the customer notified.', 'ትዕዛዝ ${order.bookingCode} ይሰረዛል እና ደንበኛው ያሳወቃል።')
              : AppStrings.of(context).t('You can cancel only while the order is waiting for confirmation.', 'ትዕዛዙ ማረጋገጫ እየጠበቀ ሳለ ብቻ መሰረዝ ይችላሉ።'),
        ),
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
    final cancelledBy = _isManager
        ? AppStrings.current.t('Cancelled by manager', 'በአስተዳዳሪ ተሰርዟል')
        : AppStrings.current.t('Cancelled by customer', 'በደንበኛ ተሰርዟል');
    final cancelledMsg = AppStrings.current.t('Order cancelled', 'ትዕዛዙ ተሰርዟል');
    await _run(
      () => ApiClient.instance.cancelOrder(
        order.id,
        cancelledBy,
      ),
      cancelledMsg,
      pop: true,
    );
  }

  @override
  Widget build(BuildContext context) {
    final role = ApiClient.instance.user?.role ?? AppRole.customer;
    return Scaffold(
      appBar: AppBar(
        title: Text(AppStrings.of(context).t('Order detail', 'የትዕዛዝ ዝርዝር')),
        actions: const [
          Padding(
            padding: EdgeInsets.only(right: 12),
            child: ConnectionIndicator(),
          ),
        ],
      ),
      body: FutureBuilder<void>(
        future: _loading,
        builder: (context, snapshot) {
          final order = _order;
          if (order == null) {
            return RefreshIndicator(
              onRefresh: () => refreshWithFeedback(context, _load),
              child: ListView(
                padding: const EdgeInsets.fromLTRB(18, 8, 18, 32),
                children: [
                  if (_error != null)
                    InlineError(
                      message: _error!,
                      onRetry: () => setState(() => _loading = _load()),
                    ),
                  const _OrderDetailSkeleton(),
                ],
              ),
            );
          }
          final requirements = _requirements;
          final cancellable = _isManager
              ? !['DELIVERED', 'CANCELLED', 'REJECTED'].contains(order.status)
              : ['PLACED', 'CONFIRMED'].contains(order.status);
          final hasReturn = _deliveries.any((delivery) => delivery.type == 'RETURN');
          final selectedDelivery = _deliveryEmployees.isEmpty
              ? null
              : _deliveryEmployees.firstWhere(
                  (employee) => employee.id == _selectedDeliveryId,
                  orElse: () => _deliveryEmployees.first,
                );
          final pendingPayments =
              _payments.where((payment) => payment.isPending).toList();
          final failedPayments =
              _payments.where((payment) => payment.isFailed).toList();
          final pendingDeposit =
              pendingPayments.any((payment) => payment.isDeposit);
          final pendingFinal =
              pendingPayments.any((payment) => !payment.isDeposit);
          final support = _support ?? SupportContact.fallback;
          final showSupport = pendingPayments.isNotEmpty ||
              failedPayments.isNotEmpty ||
              ['REJECTED', 'CANCELLED'].contains(order.status);

          return RefreshIndicator(
            onRefresh: () => refreshWithFeedback(context, _load),
            child: ListView(
              padding: const EdgeInsets.fromLTRB(18, 8, 18, 32),
              children: [
                Container(
                  padding: const EdgeInsets.all(20),
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(24),
                    gradient: const LinearGradient(
                      colors: [AppColors.navy, Color(0xFF273556)],
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                    ),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Text(
                            order.bookingCode,
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 20,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                          const Spacer(),
                          StatusPill(status: order.status),
                        ],
                      ),
                      const SizedBox(height: 16),
                      Text(
                        money(order.totalAmount, currency: order.currency),
                        style: const TextStyle(color: Colors.white, fontSize: 28, fontWeight: FontWeight.w800),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        'Placed ${shortDate(order.placedAt)} · ${order.branchName}',
                        style: const TextStyle(color: Color(0xFFB9C5DA), fontSize: 12),
                      ),
                    ],
                  ),
                ),
                if (_error != null) ...[
                  const SizedBox(height: 12),
                  Text(_error!, style: const TextStyle(color: AppColors.rose, fontSize: 12)),
                ],
                if (role == AppRole.delivery) ...[
                  const SizedBox(height: 20),
                  _DeliveryCustomerCard(order: order, deliveries: _deliveries),
                ],
                const SizedBox(height: 20),
                _ActionSection(
                  busy: _busy,
                  buttons: [
                    if (role == AppRole.customer &&
                        requirements != null &&
                        !requirements.depositComplete &&
                        !pendingDeposit &&
                        !['REJECTED', 'CANCELLED'].contains(order.status))
                      _ActionButton(
                        label: AppStrings.of(context).t('Pay 50% deposit', '50% ቅድመ ክፍያ ይክፈሉ'),
                        icon: Icons.payment_rounded,
                        onPressed: () => _openPayment(
                          'DEPOSIT',
                          requirements.depositMissing > 0
                              ? requirements.depositMissing
                              : requirements.depositRequired,
                        ),
                      ),
                    if (role == AppRole.customer &&
                        ['READY_FOR_DELIVERY', 'OUT_FOR_DELIVERY', 'DELIVERED']
                            .contains(order.status) &&
                        requirements != null &&
                        requirements.depositComplete &&
                        !requirements.fullyPaid &&
                        !pendingFinal &&
                        !['REJECTED', 'CANCELLED'].contains(order.status))
                      _ActionButton(
                        label: AppStrings.of(context).t('Pay final balance', 'ቀሪ ክፍያ ይክፈሉ'),
                        icon: Icons.account_balance_wallet_rounded,
                        onPressed: () => _openPayment('FINAL', requirements.outstanding),
                      ),
                    if (role == AppRole.customer &&
                        order.status == 'DELIVERED' &&
                        (requirements == null || requirements.fullyPaid) &&
                        _rating == null)
                      _ActionButton(
                        label: AppStrings.of(context).t('Rate service', 'አገልግሎቱን ደረጃ ይስጡ'),
                        icon: Icons.star_rounded,
                        onPressed: _rate,
                      ),
                    if (_isManager && order.status == 'PLACED')
                      _ActionButton(
                        label: AppStrings.of(context).t('Confirm order', 'ትዕዛዝ አረጋግጥ'),
                        icon: Icons.check_circle_outline_rounded,
                        enabled: requirements == null || requirements.depositComplete,
                        onPressed: () async {
                          final confirmed = await showDialog<bool>(
                            context: context,
                            builder: (dialogContext) => AlertDialog(
                              title: Text(AppStrings.of(context).t('Confirm order?', 'ትዕዛዙ ይረጋገጥ?')),
                              content: Text(AppStrings.of(context).t('Confirm this order and continue processing?', 'ይህ ትዕዛዝ ይረጋገጥ እና ሂደቱ ይቀጥል?')),
                              actions: [
                                TextButton(onPressed: () => Navigator.of(dialogContext).pop(false), child: Text(AppStrings.of(context).t('Not now', 'አሁን አይደለም'))),
                                FilledButton(onPressed: () => Navigator.of(dialogContext).pop(true), child: Text(AppStrings.of(context).t('Confirm', 'አረጋግጥ'))),
                              ],
                            ),
                          );
                          if (confirmed != true || !mounted) return;
                          final msg = AppStrings.current.t('Order confirmed', 'ትዕዛዙ ተረጋግጧል');
                          await _run(
                            () => ApiClient.instance.confirmOrder(order.id),
                            msg,
                          );
                        },
                      ),
                    if (_isManager && order.status == 'CONFIRMED') ...[
                      if (_deliveryEmployees.isNotEmpty)
                        DropdownButtonFormField<String>(
                          initialValue: _selectedDeliveryId,
                          isExpanded: true,
                          decoration: InputDecoration(
                            labelText: AppStrings.of(context).t('Delivery person', 'አስረካቢ'),
                            prefixIcon: const Icon(Icons.local_shipping_rounded),
                            border: const OutlineInputBorder(),
                          ),
                          items: [
                            for (final employee in _deliveryEmployees)
                              DropdownMenuItem<String>(
                                value: employee.id,
                                child: Text(
                                  '${employee.name} (${employee.isFree ? AppStrings.of(context).t('Free', 'ነፃ') : '${AppStrings.of(context).t('Busy', 'ስራ ላይ')}${employee.activeDeliveriesCount > 0 ? ' · ${employee.activeDeliveriesCount}' : ''}'})',
                                  overflow: TextOverflow.ellipsis,
                                ),
                              ),
                          ],
                          onChanged: _busy
                              ? null
                              : (id) => setState(() => _selectedDeliveryId = id),
                        ),
                      _ActionButton(
                        label: selectedDelivery == null
                            ? AppStrings.of(context).t('No delivery partner', 'የማድረሻ አጋር የለም')
                            : AppStrings.of(context).t('Assign ${selectedDelivery.name}', '${selectedDelivery.name}ን መድብ'),
                        icon: Icons.local_shipping_rounded,
                        enabled: selectedDelivery != null,
                        onPressed: selectedDelivery == null
                            ? () {}
                            : () => _run(
                                () => ApiClient.instance.assignPickup(
                                  order.id,
                                  selectedDelivery.id,
                                ),
                                AppStrings.of(context).t('Pickup assigned', 'መሰብሰብ ተመድቧል'),
                              ),
                      ),
                    ],
                    if (order.status == 'READY_FOR_DELIVERY' && !hasReturn)
                      _ActionButton(
                        label: AppStrings.of(context).t('Request return delivery', 'የመመለሻ ማድረስ ይጠይቁ'),
                        icon: Icons.delivery_dining_rounded,
                        onPressed: () => _run(
                          () async {
                            await ApiClient.instance.createReturn(
                              order.id,
                              employeeId: selectedDelivery?.id,
                            );
                          },
                          AppStrings.of(context).t('Delivery partner notified', 'አስረካቢው ተነግሯል'),
                        ),
                      ),
                    if ((role == AppRole.operator || _isManager) &&
                        order.status == 'WASHING_COMPLETED')
                      _ActionButton(
                        label: AppStrings.of(context).t('Mark cleaning ready', 'ጽዳት ዝግጁ እንደሆነ ምልክት አድርግ'),
                        icon: Icons.cleaning_services_rounded,
                        onPressed: () async {
                          final confirmed = await showDialog<bool>(
                            context: context,
                            builder: (dialogContext) => AlertDialog(
                              title: Text(AppStrings.of(context).t('Mark cleaning ready?', 'ጽዳቱ ዝግጁ ነው?')),
                              content: Text(AppStrings.of(context).t('Notify delivery that this order is ready?', 'ይህ ትዕዛዝ ዝግጁ መሆኑን ለማድረስ ይነገር?')),
                              actions: [
                                TextButton(onPressed: () => Navigator.of(dialogContext).pop(false), child: Text(AppStrings.of(context).t('Not now', 'አሁን አይደለም'))),
                                FilledButton(onPressed: () => Navigator.of(dialogContext).pop(true), child: Text(AppStrings.of(context).t('Confirm', 'አረጋግጥ'))),
                              ],
                            ),
                          );
                          if (confirmed != true || !mounted) return;
                          final msg = AppStrings.current.t('Cleaning marked ready', 'ጽዳቱ ዝግጁ እንደሆነ ተምረጧል');
                          await _run(
                            () => ApiClient.instance.markOrderReady(order.id),
                            msg,
                          );
                        },
                      ),
                    if (cancellable)
                      _ActionButton(
                        label: AppStrings.of(context).t('Cancel order', 'ትዕዛዝ ሰርዝ'),
                        icon: Icons.cancel_outlined,
                        color: AppColors.rose,
                        onPressed: _cancel,
                      ),
                  ],
                ),
                const SizedBox(height: 22),
                SectionHeader(title: AppStrings.of(context).t('Progress', 'ሂደት')),
                GlassCard(
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      children: [
                        for (var index = 0; index < order.statusHistory.length; index++)
                          _TimelineRow(
                            event: order.statusHistory[index],
                            isLast: index == order.statusHistory.length - 1,
                          ),
                        if (order.statusHistory.isEmpty)
                          Text(AppStrings.of(context).t('Status updates will appear here.', 'የሁኔታ ማዘመኛዎች እዚህ ይታያሉ።'), style: const TextStyle(color: AppColors.muted)),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 22),
                SectionHeader(title: AppStrings.of(context).t('Payments', 'ክፍያዎች')),
                if (requirements != null)
                  GlassCard(
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          _PaymentLine(AppStrings.of(context).t('Order total', 'የትዕዛዝ ጠቅላላ'), money(requirements.total, currency: order.currency)),
                          _PaymentLine(AppStrings.of(context).t('Deposit required', 'የሚያስፈልግ ቅድመ ክፍያ'), money(requirements.depositRequired, currency: order.currency)),
                          _PaymentLine(AppStrings.of(context).t('Verified deposit', 'የተረጋገጠ ቅድመ ክፍያ'), money(requirements.depositPaid, currency: order.currency)),
                          _PaymentLine(AppStrings.of(context).t('Outstanding', 'ቀሪ'), money(requirements.outstanding, currency: order.currency)),
                          const SizedBox(height: 8),
                          Row(
                            children: [
                              StatusPill(
                                status: requirements.depositComplete ? AppStrings.of(context).t('DEPOSIT VERIFIED', 'ቅድመ ክፍያ ተረጋግጧል') : AppStrings.of(context).t('DEPOSIT PENDING', 'ቅድመ ክፍያ በመጠባበቅ ላይ'),
                              ),
                              const SizedBox(width: 8),
                              if (requirements.fullyPaid) const StatusPill(status: 'PAID'),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ),
                if (showSupport)
                  SupportContactCard(
                    contact: support,
                    message: pendingPayments.isNotEmpty
                        ? AppStrings.of(context).t('Your payment is with a manager for review. ${support.verificationNote}','ክፍያዎ ለግምገማ በአስተዳዳሪ ዘንድ ነው። ${support.verificationNote}')
                        : failedPayments.isNotEmpty
                            ? AppStrings.of(context).t('You can retry the payment or contact support for help.','ክፍያውን እንደገና መሞከር ወይም ለእርዳታ ድጋፍን ማግኘት ይችላሉ።')
                            : AppStrings.of(context).t('Contact support if your order is delayed, rejected, or cancelled.','ትዕዛዝዎ ከዘገየ፣ ከተቀባይነት ካላገኘ ወይም ከተሰረዘ ድጋፍን ያግኙ።'),
                  ),
                for (final payment in _payments)
                  GlassCard(
                    margin: const EdgeInsets.only(top: 10),
                    child: Padding(
                      padding: const EdgeInsets.all(14),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            children: [
                              Text(
                                '${payment.isDeposit ? AppStrings.of(context).t('Deposit','ቅድመ ክፍያ') : AppStrings.of(context).t('Final payment','የመጨረሻ ክፍያ')} · ${money(payment.amount, currency: order.currency)}',
                                style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13),
                              ),
                              const Spacer(),
                              StatusPill(status: payment.status),
                            ],
                          ),
                          const SizedBox(height: 5),
                          Text(
                            '${AppStrings.of(context).methodLabel(payment.method)} · ${payment.reference ?? AppStrings.of(context).t('No reference', 'ማጣቀሻ የለም')}',
                            style: const TextStyle(color: AppColors.muted, fontSize: 11),
                          ),
                          const SizedBox(height: 6),
                          if (payment.receipt != null)
                            Align(
                              alignment: Alignment.centerLeft,
                              child: TextButton.icon(
                                onPressed: () => _openReceipt(payment.receipt!.id),
                                icon: const Icon(Icons.receipt_long_rounded, size: 16),
                                label: Text(AppStrings.of(context).t('View payment receipt', 'የክፍያ ደረሰኝ ይመልከቱ')),
                                style: TextButton.styleFrom(
                                  padding: EdgeInsets.zero,
                                  minimumSize: const Size(0, 32),
                                  tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                                ),
                              ),
                            )
                          else
                            Text(
                              _isManager ? AppStrings.of(context).t('No receipt attached to this payment','ለዚህ ክፍያ ደረሰኝ አልተያያዘም') : AppStrings.of(context).t('Receipt pending', 'ደረሰኝ በመጠባበቅ ላይ'),
                              style: TextStyle(
                                color: _isManager ? AppColors.rose : AppColors.muted,
                                fontSize: 11,
                              ),
                            ),
                          if (payment.notes != null &&
                              payment.notes!.isNotEmpty) ...[
                            const SizedBox(height: 6),
                            Text(
                              payment.isFailed
                                  ? '${AppStrings.of(context).t('Reason', 'ምክንያት')}: ${payment.notes}'
                                  : payment.notes!,
                              style: const TextStyle(
                                color: AppColors.muted,
                                fontSize: 11,
                                height: 1.4,
                              ),
                            ),
                          ],
                          if (_isManager && payment.isPending) ...[
                            const SizedBox(height: 10),
                            Row(
                              children: [
                                Expanded(
                                  child: FilledButton.tonal(
                                    onPressed: _busy
                                        ? null
                                        : () async {
                                            final confirmed = await showDialog<bool>(
                                              context: context,
                                              builder: (dialogContext) => AlertDialog(
                                                title: Text(AppStrings.of(context).t('Verify payment?', 'ክፍያው ይረጋገጥ?')),
                                                content: Text(AppStrings.of(context).t('Confirm this payment as verified?', 'ይህ ክፍያ እንደተረጋገጠ ይረጋገጥ?')),
                                                actions: [
                                                  TextButton(onPressed: () => Navigator.of(dialogContext).pop(false), child: Text(AppStrings.of(context).t('Cancel', 'ሰርዝ'))),
                                                  FilledButton(onPressed: () => Navigator.of(dialogContext).pop(true), child: Text(AppStrings.of(context).t('Confirm', 'አረጋግጥ'))),
                                                ],
                                              ),
                                            );
                                            if (confirmed != true || !mounted) return;
                                            final msg = AppStrings.current.t('Payment verified', 'ክፍያው ተረጋግጧል');
                                            await _run(
                                              () => ApiClient.instance.verifyPayment(payment.id),
                                              msg,
                                            );
                                          },
                                    child: Text(AppStrings.of(context).t('Verify', 'አረጋግጥ')),
                                  ),
                                ),
                                const SizedBox(width: 8),
                                Expanded(
                                  child: OutlinedButton(
                                    onPressed: _busy
                                        ? null
                                        : () => _rejectPayment(payment),
                                    child: Text(AppStrings.of(context).t('Reject', 'ውድቅ አድርግ')),
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ],
                      ),
                    ),
                  ),
                if (_paymentsHasMore)
                  LoadMoreButton(
                    loading: _loadingMorePayments,
                    onPressed: _loadMorePayments,
                    label: AppStrings.of(context).t('Load more payments', 'ተጨማሪ ክፍያዎች አሳይ'),
                  ),
                if (_payments.isEmpty)
                  GlassCard(
                    child: Padding(
                      padding: const EdgeInsets.all(16),
                      child: Text(AppStrings.of(context).t('No payments recorded yet.', 'ገና ምንም ክፍያ አልተመዘገበም።'),
                          style: const TextStyle(color: AppColors.muted, fontSize: 12)),
                    ),
                  ),
                if (_rating != null) ...[
                  const SizedBox(height: 22),
                  SectionHeader(title: AppStrings.of(context).t('Your rating', 'የእርስዎ ደረጃ')),
                  GlassCard(
                    child: ListTile(
                      leading: const Icon(Icons.star_rounded, color: Colors.amber),
                      title: Text('${_rating!.score}/5'),
                      subtitle: _rating!.comment == null || _rating!.comment!.isEmpty
                          ? null
                          : Text(_rating!.comment!),
                    ),
                  ),
                ],
                if (_deliveries.isNotEmpty) ...[
                  const SizedBox(height: 22),
                  SectionHeader(title: AppStrings.of(context).t('Deliveries', 'ማድረሶች')),
                  for (final delivery in _deliveries)
                    GlassCard(
                      margin: const EdgeInsets.only(bottom: 10),
                      child: ListTile(
                        leading: Icon(
                          delivery.isPickup ? Icons.local_shipping_rounded : Icons.delivery_dining_rounded,
                          color: AppColors.teal,
                        ),
                        title: Text(delivery.isPickup ? AppStrings.of(context).t('Pickup', 'መሰብሰብ') : AppStrings.of(context).t('Return delivery', 'የመመለሻ ማድረስ')),
                        subtitle: Text([
                          delivery.assigneeName,
                          delivery.location,
                        ].where((value) => value != null && value.isNotEmpty).join(' · ')),
                        trailing: StatusPill(status: delivery.status),
                      ),
                    ),
                  if (_deliveriesHasMore)
                    LoadMoreButton(
                      loading: _loadingMoreDeliveries,
                      onPressed: _loadMoreDeliveries,
                      label: AppStrings.of(context).t('Load more deliveries', 'ተጨማሪ ማድረሶች አሳይ'),
                    ),
                ],
                const SizedBox(height: 22),
                SectionHeader(title: AppStrings.of(context).t('Items', 'እቃዎች')),
                for (final item in order.items)
                  GlassCard(
                    margin: const EdgeInsets.only(bottom: 10),
                    child: ListTile(
                      leading: CircleAvatar(
                        backgroundColor: AppColors.primary.withValues(alpha: 0.12),
                        child: const Icon(Icons.checkroom_rounded, color: AppColors.primary),
                      ),
                      title: Text(item.serviceName, style: const TextStyle(fontWeight: FontWeight.w700)),
                      subtitle: Text('${item.shoeCategory} · Qty ${item.quantity}'),
                      trailing: Text(money(item.totalPrice)),
                    ),
                  ),
              ],
            ),
          );
        },
      ),
    );
  }
}

class _DeliveryCustomerCard extends StatelessWidget {
  final OrderModel order;
  final List<DeliveryModel> deliveries;

  const _DeliveryCustomerCard({required this.order, required this.deliveries});

  @override
  Widget build(BuildContext context) {
    final active = deliveries.where((delivery) => !delivery.isDone).firstOrNull ??
        deliveries.firstOrNull;
    final name = order.customerName.isNotEmpty
        ? order.customerName
        : (active?.customerName ?? '');
    final phone = order.customerPhone.isNotEmpty
        ? order.customerPhone
        : (active?.customerPhone ?? '');
    final address = active?.location ?? '';
    if (name.isEmpty && phone.isEmpty && address.isEmpty) {
      return const SizedBox.shrink();
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SectionHeader(title: AppStrings.of(context).t('Customer', 'ደንበኛ')),
        const SizedBox(height: 10),
        GlassCard(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    CircleAvatar(
                      backgroundColor: AppColors.primary.withValues(alpha: 0.12),
                      child: const Icon(Icons.person_outline_rounded, color: AppColors.primary),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Text(
                        name.isEmpty ? AppStrings.of(context).t('Customer', 'ደንበኛ') : name,
                        style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15),
                      ),
                    ),
                  ],
                ),
                if (address.isNotEmpty) ...[
                  const SizedBox(height: 14),
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Icon(Icons.location_on_outlined, color: AppColors.muted, size: 19),
                      const SizedBox(width: 9),
                      Expanded(
                        child: Text(
                          address,
                          style: const TextStyle(color: AppColors.muted, fontSize: 12, height: 1.4),
                        ),
                      ),
                    ],
                  ),
                ],
                if (phone.isNotEmpty) ...[
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      const Icon(Icons.phone_outlined, color: AppColors.muted, size: 19),
                      const SizedBox(width: 9),
                      Expanded(
                        child: Text(
                          phone,
                          style: const TextStyle(color: AppColors.muted, fontSize: 12),
                        ),
                      ),
                      FilledButton.tonalIcon(
                        onPressed: () => callPhoneNumber(context, phone),
                        icon: const Icon(Icons.call_rounded, size: 17),
                        label: Text(AppStrings.of(context).t('Call customer', 'ደንበኛውን ደውል')),
                      ),
                    ],
                  ),
                ],
              ],
            ),
          ),
        ),
      ],
    );
  }
}

class _ActionSection extends StatelessWidget {
  final bool busy;
  final List<Widget> buttons;

  const _ActionSection({required this.busy, required this.buttons});

  @override
  Widget build(BuildContext context) {
    if (buttons.isEmpty) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SectionHeader(title: AppStrings.of(context).t('Actions', 'እርምጃዎች')),
        const SizedBox(height: 10),
        for (final button in buttons)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: IgnorePointer(
              ignoring: busy,
              child: Opacity(opacity: busy ? 0.6 : 1, child: button),
            ),
          ),
      ],
    );
  }
}

class _ActionButton extends StatelessWidget {
  final String label;
  final IconData icon;
  final VoidCallback onPressed;
  final Color color;
  final bool enabled;

  const _ActionButton({
    required this.label,
    required this.icon,
    required this.onPressed,
    this.color = AppColors.primary,
    this.enabled = true,
  });

  @override
  Widget build(BuildContext context) {
    return FilledButton.tonalIcon(
      onPressed: enabled ? onPressed : null,
      icon: Icon(icon),
      label: Text(label),
      style: FilledButton.styleFrom(
        foregroundColor: color,
        backgroundColor: color.withValues(alpha: 0.10),
        alignment: Alignment.centerLeft,
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
      ),
    );
  }
}

class _PaymentLine extends StatelessWidget {
  final String label;
  final String value;

  const _PaymentLine(this.label, this.value);

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 7),
        child: Row(
          children: [
            Text(label, style: const TextStyle(color: AppColors.muted, fontSize: 12)),
            const Spacer(),
            Text(value, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 12)),
          ],
        ),
      );
}

class _TimelineRow extends StatelessWidget {
  final StatusEvent event;
  final bool isLast;

  const _TimelineRow({required this.event, required this.isLast});

  @override
  Widget build(BuildContext context) {
    return IntrinsicHeight(
      child: Row(
        children: [
          Column(
            children: [
              Container(
                width: 14,
                height: 14,
                decoration: const BoxDecoration(
                  color: AppColors.primary,
                  shape: BoxShape.circle,
                ),
              ),
              if (!isLast)
                Expanded(child: Container(width: 2, color: AppGlass.hairline(context))),
            ],
          ),
          const SizedBox(width: 14),
          Expanded(
            child: Padding(
              padding: EdgeInsets.only(bottom: isLast ? 0 : 18),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    event.status.replaceAll('_', ' '),
                    style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13),
                  ),
                  const SizedBox(height: 3),
                  Text(shortDate(event.createdAt), style: const TextStyle(color: AppColors.muted, fontSize: 11)),
                  if (event.note != null && event.note!.isNotEmpty) ...[
                    const SizedBox(height: 5),
                    Text(event.note!, style: const TextStyle(color: AppColors.muted, fontSize: 11)),
                  ],
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _OrderDetailSkeleton extends StatelessWidget {
  const _OrderDetailSkeleton();

  @override
  Widget build(BuildContext context) => const Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          SkeletonBox(height: 132, radius: 24),
          SizedBox(height: 22),
          SectionHeader(title: 'Progress'),
          SizedBox(height: 10),
          SkeletonCard(
            child: Column(
              children: [
                _SkeletonTimelineRow(),
                _SkeletonTimelineRow(),
                _SkeletonTimelineRow(short: true),
              ],
            ),
          ),
          SizedBox(height: 22),
          SectionHeader(title: 'Payments'),
          SizedBox(height: 10),
          SkeletonCard(
            child: Column(
              children: [
                SkeletonLine(),
                SizedBox(height: 10),
                SkeletonLine(width: 180),
                SizedBox(height: 10),
                SkeletonLine(width: 140),
              ],
            ),
          ),
          SizedBox(height: 22),
          SectionHeader(title: 'Items'),
          SizedBox(height: 10),
          SkeletonCard(
            child: Row(
              children: [
                SkeletonAvatar(size: 42),
                SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      SkeletonLine(width: 130),
                      SizedBox(height: 8),
                      SkeletonLine(width: 90),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ],
      );
}

class _SkeletonTimelineRow extends StatelessWidget {
  final bool short;

  const _SkeletonTimelineRow({this.short = false});

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 18),
        child: Row(
          children: [
            const SkeletonBox(width: 14, height: 14, radius: 999),
            const SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  SkeletonLine(width: short ? 90 : 130),
                  const SizedBox(height: 6),
                  SkeletonLine(width: short ? 70 : 100),
                ],
              ),
            ),
          ],
        ),
      );
}
