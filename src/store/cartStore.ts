import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { MenuItem, Modifier, Variant } from '@/types/api';

export interface CartLine {
  id: string;
  menuItem: MenuItem;
  quantity: number;
  selectedModifiers: Modifier[];
  selectedVariants: Variant[];
  specialInstructions?: string;
}

export function lineUnitPrice(line: Pick<CartLine, 'menuItem' | 'selectedModifiers' | 'selectedVariants'>): number {
  return (
    line.menuItem.basePrice +
    line.selectedModifiers.reduce((s, m) => s + m.priceDelta, 0) +
    line.selectedVariants.reduce((s, v) => s + v.priceDelta, 0)
  );
}

export function lineTotal(line: CartLine): number {
  return lineUnitPrice(line) * line.quantity;
}

/** Same item with the same choices and note: adding it again just raises the quantity. */
function sameChoices(a: Omit<CartLine, 'id'>, b: Omit<CartLine, 'id'>): boolean {
  const ids = (list: { id: string }[]) => list.map((x) => x.id).sort().join(',');
  return (
    a.menuItem.id === b.menuItem.id &&
    ids(a.selectedVariants) === ids(b.selectedVariants) &&
    ids(a.selectedModifiers) === ids(b.selectedModifiers) &&
    (a.specialInstructions ?? '') === (b.specialInstructions ?? '')
  );
}

interface CartState {
  /** The restaurant this cart belongs to; a cart holds one restaurant's items only. */
  restaurantId: string | null;
  lines: CartLine[];
  /** Adds the line; returns true when it replaced another restaurant's cart. */
  addItem: (restaurantId: string, line: Omit<CartLine, 'id'>) => boolean;
  updateQuantity: (lineId: string, quantity: number) => void;
  removeLine: (lineId: string) => void;
  clearCart: () => void;
  /** Brings lines up to date with the live menu: current names and prices of the item and its chosen options. */
  refreshLines: (updates: { lineId: string; name: string; basePrice: number; prices: Record<string, { name: string; priceDelta: number }> }[]) => void;
}

function nextLineId() {
  return `line-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      restaurantId: null,
      lines: [],

      addItem: (restaurantId, line) => {
        const { restaurantId: currentId, lines } = get();
        const replaced = !!currentId && currentId !== restaurantId && lines.length > 0;
        const kept = currentId === restaurantId ? lines : [];
        const existing = kept.find((l) => sameChoices(l, line));
        set({
          restaurantId,
          lines: existing
            ? kept.map((l) => (l === existing ? { ...l, quantity: l.quantity + line.quantity } : l))
            : [...kept, { ...line, id: nextLineId() }],
        });
        return replaced;
      },

      updateQuantity: (lineId, quantity) => {
        if (quantity < 1) {
          get().removeLine(lineId);
          return;
        }
        set({ lines: get().lines.map((l) => (l.id === lineId ? { ...l, quantity } : l)) });
      },

      removeLine: (lineId) => set({ lines: get().lines.filter((l) => l.id !== lineId) }),

      clearCart: () => set({ restaurantId: null, lines: [] }),

      refreshLines: (updates) =>
        set({
          lines: get().lines.map((l) => {
            const u = updates.find((x) => x.lineId === l.id);
            if (!u) return l;
            const fresh = <T extends { id: string; name: string; priceDelta: number }>(o: T): T =>
              u.prices[o.id] ? { ...o, name: u.prices[o.id].name, priceDelta: u.prices[o.id].priceDelta } : o;
            return {
              ...l,
              menuItem: { ...l.menuItem, name: u.name, basePrice: u.basePrice },
              selectedVariants: l.selectedVariants.map(fresh),
              selectedModifiers: l.selectedModifiers.map(fresh),
            };
          }),
        }),
    }),
    { name: 'orderdelite.cart', version: 1 }
  )
);

/** The cart's lines for this restaurant (empty when the cart belongs to another one), with count and total. */
export function useRestaurantCart(restaurantId: string | null) {
  const cartRestaurant = useCartStore((s) => s.restaurantId);
  const allLines = useCartStore((s) => s.lines);
  const lines = restaurantId && cartRestaurant === restaurantId ? allLines : EMPTY;
  return {
    lines,
    count: lines.reduce((s, l) => s + l.quantity, 0),
    total: lines.reduce((s, l) => s + lineTotal(l), 0),
  };
}

const EMPTY: CartLine[] = [];
