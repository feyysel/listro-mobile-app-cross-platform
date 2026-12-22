import 'localization.dart';

class SessionUser {
  final String id;
  final String firstName;
  final String lastName;
  final String email;
  final String role;
  final String phone;
  final String? customerId;
  final String? preferredBranchId;
  final String? employeeId;
  final List<String> branchIds;

  SessionUser({
    required this.id,
    required this.firstName,
    required this.lastName,
    required this.email,
    required this.role,
    this.phone = '',
    this.customerId,
    this.preferredBranchId,
    this.employeeId,
    this.branchIds = const [],
  });

  String get fullName => '$firstName $lastName'.trim();

  factory SessionUser.fromJson(Map<String, dynamic> json) {
    return SessionUser(
      id: json['id'] as String? ?? '',
      firstName: json['firstName'] as String? ?? '',
      lastName: json['lastName'] as String? ?? '',
      email: json['email'] as String? ?? '',
      role: json['role'] as String? ?? 'CUSTOMER',
      phone: json['phone'] as String? ?? '',
      customerId: json['customerId'] as String?,
      preferredBranchId: json['preferredBranchId'] as String?,
      employeeId: json['employeeId'] as String?,
      branchIds: (json['branchIds'] as List<dynamic>? ?? [])
          .map((value) => value.toString())
          .toList(),
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'firstName': firstName,
        'lastName': lastName,
        'email': email,
        'role': role,
        'phone': phone,
        'customerId': customerId,
        'preferredBranchId': preferredBranchId,
        'employeeId': employeeId,
        'branchIds': branchIds,
      };
}

class ServiceModel {
  final String id;
  final String name;
  final String description;
  final int? durationMinutes;
  final double price;

  ServiceModel({
    required this.id,
    required this.name,
    required this.description,
    required this.durationMinutes,
    required this.price,
  });

  factory ServiceModel.fromJson(Map<String, dynamic> json) {
    final branches = (json['branchServices'] as List<dynamic>? ?? []);
    final first = branches.isNotEmpty ? branches.first as Map<String, dynamic> : null;
    return ServiceModel(
      id: json['id'] as String? ?? '',
      name: json['name'] as String? ?? appText('Service', 'አገልግሎት'),
      description: json['description'] as String? ?? '',
      durationMinutes: json['estimatedDurationMinutes'] as int?,
      price: double.tryParse(first?['price']?.toString() ?? '0') ?? 0,
    );
  }
}

class AddressModel {
  final String id;
  final String label;
  final String addressLine;
  final String city;
  final String subCity;
  final String phone;
  final bool isDefault;

  AddressModel({
    required this.id,
    required this.label,
    required this.addressLine,
    required this.city,
    required this.subCity,
    required this.phone,
    required this.isDefault,
  });

  String get shortAddress => '$addressLine, $city';

  factory AddressModel.fromJson(Map<String, dynamic> json) {
    return AddressModel(
      id: json['id'] as String? ?? '',
      label: json['label'] as String? ?? appText('Address', 'አድራሻ'),
      addressLine: json['addressLine'] as String? ?? '',
      city: json['city'] as String? ?? '',
      subCity: json['subCity'] as String? ?? '',
      phone: json['phone'] as String? ?? '',
      isDefault: json['isDefault'] as bool? ?? false,
    );
  }
}

class BranchModel {
  final String id;
  final String name;
  final String code;
  final String address;
  final String city;
  final String subCity;
  final String woreda;
  final String phone;
  final double? distanceKm;

  BranchModel({
    required this.id,
    required this.name,
    required this.code,
    required this.address,
    required this.city,
    required this.subCity,
    required this.woreda,
    required this.phone,
    this.distanceKm,
  });

  String get location =>
      [subCity, city].where((value) => value.trim().isNotEmpty).join(', ');

  String get distanceLabel => distanceKm == null
      ? ''
      : appText(
          '${distanceKm!.toStringAsFixed(distanceKm! < 10 ? 1 : 0)} km away',
          '${distanceKm!.toStringAsFixed(distanceKm! < 10 ? 1 : 0)} ኪሎሜትር ርቀት ላይ',
        );

  String get fullLocation =>
      [address, location].where((value) => value.trim().isNotEmpty).join(', ');

