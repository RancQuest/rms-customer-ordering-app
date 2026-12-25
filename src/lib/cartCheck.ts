import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { quoteOrder, type OrderQuote, type OrderQuoteLine } from '@/api/orders';
import { lineUnitPrice, useCartStore, type CartLine } from '@/store/cartStore';

export interface LineCheck {
  /** Why this line can't be ordered as it is (item gone, option no longer offered, rule broken). */
  problem?: string;
  /** Unit price before the recheck, when the menu price has changed since it was added. */
  oldUnitPrice?: number;
}

/**
 * Rechecks the cart against the live menu whenever its contents change: updates names and prices that changed,
 * and reports lines that can't be ordered any more. The server runs the same check when the order is placed.
 */
export function useCartCheck(restaurantId: string | null, lines: CartLine[]) {
  const refreshLines = useCartStore((s) => s.refreshLines);
  const [changed, setChanged] = useState<Record<string, number>>({});

  // Only what the customer chose goes into the key, so price updates don't trigger another check.
  const request = useMemo(
    () =>
      lines.map((l) => ({
        menuItemId: l.menuItem.id,
        quantity: l.quantity,
        variantIds: l.selectedVariants.map((v) => v.id),
        modifierIds: l.selectedModifiers.map((m) => m.id),
      })),
    [lines]
  );
  const key = JSON.stringify(request);

  const query = useQuery({
    queryKey: ['orderQuote', restaurantId, key],
    queryFn: () => quoteOrder(restaurantId!, request),
    enabled: !!restaurantId && request.length > 0,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });
  const quote = query.data;

  // Apply new names and prices once per quote, remembering the old unit price to tell the customer.
  useEffect(() => {
    if (!quote || quote.lines.length !== lines.length) return;
    const updates: Parameters<typeof refreshLines>[0] = [];
    const notes: Record<string, number> = {};
    quote.lines.forEach((q: OrderQuoteLine) => {
      const line = lines[q.index];
      if (!line || !q.available || q.problem || line.menuItem.id !== q.menuItemId) return;
      const before = lineUnitPrice(line);
      const prices = Object.fromEntries([...q.variants, ...q.modifiers].map((o) => [o.id, { name: o.name, priceDelta: o.priceDelta }]));
      const sameNames =
        line.menuItem.name === q.name &&
        [...line.selectedVariants, ...line.selectedModifiers].every((o) => prices[o.id]?.name === o.name);
      if (Math.abs(before - q.unitPrice) < 0.005 && line.menuItem.basePrice === q.basePrice && sameNames) return;
      updates.push({ lineId: line.id, name: q.name ?? line.menuItem.name, basePrice: q.basePrice, prices });
      if (Math.abs(before - q.unitPrice) >= 0.005) notes[line.id] = before;
    });
    if (updates.length) {
      refreshLines(updates);
      setChanged((c) => ({ ...c, ...notes }));
    }
    // Runs once per quote, not on the price updates it causes.
  }, [quote]);

  const checks: Record<string, LineCheck> = {};
  if (quote && quote.lines.length === lines.length) {
    for (const q of quote.lines) {
      const line = lines[q.index];
      if (!line) continue;
      checks[line.id] = { problem: q.problem ?? undefined, oldUnitPrice: changed[line.id] };
    }
  }

  return {
    checking: query.isFetching,
    failed: query.isError,
    quote: quote as OrderQuote | undefined,
    checks,
    /** Restaurant-level reason no order can be placed. */
    problem: quote?.problem ?? undefined,
    canOrder: !!quote && quote.canOrder && quote.lines.length === lines.length,
    recheck: () => query.refetch(),
    dismissPriceNotes: () => setChanged({}),
  };
}
