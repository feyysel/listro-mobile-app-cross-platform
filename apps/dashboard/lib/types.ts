export type Role = 'CUSTOMER' | 'DELIVERY' | 'OPERATOR' | 'MANAGER' | 'ADMIN';

export interface ReceiptAttachment {
  id: string;
  contentType: string;
  originalFileName: string;
  sizeBytes: number;
  createdAt: string;
}

export interface SessionUser {
  id: string;
  firstName: string;
  lastName: string | null;
  email: string;
  role: Role;
  customerId?: string | null;
  employeeId?: string | null;
  branchIds?: string[];
  branches?: Array<{
    id: string;
    name: string;
    code: string;
    city?: string;
  }>;
}

export interface OrderSummary {
  id: string;
  bookingCode: string;
  status: string;
  totalAmount: string | number;
  currency: string;
  placedAt: string;
  completedAt?: string | null;
  customer: {
    user: {
      firstName: string;
      lastName: string | null;
      email: string;
      phone: string | null;
    };
  };
  branch: { name: string; code: string } | null;
  _count: { items: number };
  deliveries?: Array<{
    id: string;
    type: string;
    status: string;
    employee?: { user: { firstName: string; lastName: string | null } } | null;
  }>;
  payments?: Array<{
    id: string;
    kind?: string;
    amount: string | number;
    method: string;
    status: string;
    transactionReference?: string | null;
    paidAt?: string | null;
    createdAt: string;
  }>;
}

export interface OrderDetail extends OrderSummary {
  customerNotes: string | null;
  subtotal: string | number;
  discount: string | number;
  tax: string | number;
  pickupAddress: Record<string, unknown>;
  returnAddress: Record<string, unknown> | null;
  items: Array<{
    id: string;
    serviceName: string;
    shoeCategory: string;
    shoeBrand: string | null;
    quantity: number;
    totalPrice: string | number;
    washingTask?: {
      id: string;
      status: string;
      operator?: {
        id: string;
        user: { firstName: string; lastName: string | null };
      } | null;
    } | null;
  }>;
  deliveries: Array<{
    id: string;
    type: string;
    status: string;
    employee?: { user: { firstName: string; lastName: string | null } } | null;
  }>;
  statusHistory: Array<{
    id: string;
    previousStatus: string | null;
    newStatus: string;
    note: string | null;
    createdAt: string;
  }>;
  payments: Array<{
    id: string;
    kind: string;
    amount: string | number;
    method: string;
    status: string;
    transactionReference: string | null;
    notes: string | null;
    createdAt: string;
    receipt?: ReceiptAttachment | null;
  }>;
}

export interface SupportContact {
  email: string;
  phone: string;
  verificationNote: string;
}

export interface CleaningService {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
  estimatedDurationMinutes: number | null;
  createdAt: string;
  updatedAt: string;
  branchServices: Array<{
    id: string;
    branchId: string;
    price: string | number;
    isActive: boolean;
    branch: { id: string; name: string; code: string };
  }>;
}

export interface DashboardMetrics {
  orderCounts: Record<string, number>;
  todayOrders: number;
  activePickups: number;
  activeReturns: number;
  washingCounts: Record<string, number>;
  overdueTasks: number;
  collectedRevenue: number;
  completedPayments: number;
  failedDeliveries: number;
  generatedAt: string;
}

export interface BranchOverviewRow {
  id: string;
  name: string;
  code: string;
  city: string;
  status: string;
  employees: number;
  orders: number;
  todayOrders: number;
  activeOrders: number;
  orderCounts: Record<string, number>;
  collectedRevenue: number;
  completedPayments: number;
  washingInProgress: number;
  overdueTasks: number;
  activePickups: number;
  activeReturns: number;
  failedDeliveries: number;
}

export interface BranchOverview {
  generatedAt: string;
  totals: {
    branches: number;
    activeBranches: number;
    employees: number;
    todayOrders: number;
    activeOrders: number;
    collectedRevenue: number;
    completedPayments: number;
    washingInProgress: number;
    overdueTasks: number;
    activePickups: number;
    activeReturns: number;
    failedDeliveries: number;
    orderCounts: Record<string, number>;
  };
  branches: BranchOverviewRow[];
}

export interface Page<T> {
  items: T[];
  meta: { page: number; limit: number; total: number; pages: number };
}

export interface WashingTask {
  id: string;
  status: string;
  instructions: string | null;
  createdAt: string;
  order: {
    id: string;
    bookingCode: string;
    status: string;
    customer: { user: { firstName: string; lastName: string | null } };
  };
  orderItem: {
    serviceName: string;
    shoeCategory: string;
    shoeBrand: string | null;
    shoeColor: string | null;
  };
  operator?: {
    user: { firstName: string; lastName: string | null };
  } | null;
}

export interface Delivery {
  id: string;
  type: string;
  status: string;
  scheduledAt: string | null;
  completedAt?: string | null;
  order: {
    bookingCode: string;
    status: string;
    customer: { user: { firstName: string; lastName: string | null } };
  };
  employee?: { user: { firstName: string; lastName: string | null } } | null;
  address?: Record<string, unknown> | null;
}

export interface PaymentRecord {
  id: string;
  orderId: string;
  amount: string | number;
  currency: string;
  kind: string;
  method: string;
  status: string;
  transactionReference: string | null;
  notes: string | null;
  createdAt: string;
  paidAt: string | null;
  receipt?: ReceiptAttachment | null;
  order: {
    bookingCode: string;
    status: string;
    customer: { user: { firstName: string; lastName: string | null } };
  };
}

export interface Expense {
  id: string;
  title: string;
  category: string;
  amount: string | number;
  currency: string;
  expenseDate: string;
  method?: string | null;
  reference?: string | null;
  notes?: string | null;
  branchId?: string | null;
  branch?: { id: string; name: string; code: string } | null;
  createdAt: string;
}

export interface ExpenseSummary {
  totalExpenses: number;
  expenseCount: number;
  totalRevenue: number;
  completedPayments: number;
  netProfit: number;
  byCategory: Array<{ category: string; amount: number; count: number }>;
}