  factory BranchModel.fromJson(Map<String, dynamic> json) {
    return BranchModel(
      id: json['id'] as String? ?? '',
      name: json['name'] as String? ?? appText('Branch', 'ቅርንጫፍ'),
      code: json['code'] as String? ?? '',
      address: json['address'] as String? ?? '',
      city: json['city'] as String? ?? '',
      subCity: json['subCity'] as String? ?? '',
      woreda: json['woreda'] as String? ?? '',
      phone: json['phone'] as String? ?? '',
      distanceKm: double.tryParse(json['distanceKm']?.toString() ?? ''),
    );
  }
}

class PromotionModel {
  final String id;
  final String title;
  final String subtitle;
  final String mediaType;
  final String mediaUrl;
  final String? linkUrl;

  PromotionModel({
    required this.id,
    required this.title,
    required this.subtitle,
    required this.mediaType,
    required this.mediaUrl,
    this.linkUrl,
  });

  bool get isVideo => mediaType == 'VIDEO';

  factory PromotionModel.fromJson(Map<String, dynamic> json) {
    return PromotionModel(
      id: json['id'] as String? ?? '',
      title: json['title'] as String? ?? '',
      subtitle: json['subtitle'] as String? ?? '',
      mediaType: json['mediaType'] as String? ?? 'IMAGE',
      mediaUrl: json['mediaUrl'] as String? ?? '',
      linkUrl: json['linkUrl'] as String?,
    );
  }
}

class OrderDeliveryPerson {
  final String id;
  final String type;
  final String status;
  final String employeeName;

  const OrderDeliveryPerson({
    required this.id,
    required this.type,
    required this.status,
    required this.employeeName,
  });

  bool get isPickup => type == 'PICKUP';
  bool get isReturn => type == 'RETURN';

  factory OrderDeliveryPerson.fromJson(Map<String, dynamic> json) {
    final employee = json['employee'] as Map<String, dynamic>? ?? {};
    final user = employee['user'] as Map<String, dynamic>? ?? {};
    final name = '${user['firstName'] ?? ''} ${user['lastName'] ?? ''}'.trim();
    return OrderDeliveryPerson(
      id: json['id'] as String? ?? '',
      type: json['type'] as String? ?? 'PICKUP',
      status: json['status'] as String? ?? 'PENDING',
      employeeName: name,
    );
  }
}

class OrderModel {
  final String id;
  final String bookingCode;
  final String status;
  final double totalAmount;
  final String currency;
  final DateTime placedAt;
  final DateTime? completedAt;
  final String customerName;
  final String customerPhone;
  final String branchName;
  final int itemCount;
  final List<OrderItemModel> items;
  final List<StatusEvent> statusHistory;
  final List<PaymentModel> payments;
  final List<OrderDeliveryPerson> deliveries;

  OrderModel({
    required this.id,
    required this.bookingCode,
    required this.status,
    required this.totalAmount,
    required this.currency,
    required this.placedAt,
    this.completedAt,
    required this.customerName,
    this.customerPhone = '',
    required this.branchName,
    required this.itemCount,
    this.items = const [],
    this.statusHistory = const [],
    this.payments = const [],
    this.deliveries = const [],
  });

