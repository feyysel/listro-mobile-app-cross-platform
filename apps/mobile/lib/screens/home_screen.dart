import 'dart:async';

import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:video_player/video_player.dart';

import '../api.dart';
import '../localization.dart';
import '../models.dart';
import '../realtime.dart';
import '../roles.dart';
import '../theme.dart';
import '../widgets.dart';
import 'booking_screen.dart';
import 'order_detail_screen.dart';
import 'orders_screen.dart';
import 'payment_screen.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  late Future<void> _loading;
  static const int _pageSize = 10;
  List<ServiceModel> _services = [];
  List<AddressModel> _addresses = [];
  List<OrderModel> _orders = [];
  List<PromotionModel> _promotions = [];
  Map<String, int> _summary = const {};
  BranchModel? _branch;
  bool _branchesLoaded = false;
  String? _error;
  int _servicesPage = 0;
  bool _servicesHasMore = false;
  bool _loadingMoreServices = false;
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
      final addresses = await ApiClient.instance.addresses();
      if (!mounted) return;
      setState(() => _addresses = addresses);
      if (!_branchesLoaded) await _loadBranches();
      if (!mounted) return;
      final branch = _branch;
      final results = await Future.wait<dynamic>([
        branch == null
            ? Future<List<ServiceModel>>.value(const [])
            : ApiClient.instance.services(
                branchId: branch.id,
                page: 1,
                limit: _pageSize,
              ),
        ApiClient.instance.orders(liveOnly: true, limit: 3),
        ApiClient.instance.ordersSummary(),
        ApiClient.instance.promotions().catchError((_) => <PromotionModel>[]),
      ]);
      if (!mounted) return;
      setState(() {
        final services = results[0] as List<ServiceModel>;
        _services = services;
        _orders = results[1] as List<OrderModel>;
        _summary = results[2] as Map<String, int>;
        _promotions = results[3] as List<PromotionModel>;
        _servicesPage = branch == null ? 0 : 1;
        _servicesHasMore = branch != null && services.length >= _pageSize;
        _error = null;
      });
    } catch (error) {
      if (mounted) setState(() => _error = friendlyError(error));
    }
  }

  Future<void> _loadMoreServices() async {
    if (_loadingMoreServices || !_servicesHasMore) return;
    final branch = _branch;
    if (branch == null) return;
    setState(() => _loadingMoreServices = true);
    try {
      final nextPage = _servicesPage + 1;
      final more = await ApiClient.instance.services(
        branchId: branch.id,
        page: nextPage,
        limit: _pageSize,
      );
      if (!mounted) return;
      setState(() {
        final existing = _services.map((service) => service.id).toSet();
        _services = [
          ..._services,
          ...more.where((service) => !existing.contains(service.id)),
        ];
        _servicesPage = nextPage;
        _servicesHasMore = more.length >= _pageSize;
      });
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context)
          ..hideCurrentSnackBar()
          ..showSnackBar(
            SnackBar(
              content: Text(friendlyError(error)),
              backgroundColor: AppColors.rose,
            ),
          );
      }
    } finally {
      if (mounted) setState(() => _loadingMoreServices = false);
    }
  }

  Future<void> _loadBranches() async {
    final preferred = _addresses
            .where((address) => address.isDefault)
            .firstOrNull ??
        _addresses.firstOrNull;
    final branches = await ApiClient.instance.branches(addressId: preferred?.id);
    final accountId = ApiClient.instance.user?.preferredBranchId;
    final savedId = await ApiClient.instance.savedBranchId();
    if (!mounted) return;
    final selected = branches.where((branch) => branch.id == accountId).firstOrNull ??
        branches.where((branch) => branch.id == savedId).firstOrNull ??
        branches.firstOrNull;
    setState(() {
      _branch = selected;
      _branchesLoaded = true;
    });
    if (selected != null) await ApiClient.instance.rememberBranch(selected.id);
  }

  Future<void> _chooseService() async {
    if (_services.isEmpty) {
      await _load();
      if (!mounted) return;
    }
    if (_services.isEmpty) {
      ScaffoldMessenger.of(context)
        ..hideCurrentSnackBar()
        ..showSnackBar(
          SnackBar(content: Text(AppStrings.current.t('No cleaning services are available right now.', 'አሁን ምንም የጽዳት አገልግሎቶች አይገኙም።'))),
        );
      return;
    }
    final selected = await showModalBottomSheet<ServiceModel>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (sheetContext) {
        final colors = Theme.of(sheetContext).colorScheme;
        return StatefulBuilder(
          builder: (sheetContext, setSheetState) {
            return SafeArea(
          child: Padding(
            padding: const EdgeInsets.fromLTRB(18, 0, 18, 18),
            child: ConstrainedBox(
              constraints: BoxConstraints(
                maxHeight: MediaQuery.of(sheetContext).size.height * 0.72,
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Text(
                    'Choose a cleaning service',
                    style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    'Pick the care level that fits this order.',
                    style: TextStyle(
                      color: colors.onSurface.withValues(alpha: 0.6),
                      fontSize: 12,
                    ),
                  ),
                  const SizedBox(height: 14),
                  Flexible(
                    child: ListView.separated(
                      shrinkWrap: true,
                      itemCount: _services.length + (_servicesHasMore ? 1 : 0),
                      separatorBuilder: (_, __) => const SizedBox(height: 10),
                      itemBuilder: (context, index) {
                        if (index >= _services.length) {
                          return LoadMoreButton(
                            loading: _loadingMoreServices,
                            onPressed: () async {
                              await _loadMoreServices();
                              if (mounted) setSheetState(() {});
                            },
                            label: AppStrings.of(context).t('Load more services', 'ተጨማሪ አገልግሎቶች አሳይ'),
                          );
                        }
                        final service = _services[index];
                        return GlassCard(
                          margin: EdgeInsets.zero,
                          child: ListTile(
                            onTap: () => Navigator.of(sheetContext).pop(service),
                            contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
                            leading: CircleAvatar(
                              backgroundColor: colors.primary.withValues(alpha: 0.12),
                              child: Icon(Icons.cleaning_services_rounded, color: colors.primary),
                            ),
                            title: Text(
                              service.name,
                              style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14),
                            ),
                            subtitle: Padding(
                              padding: const EdgeInsets.only(top: 3),
                              child: Text(
                                service.description,
                                maxLines: 2,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(color: AppColors.muted, fontSize: 11, height: 1.35),
                              ),
                            ),
                            trailing: Column(
                              mainAxisAlignment: MainAxisAlignment.center,
                              crossAxisAlignment: CrossAxisAlignment.end,
                              children: [
                                Text(
                                  money(service.price),
                                  style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13),
                                ),
                                if (service.durationMinutes != null) ...[
                                  const SizedBox(height: 3),
                                  Text(
                                    '~${service.durationMinutes} min',
                                    style: const TextStyle(color: AppColors.teal, fontSize: 10),
                                  ),
                                ],
                              ],
                            ),
                          ),
                        );
                      },
                    ),
                  ),
                ],
              ),
            ),
          ),
        );
          },
        );
      },
    );
    if (selected != null && mounted) await _openBooking(selected);
  }

  Future<void> _openBooking(ServiceModel service) async {
    final branch = _branch;
    if (branch == null) {
      ScaffoldMessenger.of(context)
        ..hideCurrentSnackBar()
        ..showSnackBar(
          SnackBar(content: Text(AppStrings.of(context).t('Choose a nearby branch before booking.', 'ከማስያዝዎ በፊት በአቅራቢያዎ ያለ ቅርንጫፍ ይምረጡ።'))),
        );
      return;
    }
    final created = await Navigator.of(context).push<OrderModel>(
      MaterialPageRoute(
        builder: (_) => BookingScreen(
          service: service,
          addresses: _addresses,
          branch: branch,
        ),
      ),
    );
    if (created == null) return;
    PaymentRequirements? requirements;
    try {
      requirements = await ApiClient.instance.paymentRequirements(created.id);
    } catch (_) {
      requirements = null;
    }
    final suggested = requirements == null
        ? created.totalAmount / 2
        : (requirements.depositMissing > 0
            ? requirements.depositMissing
            : requirements.depositRequired);
    if (!mounted) return;
    final paid = await Navigator.of(context).push<bool>(
      MaterialPageRoute(
        builder: (_) => PaymentScreen(
          orderId: created.id,
          kind: 'DEPOSIT',
          suggestedAmount: suggested,
          bookingCode: created.bookingCode,
        ),
      ),
    );
    if (paid == true && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(AppStrings.of(context).t('Deposit submitted for verification', 'ቅድመ ክፍያ ለማረጋገጥ ቀርቧል'))),
      );
    }
    await _load();
  }

  @override
  Widget build(BuildContext context) {
    final user = ApiClient.instance.user;
    final activeOrders = _summary.entries
        .where((entry) => !['DELIVERED', 'CANCELLED', 'REJECTED'].contains(entry.key))
        .fold<int>(0, (sum, entry) => sum + entry.value);
    final deliveredCount = _summary['DELIVERED'] ?? 0;
    final readyCount = (_summary['READY_FOR_DELIVERY'] ?? 0) +
        (_summary['OUT_FOR_DELIVERY'] ?? 0);
    final role = user?.role ?? AppRole.customer;
    final liveOrders = _orders
        .where((order) => AppRole.liveStatuses(role).contains(order.status))
        .take(3)
        .map(
          (order) => LiveOrderItem(
            orderId: order.id,
            code: order.bookingCode,
            status: order.status,
            detail: '${order.itemCount} item(s) · ${order.branchName}',
            placedAt: order.placedAt,
            amount: order.totalAmount,
            currency: order.currency,
          ),
        )
        .toList();

    return Scaffold(
      appBar: AppBar(
        titleSpacing: 18,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              '${greeting()}, ${user?.firstName ?? AppStrings.of(context).t('there', 'እንኳን ደህና መጡ')}',
              style: const TextStyle(fontSize: 12, color: AppColors.muted, fontWeight: FontWeight.w500),
            ),
            const SizedBox(height: 2),
            Text(
              AppStrings.of(context).t('Home', 'መነሻ'),
              style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800),
            ),
          ],
        ),
        actions: const [
          Padding(
            padding: EdgeInsets.only(right: 14),
            child: ConnectionIndicator(),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () => refreshWithFeedback(context, _load),
        child: ListView(
          padding: const EdgeInsets.fromLTRB(18, 8, 18, 28),
          children: [
            if (_promotions.isNotEmpty) ...[
              _PromoCarousel(promotions: _promotions),
              const SizedBox(height: 18),
            ],
            FutureBuilder<void>(
              future: _loading,
              builder: (context, snapshot) {
                final loading = snapshot.connectionState == ConnectionState.waiting &&
                    _services.isEmpty &&
                    _orders.isEmpty;
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    if (_error != null)
                      InlineError(
                        message: _error!,
                        onRetry: () => setState(() => _loading = _load()),
                      ),
                    Row(
                      children: [
                        Expanded(
                          child: _OverviewStat(
                            label: AppStrings.of(context).t('Active', 'ንቁ'),
                            value: '$activeOrders',
                            icon: Icons.local_mall_rounded,
                            color: AppColors.primary,
                            loading: loading,
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: _OverviewStat(
                            label: AppStrings.of(context).t('On the way', 'በመንገድ ላይ'),
                            value: '$readyCount',
                            icon: Icons.local_shipping_rounded,
                            color: AppColors.teal,
                            loading: loading,
                          ),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: _OverviewStat(
                            label: AppStrings.of(context).t('Delivered', 'ደርሷል'),
                            value: '$deliveredCount',
                            icon: Icons.check_circle_rounded,
                            color: AppColors.green,
                            loading: loading,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 16),
                    LiveOrderCard(
                      title: AppRole.liveTitle(role),
                      subtitle: AppRole.liveSubtitle(role),
                      items: liveOrders,
                      loading: loading,
                      onSeeAll: () => Navigator.of(context).push(
                        MaterialPageRoute(builder: (_) => const OrdersScreen()),
                      ),
                      onTap: (orderId) => Navigator.of(context).push(
                        MaterialPageRoute(
                          builder: (_) => OrderDetailScreen(orderId: orderId),
                        ),
                      ),
                    ),
                    _QuickActions(
                      onBook: _chooseService,
                      onTrack: () => Navigator.of(context).push(
                        MaterialPageRoute(builder: (_) => const OrdersScreen()),
                      ),
                    ),
                    const SizedBox(height: 22),
                    if (loading) ...[
                      SectionHeader(title: AppStrings.of(context).t('Cleaning services', 'የጽዳት አገልግሎቶች')),
                      const SizedBox(height: 10),
                      const _HomeServiceSkeleton(),
                      const _HomeServiceSkeleton(),
                    ] else ...[
                      SectionHeader(title: AppStrings.of(context).t('Cleaning services', 'የጽዳት አገልግሎቶች')),
                      const SizedBox(height: 10),
                      for (final service in _services)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 12),
                          child: _ServiceCard(
                            service: service,
                            onTap: () => _openBooking(service),
                          ),
                        ),
                      if (_servicesHasMore)
                        LoadMoreButton(
                          loading: _loadingMoreServices,
                          onPressed: _loadMoreServices,
                          label: AppStrings.of(context).t('Load more services', 'ተጨማሪ አገልግሎቶች አሳይ'),
                        ),
                    ],
                  ],
                );
              },
            ),
          ],
        ),
      ),
    );
  }
}

