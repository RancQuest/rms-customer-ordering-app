import { publicApi } from './client';
import type { CreateOrderRequest, CreateOrderResponse, OrderReceipt, OrderTax } from '@/types/order';

export async function createOrder(request: CreateOrderRequest): Promise<CreateOrderResponse> {
  const { data } = await publicApi.post<CreateOrderResponse>('/api/orders', request);
  return data;
}

export interface OrderQuoteLineRequest {
  menuItemId: string;
  quantity: number;
  variantIds: string[];
  modifierIds: string[];
}

export interface OrderQuoteOption {
  id: string;
  name: string;
  priceDelta: number;
}

export interface OrderQuoteLine {
  index: number;
  menuItemId: string;
  available: boolean;
  name?: string | null;
  basePrice: number;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  variants: OrderQuoteOption[];
  modifiers: OrderQuoteOption[];
  problem?: string | null;
}

export interface OrderQuote {
  restaurantId: string;
  tenantId?: string | null;
  canOrder: boolean;
  problem?: string | null;
  lines: OrderQuoteLine[];
  subtotal: number;
  taxes: OrderTax[];
  taxTotal: number;
  total: number;
}

/** Prices the lines against the restaurant's live menu and says what can't be ordered (the server uses the same check). */
export async function quoteOrder(restaurantId: string, lines: OrderQuoteLineRequest[]): Promise<OrderQuote> {
  const { data } = await publicApi.post<OrderQuote>(`/api/menu/restaurants/${restaurantId}/order-quote`, { lines });
  return data;
}

/** The customer's confirmation page: status, items and totals of a placed order. */
export async function getOrderReceipt(orderId: string): Promise<OrderReceipt> {
  const { data } = await publicApi.get<OrderReceipt>(`/api/orders/${orderId}/receipt`);
  return data;
}