  factory OrderModel.fromJson(Map<String, dynamic> json, {bool detailed = false}) {
    final customer = json['customer'] as Map<String, dynamic>? ?? {};
    final customerUser = customer['user'] as Map<String, dynamic>? ?? {};
    final branch = json['branch'] as Map<String, dynamic>? ?? {};
    final count = json['_count'] as Map<String, dynamic>? ?? {};
    final rawItems = json['items'] as List<dynamic>? ?? [];
    final rawHistory = json['statusHistory'] as List<dynamic>? ?? [];
    final rawPayments = json['payments'] as List<dynamic>? ?? [];
    final rawDeliveries = json['deliveries'] as List<dynamic>? ?? [];

    return OrderModel(
      id: json['id'] as String? ?? '',
      bookingCode: json['bookingCode'] as String? ?? '',
      status: json['status'] as String? ?? 'PLACED',
      totalAmount: double.tryParse(json['totalAmount']?.toString() ?? '0') ?? 0,
      currency: json['currency'] as String? ?? 'ETB',
      placedAt: DateTime.tryParse(json['placedAt']?.toString() ?? '') ?? DateTime.now(),
      completedAt: DateTime.tryParse(json['completedAt']?.toString() ?? ''),
      customerName:
          '${customerUser['firstName'] ?? ''} ${customerUser['lastName'] ?? ''}'.trim(),
      customerPhone: customerUser['phone'] as String? ?? '',
      branchName: branch['name'] as String? ??
          appText('Branch assignment pending', 'የቅርንጫፍ ምድብ በመጠባበቅ ላይ'),
      itemCount: count['items'] == null
          ? rawItems.length
          : int.tryParse(count['items'].toString()) ?? rawItems.length,
      items: detailed
          ? rawItems.map((item) => OrderItemModel.fromJson(item as Map<String, dynamic>)).toList()
          : const [],
      statusHistory: detailed
          ? rawHistory.map((event) => StatusEvent.fromJson(event as Map<String, dynamic>)).toList()
          : const [],
      payments: rawPayments
          .map((payment) => PaymentModel.fromJson(payment as Map<String, dynamic>))
          .toList(),
      deliveries: rawDeliveries
          .map((delivery) => OrderDeliveryPerson.fromJson(delivery as Map<String, dynamic>))
          .toList(),
    );
  }
}

class OrderItemModel {
  final String serviceName;
  final String shoeCategory;
  final int quantity;
  final double totalPrice;

  OrderItemModel({
    required this.serviceName,
    required this.shoeCategory,
    required this.quantity,
    required this.totalPrice,
  });

  factory OrderItemModel.fromJson(Map<String, dynamic> json) {
    return OrderItemModel(
      serviceName:
          json['serviceName'] as String? ?? appText('Cleaning service', 'የጽዳት አገልግሎት'),
      shoeCategory: json['shoeCategory'] as String? ?? appText('Shoes', 'ጫማዎች'),
      quantity: int.tryParse(json['quantity']?.toString() ?? '1') ?? 1,
      totalPrice: double.tryParse(json['totalPrice']?.toString() ?? '0') ?? 0,
    );
  }
}

class StatusEvent {
  final String status;
  final String? note;
  final DateTime createdAt;

  StatusEvent({required this.status, required this.note, required this.createdAt});

  factory StatusEvent.fromJson(Map<String, dynamic> json) {
    return StatusEvent(
      status: json['newStatus'] as String? ?? 'PLACED',
      note: json['note'] as String?,
      createdAt: DateTime.tryParse(json['createdAt']?.toString() ?? '') ?? DateTime.now(),
    );
  }
}

class AppNotification {
  final String id;
  final String title;
  final String message;
  bool isRead;
  final DateTime createdAt;
  final Map<String, dynamic> data;

  AppNotification({
    required this.id,
    required this.title,
    required this.message,
    required this.isRead,
    required this.createdAt,
    this.data = const {},
  });

  String? get orderId => data['orderId']?.toString();

  factory AppNotification.fromJson(Map<String, dynamic> json) {
    return AppNotification(
      id: json['id'] as String? ?? '',
      title: json['title'] as String? ?? appText('Update', 'ማሳወቂያ'),
      message: json['message'] as String? ?? '',
      isRead: json['isRead'] as bool? ?? false,
      createdAt: DateTime.tryParse(json['createdAt']?.toString() ?? '') ?? DateTime.now(),
      data: json['data'] is Map<String, dynamic>
          ? json['data'] as Map<String, dynamic>
          : const {},
    );
  }
}

class PaymentReceipt {
  final String id;
  final String fileName;
  final String contentType;

  const PaymentReceipt({
    required this.id,
    required this.fileName,
    required this.contentType,
  });

  factory PaymentReceipt.fromJson(Map<String, dynamic> json) => PaymentReceipt(
        id: json['id'] as String? ?? '',
        fileName: json['originalFileName'] as String? ?? appText('Receipt', 'ደረሰኝ'),
        contentType: json['contentType'] as String? ?? 'image/jpeg',
      );
}

class PaymentModel {
  final String id;
  final String orderId;
  final String kind;
  final String method;
  final String status;
  final double amount;
  final String? reference;
  final String? notes;
  final PaymentReceipt? receipt;
  final DateTime createdAt;

  PaymentModel({
    required this.id,
    required this.orderId,
    required this.kind,
    required this.method,
    required this.status,
    required this.amount,
    this.reference,
    this.notes,
    this.receipt,
    required this.createdAt,
  });