class _PromoCarousel extends StatefulWidget {
  final List<PromotionModel> promotions;
  const _PromoCarousel({required this.promotions});

  @override
  State<_PromoCarousel> createState() => _PromoCarouselState();
}

class _PromoCarouselState extends State<_PromoCarousel> {
  final _controller = PageController(viewportFraction: 0.93);
  int _index = 0;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _startAuto();
  }

  void _startAuto() {
    _timer?.cancel();
    if (widget.promotions.length < 2) return;
    _timer = Timer.periodic(const Duration(seconds: 5), (_) {
      if (!mounted || !_controller.hasClients) return;
      final next = (_index + 1) % widget.promotions.length;
      _controller.animateToPage(next, duration: const Duration(milliseconds: 350), curve: Curves.easeOut);
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    _controller.dispose();
    super.dispose();
  }

  Future<void> _open(PromotionModel promo) async {
    final raw = promo.linkUrl?.trim();
    if (raw == null || raw.isEmpty) return;
    final uri = Uri.tryParse(raw);
    if (uri == null) return;
    await launchUrl(uri, mode: LaunchMode.externalApplication);
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SectionHeader(title: s.t('Promotions', 'ማስታወቂያዎች')),
        const SizedBox(height: 10),
        SizedBox(
          height: 190,
          child: PageView.builder(
            controller: _controller,
            itemCount: widget.promotions.length,
            onPageChanged: (value) {
              setState(() => _index = value);
              _startAuto();
            },
            itemBuilder: (context, index) {
              final promo = widget.promotions[index];
              return Padding(
                padding: const EdgeInsets.only(right: 10),
                child: GlassCard(
                  radius: 20,
                  padding: EdgeInsets.zero,
                  child: InkWell(
                    borderRadius: BorderRadius.circular(20),
                    onTap: promo.linkUrl?.trim().isNotEmpty == true ? () => _open(promo) : null,
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(20),
                      child: Stack(
                        fit: StackFit.expand,
                        children: [
                          if (promo.isVideo && promo.mediaUrl.isNotEmpty)
                            _PromoVideo(url: promo.mediaUrl)
                          else if (promo.mediaUrl.isNotEmpty)
                            Image.network(
                              promo.mediaUrl,
                              fit: BoxFit.cover,
                              errorBuilder: (_, __, ___) => Container(
                                color: AppColors.primary.withValues(alpha: 0.08),
                                child: const Center(child: Icon(Icons.image_not_supported_outlined, color: AppColors.muted)),
                              ),
                            )
                          else
                            Container(color: AppColors.primary.withValues(alpha: 0.08)),
                          Positioned.fill(
                            child: DecoratedBox(
                              decoration: BoxDecoration(
                                gradient: LinearGradient(
                                  begin: Alignment.topCenter,
                                  end: Alignment.bottomCenter,
                                  colors: [Colors.transparent, Colors.black.withValues(alpha: 0.45)],
                                ),
                              ),
                            ),
                          ),
                          if (promo.title.isNotEmpty || promo.subtitle.isNotEmpty)
                            Positioned(
                              left: 14,
                              right: 14,
                              bottom: 14,
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  if (promo.title.isNotEmpty)
                                    Text(
                                      promo.title,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.w800),
                                    ),
                                  if (promo.subtitle.isNotEmpty) ...[
                                    const SizedBox(height: 3),
                                    Text(
                                      promo.subtitle,
                                      maxLines: 2,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(color: Color(0xFFE5E7EB), fontSize: 11, height: 1.3),
                                    ),
                                  ],
                                ],
                              ),
                            ),
                        ],
                      ),
                    ),
                  ),
                ),
              );
            },
          ),
        ),
        if (widget.promotions.length > 1) ...[
          const SizedBox(height: 10),
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: List.generate(widget.promotions.length, (i) {
              final active = i == _index;
              return AnimatedContainer(
                duration: const Duration(milliseconds: 180),
                margin: const EdgeInsets.symmetric(horizontal: 3),
                width: active ? 18 : 6,
                height: 6,
                decoration: BoxDecoration(
                  color: active ? AppColors.primary : AppColors.muted.withValues(alpha: 0.35),
                  borderRadius: BorderRadius.circular(999),
                ),
              );
            }),
          ),
        ],
      ],
    );
  }
}

