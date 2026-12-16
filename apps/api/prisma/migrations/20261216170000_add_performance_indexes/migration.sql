-- Indexes for the most common list/report filters and sort orders.
-- Safe to re-run: index creation is conditional.

CREATE INDEX IF NOT EXISTS "Order_customerId_status_idx" ON "Order"("customerId", "status");
CREATE INDEX IF NOT EXISTS "Order_branchId_createdAt_idx" ON "Order"("branchId", "createdAt");
CREATE INDEX IF NOT EXISTS "Payment_orderId_kind_status_idx" ON "Payment"("orderId", "kind", "status");
CREATE INDEX IF NOT EXISTS "Delivery_employeeId_status_createdAt_idx" ON "Delivery"("employeeId", "status", "createdAt");
CREATE INDEX IF NOT EXISTS "Delivery_branchId_status_createdAt_idx" ON "Delivery"("branchId", "status", "createdAt");
CREATE INDEX IF NOT EXISTS "WashingTask_operatorId_status_createdAt_idx" ON "WashingTask"("operatorId", "status", "createdAt");
CREATE INDEX IF NOT EXISTS "WashingTask_branchId_status_createdAt_idx" ON "WashingTask"("branchId", "status", "createdAt");
CREATE INDEX IF NOT EXISTS "Notification_userId_createdAt_idx" ON "Notification"("userId", "createdAt");
