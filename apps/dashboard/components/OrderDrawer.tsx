'use client';

import {
  Check,
  CircleCheck,
  Clock3,
  Mail,
  Package,
  Phone,
  Play,
  Star,
  Upload,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { api, patch, post } from '@/lib/api';
import { enumLabel, tCurrent, useI18n } from '@/lib/i18n';
import { useLiveRefresh } from '@/lib/realtime';
import { useStoredUser } from '@/lib/session';
import type {
  OrderDetail,
  Role,
  SessionUser,
  SupportContact,
} from '@/lib/types';
import { Card, dateTime, Empty, money, Skeleton, StatusBadge } from './ui';

interface Employee {
  id: string;
  role: string;
  name: string;
  isFree?: boolean;
  activeDeliveriesCount?: number;
  activeTasksCount?: number;
}

interface PaymentRequirements {
  depositRequired: number;
  depositPaid: number;
  depositMissing: number;
  depositComplete: boolean;
  outstanding: number;
  fullyPaid: boolean;
  status: string;
}

interface RatingRecord {
  score: number;
  comment: string | null;
}

export function OrderDrawer({
  orderId,
  onClose,
  onChanged,
  notify,
}: {
  orderId: string | null;
  onClose: () => void;
  onChanged: () => void;
  notify: (message: string, error?: boolean) => void;
}) {
  const { t, lang } = useI18n();
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [requirements, setRequirements] = useState<PaymentRequirements | null>(null);
  const [rating, setRating] = useState<RatingRecord | null>(null);
  const [support, setSupport] = useState<SupportContact | null>(null);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [selectedDriver, setSelectedDriver] = useState('');
  const [selectedReturnDriver, setSelectedReturnDriver] = useState('');
  const [operatorAssignments, setOperatorAssignments] = useState<Record<string, string>>({});
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('BANK_TRANSFER');
  const [paymentReference, setPaymentReference] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [score, setScore] = useState(5);
  const [comment, setComment] = useState('');
  const [pendingAction, setPendingAction] = useState<string | null>(null);
  const busy = pendingAction !== null;
  const user = useStoredUser<SessionUser>();
  const role = user?.role as Role | undefined;
  const isManager = role === 'MANAGER' || role === 'ADMIN';
  const isOperator = role === 'OPERATOR' || isManager;
  const isCustomer = role === 'CUSTOMER';
  const canManageTask = (
    task: NonNullable<OrderDetail['items'][number]['washingTask']>,
  ) => {
    if (isManager) return true;
    if (role !== 'OPERATOR') return false;
    return Boolean(task.operator?.id && task.operator.id === user?.employeeId);
  };

  const load = useCallback(async () => {
    if (!orderId) return;
    try {
      const [detail, paymentStatus, existingRating, contact] =
        await Promise.all([
          api<OrderDetail>(`/orders/${orderId}`),
          api<PaymentRequirements>(`/orders/${orderId}/payment-requirements`),
          api<RatingRecord | null>(`/orders/${orderId}/rating`),
          api<SupportContact>('/support/contact').catch(() => null),
        ]);
      setOrder(detail);
      setRequirements(paymentStatus);
      setRating(existingRating);
      setSupport(contact);
    } catch (error) {
      notify(error instanceof Error ? error.message : tCurrent('Unable to load order'), true);
    }
  }, [orderId, notify]);

  useEffect(() => {
    setSelectedDriver('');
    setSelectedReturnDriver('');
    setOperatorAssignments({});
    setReceiptFile(null);
    void load();
    if (isManager) {
      const employeeQuery = (role: string) =>
        api<{
          items: Array<{
            id: string;
            role?: string;
            isFree?: boolean;
            activeDeliveriesCount?: number;
            activeTasksCount?: number;
            user: { firstName: string; lastName: string | null; role?: string };
          }>;
        }>(`/employees?role=${role}&limit=100`);
      Promise.all([employeeQuery('DELIVERY'), employeeQuery('OPERATOR')])
        .then(([deliveryResult, operatorResult]) =>
          setEmployees(
            [...deliveryResult.items, ...operatorResult.items].map((employee) => ({
              id: employee.id,
              role: employee.user.role ?? employee.role ?? '',
              name: `${employee.user.firstName} ${employee.user.lastName ?? ''}`.trim(),
              isFree: employee.isFree,
              activeDeliveriesCount: employee.activeDeliveriesCount,
              activeTasksCount: employee.activeTasksCount,
            })),
          ),
        )
        .catch(() => setEmployees([]));
    }
  }, [load, isManager]);

  useLiveRefresh(() => void load());

  async function run(action: () => Promise<unknown>, message: string, key = message) {
    if (busy) return;
    setPendingAction(key);
    try {
      await action();
      notify(message);
      void load();
      void Promise.resolve(onChanged());
    } catch (error) {
      notify(error instanceof Error ? error.message : t('Action failed'), true);
    } finally {
      setPendingAction(null);
    }
  }

  function receiptContentType(file: File) {
    if (['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return file.type;
    const extension = file.name.split('.').pop()?.toLowerCase();
    if (extension === 'png') return 'image/png';
    if (extension === 'webp') return 'image/webp';
    if (extension === 'jpg' || extension === 'jpeg') return 'image/jpeg';
    return null;
  }

  async function uploadReceipt(file: File) {
    const contentType = receiptContentType(file);
    if (!contentType) throw new Error(t('Receipt must be a JPG, PNG or WebP image'));
    if (file.size > 10 * 1024 * 1024) throw new Error(t('Receipt image must be 10MB or smaller'));
    const signed = await post<{ assetId: string; uploadUrl: string }>('/uploads/sign', {
      fileName: file.name,
      contentType,
      sizeBytes: file.size,
      entityType: 'PAYMENT_RECEIPT',
    });
    const upload = await fetch(signed.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': contentType },
      body: file,
    });
    if (!upload.ok) throw new Error(t('Receipt upload failed. Please try again.'));
    return signed.assetId;
  }

  async function viewReceipt(assetId: string) {
    try {
      const result = await api<{ url: string }>(`/uploads/${assetId}/url`);
      window.open(result.url, '_blank', 'noopener,noreferrer');
    } catch (error) {
      notify(error instanceof Error ? error.message : t('Unable to open receipt'), true);
    }
  }

  async function recordPayment(kind: 'DEPOSIT' | 'FINAL') {
    if (!order || !requirements) return;
    const suggested = kind === 'DEPOSIT' ? requirements.depositMissing : requirements.outstanding;
    const amount = paymentAmount ? Number(paymentAmount) : suggested;
    if (!amount || amount <= 0) {
      notify(t('This payment is already satisfied'), true);
      return;
    }
    if (!receiptFile) {
      notify(t('Upload a receipt image before submitting payment'), true);
      return;
    }
    setPendingAction(`payment:${kind}`);
    try {
      const receiptAssetId = await uploadReceipt(receiptFile);
      await post(`/orders/${order.id}/payments`, {
        kind,
        amount,
        method: paymentMethod,
        transactionReference: paymentReference.trim() || undefined,
        receiptAssetId,
      });
      setPaymentAmount('');
      setPaymentReference('');
      setReceiptFile(null);
      notify(
        kind === 'DEPOSIT'
          ? t('Deposit submitted for verification')
          : t('Final payment submitted for verification'),
      );
      void load();
      void Promise.resolve(onChanged());
    } catch (error) {
      notify(error instanceof Error ? error.message : t('Payment failed'), true);
    } finally {
      setPendingAction(null);
    }
  }

  async function submitRating() {
    if (!order) return;
    setPendingAction('rating');
    try {
      await post(`/orders/${order.id}/rating`, { score, comment: comment.trim() || null });
      setComment('');
      notify(t('Thank you for rating the service'));
      void load();
      void Promise.resolve(onChanged());
    } catch (error) {
      notify(error instanceof Error ? error.message : t('Rating failed'), true);
    } finally {
      setPendingAction(null);
    }
  }

  if (!orderId) return null;

  const customerName = order
    ? `${order.customer.user.firstName} ${order.customer.user.lastName ?? ''}`.trim()
    : '';
  const driverEmployees = employees.filter((employee) => employee.role === 'DELIVERY');
  const operatorEmployees = employees.filter((employee) => employee.role === 'OPERATOR');
  const employeeLabel = (employee: Employee) => {
    if (employee.role === 'DELIVERY') {
      const status = employee.isFree ? t('Free') : t('Busy');
      const count = employee.activeDeliveriesCount ?? 0;
      return count > 0 ? `${employee.name} (${status} · ${count})` : `${employee.name} (${status})`;
    }
    if (employee.role === 'OPERATOR') {
      const count = employee.activeTasksCount ?? 0;
      return count > 0 ? `${employee.name} (${t('Busy')} · ${count})` : `${employee.name} (${t('Free')})`;
    }
    return employee.name;
  };
  const pickupDelivery = order?.deliveries.find((delivery) => delivery.type === 'PICKUP');
  const returnDelivery = order?.deliveries.find((delivery) => delivery.type === 'RETURN');
  const isAwaitingPayment = (status: string) =>
    status === 'PENDING' || status === 'PROCESSING';
  const pendingPayment = order?.payments.find((payment) =>
    isAwaitingPayment(payment.status),
  );
  const pendingDeposit = order?.payments.find(
    (payment) => payment.kind === 'DEPOSIT' && isAwaitingPayment(payment.status),
  );
  const pendingFinal = order?.payments.find(
    (payment) => payment.kind === 'FINAL' && isAwaitingPayment(payment.status),
  );
  const failedPayment = order?.payments.find(
    (payment) => payment.status === 'FAILED',
  );
  const showSupportCard =
    !isOperator &&
    !pendingPayment &&
    (Boolean(failedPayment) ||
      (isCustomer && ['REJECTED', 'CANCELLED'].includes(order?.status ?? '')));
  const allTasksComplete = order?.items.length
    ? order.items.every((item) => item.washingTask?.status === 'COMPLETED')
    : false;
  const canMarkReady =
    isOperator &&
    allTasksComplete &&
    !['READY_FOR_DELIVERY', 'OUT_FOR_DELIVERY', 'DELIVERED'].includes(order?.status ?? '');

  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-label={t('Order details')}>
        <div className="drawer-header">
          <div>
            <div className="eyebrow">{t('Order workspace')}</div>
            <h2 className="title" style={{ fontSize: 24 }}>{order ? order.bookingCode : <Skeleton width={160} height={24} />}</h2>
            <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
              {order ? <StatusBadge status={order.status} /> : <Skeleton width={90} height={22} radius={999} />}
              {order ? <span className="cell-muted">{dateTime(order.placedAt)}</span> : <Skeleton width={110} height={12} />}
            </div>
          </div>
          <button className="icon-button" onClick={onClose} aria-label={t('Close')}><X size={18} /></button>
        </div>

        <div className="drawer-body">
          {!order ? (
            <div aria-hidden>
              <div className="drawer-section">
                <Skeleton width="40%" height={13} />
                <div className="detail-grid" style={{ marginTop: 14 }}>
                  {Array.from({ length: 4 }).map((_, index) => (
                    <div className="detail-box" key={index}>
                      <Skeleton width="45%" height={10} />
                      <div style={{ marginTop: 8 }}><Skeleton width="80%" height={14} /></div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="drawer-section">
                <Skeleton width="25%" height={13} />
                {Array.from({ length: 2 }).map((_, index) => (
                  <div className="detail-box" key={index} style={{ marginTop: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                      <Skeleton width="45%" height={13} />
                      <Skeleton width={64} height={13} />
                    </div>
                    <div style={{ marginTop: 8 }}><Skeleton width="65%" height={10} /></div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <>
              <div className="drawer-section">
                <h4>{t('Customer & destination')}</h4>
                <div className="detail-grid">
                  <div className="detail-box"><span>{t('Customer')}</span><strong>{customerName}</strong></div>
                  <div className="detail-box"><span>{t('Phone')}</span><strong>{order.customer.user.phone ?? '—'}</strong></div>
                  <div className="detail-box"><span>{t('Branch')}</span><strong>{order.branch?.name ?? t('Unassigned')}</strong></div>
                  <div className="detail-box"><span>{t('Total')}</span><strong>{money(order.totalAmount, order.currency)}</strong></div>
                </div>
              </div>

              <div className="drawer-section">
                <h4>{t('Items')}</h4>
                {order.items.map((item) => (
                  <div className="detail-box" key={item.id} style={{ marginBottom: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
                      <strong>{item.serviceName}</strong>
                      <span>{money(item.totalPrice, order.currency)}</span>
                    </div>
                    <div className="cell-muted" style={{ marginTop: 5 }}>
                      {item.shoeBrand ?? t('Unbranded')} · {enumLabel(item.shoeCategory, lang)} · {t('Qty {count}', { count: item.quantity })}
                    </div>
                    {item.washingTask ? (
                      <div
                        style={{
                          marginTop: 8,
                          display: 'flex',
                          alignItems: 'center',
                          gap: 8,
                          flexWrap: 'wrap',
                        }}
                      >
                        <StatusBadge status={item.washingTask.status} />
                        {item.washingTask.operator ? (
                          <span className="cell-muted" style={{ fontSize: 11 }}>
                            {item.washingTask.operator.user.firstName}{' '}
                            {item.washingTask.operator.user.lastName ?? ''}
                          </span>
                        ) : null}
                        {isManager && !item.washingTask.operator ? (
                          <div style={{ display: 'flex', gap: 8, width: '100%' }}>
                            <select
                              className="filter-input"
                              value={operatorAssignments[item.washingTask.id] ?? ''}
                              onChange={(event) =>
                                setOperatorAssignments((current) => ({
                                  ...current,
                                  [item.washingTask!.id]: event.target.value,
                                }))
                              }
                            >
                              <option value="">{t('Select operator')}</option>
                              {operatorEmployees.map((employee) => (
                                <option key={employee.id} value={employee.id}>
                                  {employee.name}
                                </option>
                              ))}
                            </select>
                            <button
                              className="btn btn-secondary btn-sm"
                              disabled={
                                !operatorAssignments[item.washingTask.id] || busy
                              }
                              onClick={() =>
                                run(
                                  () =>
                                    post(`/washing-tasks/${item.washingTask!.id}/assign`, {
                                      operatorId:
                                        operatorAssignments[item.washingTask!.id],
                                    }),
                                  t('Operator assigned'),
                                )
                              }
                            >
                              {t('Assign operator')}
                            </button>
                          </div>
                        ) : null}
                        {canManageTask(item.washingTask) &&
                        item.washingTask.operator &&
                        ['PENDING', 'ASSIGNED'].includes(item.washingTask.status) ? (
                          <button
                            className="btn btn-secondary btn-sm"
                            disabled={busy}
                            onClick={() =>
                              run(
                                () =>
                                  patch(`/washing-tasks/${item.washingTask!.id}/status`, {
                                    status: 'IN_PROGRESS',
                                  }),
                                t('Cleaning started'),
                                `start:${item.washingTask!.id}`,
                              )
                            }
                          >
                            {pendingAction === `start:${item.washingTask.id}` ? (
                              <span className="spinner spinner-sm" />
                            ) : (
                              <Play size={14} />
                            )}{' '}
                            {t('Start cleaning')}
                          </button>
                        ) : null}
                        {canManageTask(item.washingTask) &&
                        item.washingTask.status === 'IN_PROGRESS' ? (
                          <button
                            className="btn btn-primary btn-sm"
                            disabled={busy}
                            onClick={() =>
                              run(
                                () =>
                                  patch(`/washing-tasks/${item.washingTask!.id}/status`, {
                                    status: 'COMPLETED',
                                  }),
                                t('Cleaning task completed'),
                                `finish:${item.washingTask!.id}`,
                              )
                            }
                          >
                            {pendingAction === `finish:${item.washingTask.id}` ? (
                              <span className="spinner spinner-sm" />
                            ) : (
                              <CircleCheck size={15} />
                            )}{' '}
                            {t('Finish cleaning')}
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>

              {requirements ? (
                <div className="drawer-section">
                  <h4>{t('Payment status')}</h4>
                  <div className="detail-grid">
                    <div className="detail-box">
                      <span>{t('50% deposit')}</span>
                      <strong>
                        {money(requirements.depositPaid, order.currency)} / {money(requirements.depositRequired, order.currency)}
                      </strong>
                    </div>
                    <div className="detail-box">
                      <span>{t('Remaining balance')}</span>
                      <strong>{money(requirements.outstanding, order.currency)}</strong>
                    </div>
                  </div>
                  {pendingPayment ? (
                    <div className="detail-box" style={{ marginTop: 12 }}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          gap: 12,
                        }}
                      >
                        <strong>{t('Payment awaiting verification')}</strong>
                        <StatusBadge status={pendingPayment.status} />
                      </div>
                      <div className="cell-muted" style={{ marginTop: 6 }}>
                        {t(
                          pendingPayment.kind === 'DEPOSIT'
                            ? 'Your deposit is being reviewed.'
                            : 'Your final payment is being reviewed.',
                        )}{' '}
                        {support?.verificationNote}
                      </div>
                      <SupportLinks contact={support} />
                    </div>
                  ) : null}
                  {isCustomer && !requirements.depositComplete && !pendingDeposit ? (
                    <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                      <input
                        className="filter-input"
                        type="number"
                        min={requirements.depositMissing}
                        placeholder={t('Deposit {amount}', {
                          amount: money(requirements.depositMissing, order.currency),
                        })}
                        value={paymentAmount}
                        onChange={(event) => setPaymentAmount(event.target.value)}
                      />
                      <select
                        className="filter-input"
                        value={paymentMethod}
                        onChange={(event) => setPaymentMethod(event.target.value)}
                      >
                        <option value="TELEBIRR">{enumLabel('TELEBIRR', lang)}</option>
                        <option value="CBE_BIRR">{enumLabel('CBE_BIRR', lang)}</option>
                        <option value="BANK_TRANSFER">{enumLabel('BANK_TRANSFER', lang)}</option>
                        <option value="CARD">{enumLabel('CARD', lang)}</option>
                      </select>
                      <input
                        className="filter-input"
                        placeholder={t('Transaction reference')}
                        value={paymentReference}
                        onChange={(event) => setPaymentReference(event.target.value)}
                      />
                      <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                        <Upload size={14} />
                        {receiptFile ? receiptFile.name : t('Upload receipt')}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          style={{ display: 'none' }}
                          onChange={(event) => setReceiptFile(event.target.files?.[0] ?? null)}
                        />
                      </label>
                      <button
                        className="btn btn-primary btn-sm"
                        disabled={busy}
                        onClick={() => void recordPayment('DEPOSIT')}
                      >
                        {pendingAction === 'payment:DEPOSIT' ? (
                          <span className="spinner spinner-sm" />
                        ) : null}{' '}
                        {t('Pay deposit')}
                      </button>
                    </div>
                  ) : null}
                  {isCustomer &&
                  requirements.depositComplete &&
                  !requirements.fullyPaid &&
                  !pendingFinal &&
                  ['READY_FOR_DELIVERY', 'OUT_FOR_DELIVERY', 'DELIVERED'].includes(order.status) ? (
                    <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                      <input
                        className="filter-input"
                        type="number"
                        min={requirements.outstanding}
                        placeholder={t('Balance {amount}', {
                          amount: money(requirements.outstanding, order.currency),
                        })}
                        value={paymentAmount}
                        onChange={(event) => setPaymentAmount(event.target.value)}
                      />
                      <select
                        className="filter-input"
                        value={paymentMethod}
                        onChange={(event) => setPaymentMethod(event.target.value)}
                      >
                        <option value="TELEBIRR">{enumLabel('TELEBIRR', lang)}</option>
                        <option value="CBE_BIRR">{enumLabel('CBE_BIRR', lang)}</option>
                        <option value="BANK_TRANSFER">{enumLabel('BANK_TRANSFER', lang)}</option>
                        <option value="CARD">{enumLabel('CARD', lang)}</option>
                      </select>
                      <input
                        className="filter-input"
                        placeholder={t('Transaction reference')}
                        value={paymentReference}
                        onChange={(event) => setPaymentReference(event.target.value)}
                      />
                      <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                        <Upload size={14} />
                        {receiptFile ? receiptFile.name : t('Upload receipt')}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          style={{ display: 'none' }}
                          onChange={(event) => setReceiptFile(event.target.files?.[0] ?? null)}
                        />
                      </label>
                      <button
                        className="btn btn-primary btn-sm"
                        disabled={busy}
                        onClick={() => void recordPayment('FINAL')}
                      >
                        {pendingAction === 'payment:FINAL' ? (
                          <span className="spinner spinner-sm" />
                        ) : null}{' '}
                        {t('Pay balance')}
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}

              <div className="drawer-section">
                <h4>{t('Deliveries')}</h4>
                <div className="list-plain">
                  <div className="list-row">
                    <div>
                      <div className="cell-strong">{t('Picked up by')}</div>
                      <div className="cell-muted">
                        {pickupDelivery?.employee
                          ? `${pickupDelivery.employee.user.firstName} ${pickupDelivery.employee.user.lastName ?? ''}`.trim()
                          : t('Not assigned')}
                      </div>
                    </div>
                    {pickupDelivery ? <StatusBadge status={pickupDelivery.status} /> : <span className="cell-muted">-</span>}
                  </div>
                  <div className="list-row">
                    <div>
                      <div className="cell-strong">{t('Returned by')}</div>
                      <div className="cell-muted">
                        {returnDelivery?.employee
                          ? `${returnDelivery.employee.user.firstName} ${returnDelivery.employee.user.lastName ?? ''}`.trim()
                          : t('Not assigned')}
                      </div>
                    </div>
                    {returnDelivery ? <StatusBadge status={returnDelivery.status} /> : <span className="cell-muted">-</span>}
                  </div>
                </div>
              </div>

              <div className="drawer-section">
                <h4>{t('Workflow history')}</h4>
                <div className="timeline">
                  {order.statusHistory.map((entry) => (
                    <div className="timeline-item" key={entry.id}>
                      <strong>{enumLabel(entry.newStatus, lang)}</strong>
                      <span>{dateTime(entry.createdAt)}{entry.note ? ` · ${entry.note}` : ''}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="drawer-section">
                <h4>{t('Actions')}</h4>
                <div className="drawer-actions">
                  {isManager && order.status === 'PLACED' ? (
                    <button
                      className="btn btn-primary btn-sm"
                      disabled={busy || !requirements?.depositComplete}
                      onClick={() => {
                        if (!window.confirm(t('Confirm this order?'))) return;
                        run(() => post(`/orders/${order.id}/confirm`, {}), t('Order confirmed'));
                      }}
                    >
                      <Check size={15} /> {t('Confirm order')}
                    </button>
                  ) : null}
                  {isManager && ['PLACED', 'CONFIRMED'].includes(order.status) ? (
                    <button
                      className="btn btn-danger btn-sm"
                      disabled={busy}
                      onClick={() => {
                        const reason = window.prompt(t('Reason for rejection'));
                        if (!reason) return;
                        if (!window.confirm(t('Reject this order?'))) return;
                        run(() => post(`/orders/${order.id}/reject`, { reason }), t('Order rejected'));
                      }}
                    >
                      <X size={15} /> {t('Reject')}
                    </button>
                  ) : null}
                  {['PLACED', 'CONFIRMED'].includes(order.status) ? (
                    <button
                      className="btn btn-secondary btn-sm"
                      disabled={busy}
                      onClick={() => {
                        if (!window.confirm(t('Cancel this order?'))) return;
                        const reason = window.prompt(t('Reason for cancellation (optional)')) ?? '';
                        run(() => post(`/orders/${order.id}/cancel`, reason ? { reason } : {}), t('Order cancelled'));
                      }}
                    >
                      {t('Cancel order')}
                    </button>
                  ) : null}
                  {isManager && ['CONFIRMED', 'DELIVERY_ASSIGNED'].includes(order.status) && !pickupDelivery ? (
                    <div style={{ width: '100%', display: 'flex', gap: 8, marginTop: 6 }}>
                      <select
                        className="filter-input"
                        value={selectedDriver}
                        onChange={(event) => setSelectedDriver(event.target.value)}
                      >
                        <option value="">{t('Select delivery person')}</option>
                        {driverEmployees.map((employee) => (
                          <option key={employee.id} value={employee.id}>{employeeLabel(employee)}</option>
                        ))}
                      </select>
                      <button
                        className="btn btn-primary btn-sm"
                        disabled={!selectedDriver || busy}
                        onClick={() => {
                          if (!window.confirm(t('Assign this pickup delivery?'))) return;
                          run(
                            () => post(`/orders/${order.id}/deliveries/pickup`, { employeeId: selectedDriver }),
                            t('Pickup assigned'),
                          );
                        }}
                      >
                        {t('Assign pickup')}
                      </button>
                    </div>
                  ) : null}
                  {isManager &&
                  order.status === 'READY_FOR_DELIVERY' &&
                  !returnDelivery?.employee ? (
                    <div style={{ width: '100%', display: 'flex', gap: 8, marginTop: 6 }}>
                      <select
                        className="filter-input"
                        value={selectedReturnDriver}
                        onChange={(event) => setSelectedReturnDriver(event.target.value)}
                      >
                        <option value="">{t('Select return driver')}</option>
                        {driverEmployees.map((employee) => (
                          <option key={employee.id} value={employee.id}>{employeeLabel(employee)}</option>
                        ))}
                      </select>
                      <button
                        className="btn btn-primary btn-sm"
                        disabled={!selectedReturnDriver || busy}
                        onClick={() => {
                          if (!window.confirm(t('Assign this return delivery?'))) return;
                          run(
                            () =>
                              post(`/orders/${order.id}/deliveries/return`, {
                                employeeId: selectedReturnDriver,
                              }),
                            t('Return delivery assigned'),
                          );
                        }}
                      >
                        {t('Assign return')}
                      </button>
                    </div>
                  ) : null}
                  {isManager &&
                  returnDelivery?.employee &&
                  ['READY_FOR_DELIVERY', 'OUT_FOR_DELIVERY'].includes(order.status) ? (
                    <div style={{ width: '100%', display: 'flex', gap: 8, marginTop: 6 }}>
                      <select
                        className="filter-input"
                        value={selectedReturnDriver}
                        onChange={(event) => setSelectedReturnDriver(event.target.value)}
                      >
                        <option value="">{t('Reassign return driver')}</option>
                        {driverEmployees.map((employee) => (
                          <option key={employee.id} value={employee.id}>{employeeLabel(employee)}</option>
                        ))}
                      </select>
                      <button
                        className="btn btn-secondary btn-sm"
                        disabled={!selectedReturnDriver || busy}
                        onClick={() => {
                          if (!window.confirm(t('Reassign this return delivery?'))) return;
                          run(
                            () =>
                              post(`/deliveries/${returnDelivery.id}/reassign`, {
                                employeeId: selectedReturnDriver,
                                reason: 'Return delivery reassigned by manager',
                              }),
                            t('Return delivery reassigned'),
                          );
                        }}
                      >
                        {t('Reassign return')}
                      </button>
                    </div>
                  ) : null}
                  {canMarkReady ? (
                    <button
                      className="btn btn-primary btn-sm"
                      disabled={busy}
                      onClick={() => {
                        if (!window.confirm(t('Mark this order as ready for delivery?'))) return;
                        run(() => post(`/orders/${order.id}/ready`), t('Order marked ready'));
                      }}
                    >
                      <Package size={15} /> {t('Mark ready')}
                    </button>
                  ) : null}
                  {isManager && pendingPayment ? (
                    <>
                      <button
                        className="btn btn-secondary btn-sm"
                        disabled={busy}
                        onClick={() => {
                          if (!window.confirm(t('Verify this payment?'))) return;
                          run(
                            () =>
                              post(`/payments/${pendingPayment.id}/verify`, {
                                status: 'COMPLETED',
                              }),
                            t('Payment verified'),
                          );
                        }}
                      >
                        <Clock3 size={15} /> {t('Verify payment')}
                      </button>
                      <button
                        className="btn btn-danger btn-sm"
                        disabled={busy}
                        onClick={() => {
                          const reason = window.prompt(
                            t('Reason for rejecting this payment'),
                          );
                          if (!reason || reason.trim().length < 3) {
                            notify(t('Enter a rejection reason of at least 3 characters'), true);
                            return;
                          }
                          if (!window.confirm(t('Reject this payment? This cannot be undone.'))) return;
                          run(
                            () =>
                              post(`/payments/${pendingPayment.id}/verify`, {
                                status: 'FAILED',
                                notes: reason.trim(),
                              }),
                            t('Payment rejected'),
                          );
                        }}
                      >
                        <X size={15} /> {t('Reject payment')}
                      </button>
                    </>
                  ) : null}
                  {!isManager && !isOperator && order.status === 'PLACED' ? (
                    <span className="cell-muted">{t('Waiting for manager confirmation.')}</span>
                  ) : null}
                </div>
              </div>

              {!isOperator ? (
                <Card title={t('Payments')}>
                  {order.payments.length === 0 ? (
                    <Empty title={t('No payments yet')} message={t('Payment records appear here once captured.')} />
                  ) : (
                    order.payments.map((payment) => (
                      <div className="detail-box" key={payment.id} style={{ marginBottom: 8 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <strong>{money(payment.amount, order.currency)}</strong>
                          <StatusBadge status={payment.status} />
                        </div>
                        <div className="cell-muted" style={{ marginTop: 5 }}>
                          {enumLabel(payment.kind, lang)} · {enumLabel(payment.method, lang)} · {dateTime(payment.createdAt)}
                        </div>
                        {payment.notes ? (
                          <div className="cell-muted" style={{ marginTop: 5 }}>
                            {payment.status === 'FAILED' ? `${t('Reason:')} ` : ''}
                            {payment.notes}
                          </div>
                        ) : null}
                        <div style={{ marginTop: 7 }}>
                          {payment.receipt ? (
                            <button
                              className="btn btn-secondary btn-sm"
                              onClick={() => void viewReceipt(payment.receipt!.id)}
                            >
                              {t('View receipt')}
                            </button>
                          ) : (
                            <span className="cell-muted" style={{ fontSize: 11 }}>
                              {t('No receipt attached')}
                            </span>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </Card>
              ) : null}

              {showSupportCard ? (
                <Card
                  title={t('Need help?')}
                 
                >
                  <p className="cell-muted" style={{ marginTop: 0 }}>
                    {failedPayment
                      ? t('You can retry the payment or contact support for help.')
                      : t('Contact support if your order is delayed, rejected, or cancelled.')}
                  </p>
                  <SupportLinks contact={support} />
                </Card>
              ) : null}

              {isCustomer && order.status === 'DELIVERED' ? (
                <Card title={t('Rate this service')}>
                  {rating ? (
                    <p className="cell-muted">{t('You rated this order {score}/5.', { score: rating.score })}</p>
                  ) : (
                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                      {[1, 2, 3, 4, 5].map((value) => (
                        <button
                          key={value}
                          className="icon-button"
                          aria-label={t('Rate {count} stars', { count: value })}
                          onClick={() => setScore(value)}
                        >
                          <Star size={18} fill={value <= score ? 'currentColor' : 'none'} />
                        </button>
                      ))}
                      <input
                        className="filter-input"
                        placeholder={t('Optional comment')}
                        value={comment}
                        onChange={(event) => setComment(event.target.value)}
                      />
                      <button
                        className="btn btn-primary btn-sm"
                        disabled={busy}
                        onClick={() => void submitRating()}
                      >
                        {pendingAction === 'rating' ? (
                          <span className="spinner spinner-sm" />
                        ) : null}{' '}
                        {t('Submit rating')}
                      </button>
                    </div>
                  )}
                </Card>
              ) : null}
            </>
          )}
        </div>
      </aside>
    </>
  );
}

function SupportLinks({ contact }: { contact: SupportContact | null }) {
  if (!contact) return null;
  return (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
      <a className="btn btn-secondary btn-sm" href={`mailto:${contact.email}`}>
        <Mail size={14} /> {contact.email}
      </a>
      <a className="btn btn-secondary btn-sm" href={`tel:${contact.phone}`}>
        <Phone size={14} /> {contact.phone}
      </a>
    </div>
  );
}