class _PromoVideo extends StatefulWidget {
  final String url;
  const _PromoVideo({required this.url});

  @override
  State<_PromoVideo> createState() => _PromoVideoState();
}

class _PromoVideoState extends State<_PromoVideo> {
  VideoPlayerController? _controller;
  bool _ready = false;

  @override
  void initState() {
    super.initState();
    _init();
  }

  Future<void> _init() async {
    final controller = VideoPlayerController.networkUrl(Uri.parse(widget.url));
    _controller = controller;
    try {
      await controller.initialize();
      await controller.setLooping(true);
      await controller.setVolume(0);
      await controller.play();
      if (mounted) setState(() => _ready = true);
    } catch (_) {
      if (mounted) setState(() => _ready = false);
    }
  }

  @override
  void dispose() {
    _controller?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final controller = _controller;
    if (!_ready || controller == null || !controller.value.isInitialized) {
      return Container(
        color: const Color(0xFF111827),
        child: const Center(child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white)),
      );
    }
    return FittedBox(
      fit: BoxFit.cover,
      clipBehavior: Clip.hardEdge,
      child: SizedBox(
        width: controller.value.size.width,
        height: controller.value.size.height,
        child: VideoPlayer(controller),
      ),
    );
  }
}

class _OverviewStat extends StatelessWidget {
  final String label;
  final String value;
  final IconData icon;
  final Color color;
  final bool loading;

