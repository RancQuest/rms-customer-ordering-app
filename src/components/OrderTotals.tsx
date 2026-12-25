import type { OrderTax } from '@/types/order';

/** Subtotal, each tax, and total. Without taxes from the server yet, shows the subtotal only. */
export function OrderTotals({
  subtotal,
  taxes,
  money,
  total,
}: {
  subtotal: number;
  taxes?: OrderTax[];
  money: (n: number) => string;
  /** Defaults to subtotal + taxes. */
  total?: number;
}) {
  const taxTotal = (taxes ?? []).reduce((s, t) => s + t.amount, 0);
  const grand = total ?? subtotal + taxTotal;
  return (
    <div className="space-y-1 text-sm">
      <Row label="Subtotal" value={money(subtotal)} />
      {(taxes ?? []).map((t) => (
        <Row key={t.name} label={`${t.name} (${t.ratePercent}%)`} value={money(t.amount)} muted />
      ))}
      <div className="flex items-baseline justify-between border-t border-gray-100 pt-2 text-base">
        <span className="font-bold text-gray-900">Total</span>
        <span className="text-lg font-bold text-gray-900">{money(grand)}</span>
      </div>
    </div>
  );
}

function Row({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between ${muted ? 'text-gray-500' : 'text-gray-700'}`}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}