  bool get isDeposit => kind == 'DEPOSIT';
  bool get isCompleted => status == 'COMPLETED';
  bool get isPending => status == 'PENDING' || status == 'PROCESSING';
  bool get isFailed => status == 'FAILED';

  factory PaymentModel.fromJson(Map<String, dynamic> json) => PaymentModel(
        id: json['id'] as String? ?? '',
        orderId: json['orderId'] as String? ?? '',
        kind: json['kind'] as String? ?? 'DEPOSIT',
        method: json['method'] as String? ?? 'OTHER',
        status: json['status'] as String? ?? 'PENDING',
        amount: double.tryParse(json['amount']?.toString() ?? '0') ?? 0,
        reference: json['transactionReference'] as String?,
        notes: json['notes'] as String?,
        receipt: json['receipt'] is Map<String, dynamic>
            ? PaymentReceipt.fromJson(json['receipt'] as Map<String, dynamic>)
            : null,
        createdAt: DateTime.tryParse(json['createdAt']?.toString() ?? '') ?? DateTime.now(),
      );
}

class SupportContact {
  final String email;
  final String phone;
  final String verificationNote;

  const SupportContact({
    required this.email,
    required this.phone,
    required this.verificationNote,
  });

  static SupportContact get fallback => SupportContact(
        email: 'support@listro.com',
        phone: '+251900000000',
        verificationNote: appText(
          'Verification usually takes 24-48 hours.',
          'ማረጋገጥ አብዛኛውን ጊዜ ከ24-48 ሰዓታት ይወስዳል።',
        ),
      );

  factory SupportContact.fromJson(Map<String, dynamic> json) => SupportContact(
        email: json['email'] as String? ?? fallback.email,
        phone: json['phone'] as String? ?? fallback.phone,
        verificationNote:
            json['verificationNote'] as String? ?? fallback.verificationNote,
      );
}

class PaymentRequirements {
  final double total;
  final double depositRequired;
  final double depositPaid;
  final double depositMissing;
  final double outstanding;
  final bool depositComplete;
  final bool fullyPaid;
  final String status;

  PaymentRequirements({
    required this.total,
    required this.depositRequired,
    required this.depositPaid,
    required this.depositMissing,
    required this.outstanding,
    required this.depositComplete,
    required this.fullyPaid,
    required this.status,
  });

  factory PaymentRequirements.fromJson(Map<String, dynamic> json) => PaymentRequirements(
        total: double.tryParse(json['total']?.toString() ?? '0') ?? 0,
        depositRequired: double.tryParse(json['depositRequired']?.toString() ?? '0') ?? 0,
        depositPaid: double.tryParse(json['depositPaid']?.toString() ?? '0') ?? 0,
        depositMissing: double.tryParse(json['depositMissing']?.toString() ?? '0') ?? 0,
        outstanding: double.tryParse(json['outstanding']?.toString() ?? '0') ?? 0,
        depositComplete: json['depositComplete'] as bool? ?? false,
        fullyPaid: json['fullyPaid'] as bool? ?? false,
        status: json['status'] as String? ?? 'PLACED',
      );
}

class DeliveryModel {
  final String id;
  final String orderId;
  final String type;
  final String status;
  final String? addressLine;
  final String? subCity;
  final String? woreda;
  final String? houseNumber;
  final String? landmark;
  final String? city;
  final String? recipientName;
  final String? phone;
  final OrderModel? order;
  final String? assigneeName;
  final DateTime? completedAt;

  DeliveryModel({
    required this.id,
    required this.orderId,
    required this.type,
    required this.status,
    this.addressLine,
    this.subCity,
    this.woreda,
    this.houseNumber,
    this.landmark,
    this.city,
    this.recipientName,
    this.phone,
    this.order,
    this.assigneeName,
    this.completedAt,
  });

  bool get isPickup => type == 'PICKUP';
  bool get isDone => status == 'COMPLETED';

  String get customerName {
    final fromOrder = order?.customerName ?? '';
    if (fromOrder.isNotEmpty) return fromOrder;
    return recipientName ?? '';
  }

  String get customerPhone {
    final fromAddress = phone ?? '';
    if (fromAddress.isNotEmpty) return fromAddress;
    return order?.customerPhone ?? '';
  }