  const _OverviewStat({
    required this.label,
    required this.value,
    required this.icon,
    required this.color,
    this.loading = false,
  });

  @override
  Widget build(BuildContext context) {
    return GlassCard(
      radius: 18,
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 18, color: color),
          const SizedBox(height: 10),
          if (loading)
            const SkeletonBox(width: 34, height: 22, radius: 6)
          else
            Text(value, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w800)),
          const SizedBox(height: 2),
          Text(label, style: const TextStyle(color: AppColors.muted, fontSize: 11)),
        ],
      ),
    );
  }
}

class _QuickActions extends StatelessWidget {
  final VoidCallback onBook;
  final VoidCallback onTrack;

  const _QuickActions({required this.onBook, required this.onTrack});

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: _ActionTile(
            icon: Icons.auto_awesome_rounded,
            title: AppStrings.of(context).t('Book a clean', 'ጽዳት ይዘዙ'),
            subtitle: AppStrings.of(context).t('Pickup included', 'መሰብሰብ ተካትቷል'),
            color: AppColors.primary,
            onTap: onBook,
          ),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: _ActionTile(
            icon: Icons.local_shipping_rounded,
            title: AppStrings.of(context).t('Track order', 'ትዕዛዝ ይከታተሉ'),
            subtitle: AppStrings.of(context).t('Live status', 'ቀጥታ ሁኔታ'),
            color: AppColors.teal,
            onTap: onTrack,
          ),
        ),
      ],
    );
  }
}

