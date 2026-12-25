// Request/response types for Ordering API

export interface VariantSnapshotDto {
  variantId: string;
  variantName: string;
  priceDelta: number;
}

export interface ModifierSnapshotDto {
  modifierId: string;
  modifierName: string;
  priceDelta: number;
}

export interface CreateOrderItemDto {
  menuItemId: string;
  menuItemName: string;
  basePrice: number;
  quantity: number;
  selectedVariants: VariantSnapshotDto[];
  selectedModifiers: ModifierSnapshotDto[];
  specialInstructions?: string;
  taxRate?: number;
}

/** 0 = pickup (name and phone), 1 = dine-in (table number). */
export type OrderType = 0 | 1;

export interface CreateOrderDto {
  tenantId: string;
  restaurantId: string;
  orderType: OrderType;
  customerName?: string;
  customerPhone?: string;
  customerNotes?: string;
  tableNumber?: string;
  items: CreateOrderItemDto[];
}

export interface CreateOrderRequest {
  order: CreateOrderDto;
}

export interface CreateOrderResponse {
  id: string;
  orderNumber: number;
}

/** 0 Pending, 1 Confirmed, 2 Preparing, 3 Ready, 4 Completed, 5 Cancelled. */
export type OrderStatus = 0 | 1 | 2 | 3 | 4 | 5;

export interface OrderTax {
  name: string;
  ratePercent: number;
  amount: number;
}

export interface OrderReceiptItem {
  id: string;
  menuItemName: string;
  quantity: number;
  unitPrice: number;
  lineSubtotal: number;
  specialInstructions?: string | null;
  variants: { variantName: string }[];
  modifiers: { modifierName: string }[];
}

/** The customer's view of a placed order. */
export interface OrderReceipt {
  id: string;
  restaurantId: string;
  orderNumber: number;
  status: OrderStatus;
  orderType: OrderType;
  customerName?: string | null;
  tableNumber?: string | null;
  customerNotes?: string | null;
  cancelReason?: string | null;
  items: OrderReceiptItem[];
  subTotal: number;
  taxes: OrderTax[];
  taxTotal: number;
  totalAmount: number;
  createdAt: string;
  updatedAt?: string | null;
}