  String get location => [
        addressLine,
        subCity,
        woreda,
        houseNumber,
        landmark,
        city,
      ].where((value) => value != null && value.isNotEmpty).join(', ');

  factory DeliveryModel.fromJson(Map<String, dynamic> json) {
    final address = json['address'] as Map<String, dynamic>?;
    final employee = json['employee'] as Map<String, dynamic>?;
    final employeeUser = employee?['user'] as Map<String, dynamic>?;
    final order = json['order'] as Map<String, dynamic>?;
    return DeliveryModel(
      id: json['id'] as String? ?? '',
      orderId: json['orderId'] as String? ?? '',
      type: json['type'] as String? ?? 'PICKUP',
      status: json['status'] as String? ?? 'PENDING',
      addressLine: address?['addressLine'] as String?,
      subCity: address?['subCity'] as String?,
      woreda: address?['woreda'] as String?,
      houseNumber: address?['houseNumber'] as String?,
      landmark: address?['landmark'] as String?,
      city: address?['city'] as String?,
      recipientName: address?['recipientName'] as String?,
      phone: address?['phone'] as String?,
      order: order == null ? null : OrderModel.fromJson(order),
      assigneeName: employeeUser == null
          ? null
          : '${employeeUser['firstName'] ?? ''} ${employeeUser['lastName'] ?? ''}'.trim(),
      completedAt: DateTime.tryParse(json['completedAt']?.toString() ?? ''),
    );
  }
}

class WashingTaskModel {
  final String id;
  final String orderId;
  final String status;
  final String orderStatus;
  final String serviceName;
  final String shoeCategory;
  final int quantity;
  final String? notes;
  final String? bookingCode;

  WashingTaskModel({
    required this.id,
    required this.orderId,
    required this.status,
    required this.orderStatus,
    required this.serviceName,
    required this.shoeCategory,
    required this.quantity,
    this.notes,
    this.bookingCode,
  });

  bool get isCompleted => status == 'COMPLETED';
  bool get canAssignOperator => orderStatus == 'RECEIVED_AT_CENTER';

  factory WashingTaskModel.fromJson(Map<String, dynamic> json) {
    final item = json['orderItem'] as Map<String, dynamic>? ?? {};
    final order = json['order'] as Map<String, dynamic>? ?? {};
    return WashingTaskModel(
      id: json['id'] as String? ?? '',
      orderId: json['orderId'] as String? ?? '',
      status: json['status'] as String? ?? 'PENDING',
      orderStatus: order['status'] as String? ?? '',
      serviceName: item['serviceName'] as String? ??
          appText('Cleaning service', 'የጽዳት አገልግሎት'),
      shoeCategory:
          item['shoeCategory'] as String? ?? appText('Shoes', 'ጫማዎች'),
      quantity: int.tryParse(item['quantity']?.toString() ?? '1') ?? 1,
      notes: json['notes'] as String?,
      bookingCode: order['bookingCode'] as String?,
    );
  }
}

class EmployeeModel {
  final String id;
  final String name;
  final String role;
  final bool isFree;
  final int activeDeliveriesCount;
  final int activeTasksCount;

  EmployeeModel({
    required this.id,
    required this.name,
    required this.role,
    this.isFree = true,
    this.activeDeliveriesCount = 0,
    this.activeTasksCount = 0,
  });

  factory EmployeeModel.fromJson(Map<String, dynamic> json) {
    final user = json['user'] as Map<String, dynamic>? ?? {};
    return EmployeeModel(
      id: json['id'] as String? ?? '',
      name: '${user['firstName'] ?? ''} ${user['lastName'] ?? ''}'.trim(),
      role: user['role'] as String? ?? 'EMPLOYEE',
      isFree: json['isFree'] as bool? ?? true,
      activeDeliveriesCount:
          int.tryParse(json['activeDeliveriesCount']?.toString() ?? '0') ?? 0,
      activeTasksCount:
          int.tryParse(json['activeTasksCount']?.toString() ?? '0') ?? 0,
    );
  }
}

class RatingModel {
  final int score;
  final String? comment;

  RatingModel({required this.score, this.comment});

  factory RatingModel.fromJson(Map<String, dynamic> json) => RatingModel(
        score: int.tryParse(json['score']?.toString() ?? '0') ?? 0,
        comment: json['comment'] as String?,
      );
}