class _ActionTile extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  final Color color;
  final VoidCallback onTap;

  const _ActionTile({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.color,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GlassCard(
      radius: 20,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(20),
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 42,
                height: 42,
                decoration: BoxDecoration(
                  color: color.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(13),
                ),
                child: Icon(icon, color: color, size: 21),
              ),
              const SizedBox(height: 14),
              Text(title, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14)),
              const SizedBox(height: 3),
              Text(subtitle, style: const TextStyle(color: AppColors.muted, fontSize: 11)),
            ],
          ),
        ),
      ),
    );
  }
}

class _ServiceCard extends StatelessWidget {
  final ServiceModel service;
  final VoidCallback onTap;

  const _ServiceCard({required this.service, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return GlassCard(
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(20),
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Row(
            children: [
              Container(
                width: 52,
                height: 52,
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(16),
                  color: AppColors.primary.withValues(alpha: 0.12),
                ),
                child: const Icon(Icons.cleaning_services_rounded, color: AppColors.primary),
              ),
              const SizedBox(width: 14),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(service.name, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14)),
                    const SizedBox(height: 4),
                    Text(
                      service.description,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(color: AppColors.muted, fontSize: 11, height: 1.35),
                    ),
                    if (service.durationMinutes != null) ...[
                      const SizedBox(height: 6),
                      Text('~${service.durationMinutes} min', style: const TextStyle(color: AppColors.teal, fontSize: 10)),
                    ],
                  ],
                ),
              ),
              const SizedBox(width: 10),
              Column(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Text(money(service.price), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13)),
                  const SizedBox(height: 8),
                  const Icon(Icons.arrow_forward_ios_rounded, size: 14, color: AppColors.primary),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _HomeServiceSkeleton extends StatelessWidget {
  const _HomeServiceSkeleton();

  @override
  Widget build(BuildContext context) => const SkeletonCard(
        padding: EdgeInsets.all(16),
        child: Row(
          children: [
            SkeletonAvatar(size: 52),
            SizedBox(width: 14),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  SkeletonLine(width: 130),
                  SizedBox(height: 8),
                  SkeletonLine(width: 190),
                ],
              ),
            ),
            SizedBox(width: 10),
            SkeletonLine(width: 50),
          ],
        ),
      );
}
