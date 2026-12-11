export const ORDER_LABELS: Record<string, string> = {
  placed: "Order placed", payment_verified: "Payment verified", confirmed: "Confirmed", inventory_reserved: "Stock reserved", picking: "Picking", packing: "Packing",
  ready_to_ship: "Ready to ship", shipped: "Shipped", in_transit: "In transit", out_for_delivery: "Out for delivery", delivered: "Delivered", payment_reconciled: "Payment reconciled",
  cancelled: "Cancelled", failed: "Failed", returned: "Returned",
};
/* button wording for moving an order into each status */
export const ORDER_ACTIONS: Record<string, string> = {
  payment_verified: "Verify payment", confirmed: "Confirm order", inventory_reserved: "Reserve stock", picking: "Start picking", packing: "Mark picked",
  ready_to_ship: "Mark packed & create label", shipped: "Hand to courier", in_transit: "Mark in transit", out_for_delivery: "Out for delivery", delivered: "Mark delivered",
  payment_reconciled: "Reconcile payment", cancelled: "Cancel order", failed: "Mark payment failed",
};
export const ORDER_FLOW = ["placed", "payment_verified", "confirmed", "inventory_reserved", "picking", "packing", "ready_to_ship", "shipped", "in_transit", "out_for_delivery", "delivered", "payment_reconciled"];
export const PAY_LABEL: Record<string, string> = { card: "Card", upi: "UPI", net: "Net banking", wallet: "Wallet", cod: "Cash on delivery" };
export const RETURN_LABELS: Record<string, string> = { requested: "Requested", approved: "Approved", rejected: "Rejected", pickup_scheduled: "Pickup scheduled", picked_up: "Picked up", received: "Received", qc_passed: "Quality check passed", qc_failed: "Quality check failed", refunded: "Refunded", replacement_shipped: "Replacement shipped", closed: "Closed" };
export const RETURN_ACTIONS: Record<string, string> = { approved: "Approve", rejected: "Reject", pickup_scheduled: "Schedule pickup", picked_up: "Mark picked up", received: "Mark received", qc_passed: "Pass quality check & restock", qc_failed: "Fail quality check", refunded: "Issue refund", replacement_shipped: "Ship replacement", closed: "Close" };
