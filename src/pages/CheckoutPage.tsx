import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import StorefrontOutlinedIcon from '@mui/icons-material/StorefrontOutlined';
import TableRestaurantOutlinedIcon from '@mui/icons-material/TableRestaurantOutlined';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { useRestaurant } from '@/context/RestaurantContext';
import { lineTotal, useCartStore, useRestaurantCart } from '@/store/cartStore';
import { useCartCheck } from '@/lib/cartCheck';
import { errorMessage } from '@/lib/errors';
import { createOrder } from '@/api/orders';
import { OrderTotals } from '@/components/OrderTotals';
import { CartNotices } from './CartPage';
import type { CreateOrderDto, OrderType } from '@/types/order';

const SAVED = 'orderdelite.customer';

interface Details {
  orderType: OrderType;
  name: string;
  phone: string;
  table: string;
  notes: string;
}

/** Name and phone are remembered on this device for next time; the table and notes are not. */
function loadSaved(): Details {
  try {
    const s = JSON.parse(localStorage.getItem(SAVED) ?? '{}') as Partial<Details>;
    return { orderType: s.orderType === 1 ? 1 : 0, name: s.name ?? '', phone: s.phone ?? '', table: '', notes: '' };
  } catch {
    return { orderType: 0, name: '', phone: '', table: '', notes: '' };
  }
}

const digits = (s: string) => s.replace(/\D/g, '').length;

/** What's missing before the order can be placed, per field. */
function fieldProblems(d: Details): Partial<Record<'name' | 'phone' | 'table', string>> {
  const p: Partial<Record<'name' | 'phone' | 'table', string>> = {};
  if (d.orderType === 0) {
    if (!d.name.trim()) p.name = 'Please enter your name';
    if (!d.phone.trim()) p.phone = 'Please enter your phone number';
    else if (digits(d.phone) < 7 || digits(d.phone) > 15) p.phone = 'Please enter a valid phone number';
  } else if (!d.table.trim()) {
    p.table = 'Please enter your table number';
  }
  return p;
}

export function CheckoutPage() {
  const navigate = useNavigate();
  const { slug, restaurant, restaurantId, money } = useRestaurant();
  const base = `/${slug}`;
  const { lines, count } = useRestaurantCart(restaurantId);
  const clearCart = useCartStore((s) => s.clearCart);
  const check = useCartCheck(restaurantId, lines);
  const [details, setDetails] = useState<Details>(loadSaved);
  const [tried, setTried] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (count === 0 && !placing) return <Navigate to={`${base}/cart`} replace />;

  const problems = fieldProblems(details);
  const set = (patch: Partial<Details>) => setDetails((d) => ({ ...d, ...patch }));
  const blocked = lines.filter((l) => check.checks[l.id]?.problem).length;
  const priceChanges = lines.filter((l) => check.checks[l.id]?.oldUnitPrice !== undefined).length;

  const place = async () => {
    setTried(true);
    if (!restaurant || Object.keys(problems).length > 0 || !check.canOrder) return;
    setPlacing(true);
    setError(null);
    try {
      const pickup = details.orderType === 0;
      const order: CreateOrderDto = {
        tenantId: restaurant.tenantId,
        restaurantId: restaurant.id,
        orderType: details.orderType,
        customerName: details.name.trim() || undefined,
        customerPhone: pickup ? details.phone.trim() : undefined,
        tableNumber: pickup ? undefined : details.table.trim(),
        customerNotes: details.notes.trim() || undefined,
        // Only the choices matter: the server prices every line from the live menu.
        items: lines.map((line) => ({
          menuItemId: line.menuItem.id,
          menuItemName: line.menuItem.name,
          basePrice: line.menuItem.basePrice,
          quantity: line.quantity,
          selectedVariants: line.selectedVariants.map((v) => ({ variantId: v.id, variantName: v.name, priceDelta: v.priceDelta })),
          selectedModifiers: line.selectedModifiers.map((m) => ({ modifierId: m.id, modifierName: m.name, priceDelta: m.priceDelta })),
          specialInstructions: line.specialInstructions,
        })),
      };
      const response = await createOrder({ order });
      localStorage.setItem(SAVED, JSON.stringify({ orderType: details.orderType, name: details.name.trim(), phone: details.phone.trim() }));
      navigate(`${base}/order/${response.id}`, { replace: true });
      clearCart();
    } catch (err) {
      setError(errorMessage(err));
      check.recheck();
      setPlacing(false);
    }
  };

  const show = (field: 'name' | 'phone' | 'table') => (tried ? problems[field] : undefined);
  const quote = check.quote;
  const subtotal = quote?.subtotal ?? lines.reduce((s, l) => s + lineTotal(l), 0);

  return (
    <div className="mx-auto max-w-2xl py-6">
      <Button component={Link} to={`${base}/cart`} startIcon={<ArrowBackIcon />} sx={{ textTransform: 'none', mb: 1, ml: -1 }}>
        Back to your order
      </Button>
      <h1 className="m-0 mb-4 text-2xl font-bold text-gray-900">Checkout</h1>

      <CartNotices check={check} blocked={blocked} priceChanges={priceChanges} />
      {error && (
        <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2, borderRadius: 3 }} role="alert">
          {error}
        </Alert>
      )}

      <section className="rounded-2xl border border-gray-200 bg-white p-4">
        <h2 className="m-0 mb-3 text-base font-bold text-gray-900">How would you like your order?</h2>
        <ToggleButtonGroup
          exclusive
          fullWidth
          value={details.orderType}
          onChange={(_, v: OrderType | null) => v !== null && set({ orderType: v })}
          aria-label="Order type"
          sx={{ '& .MuiToggleButton-root': { textTransform: 'none', fontWeight: 600, py: 1.25, gap: 1 } }}
        >
          <ToggleButton value={0}>
            <StorefrontOutlinedIcon fontSize="small" /> Pickup
          </ToggleButton>
          <ToggleButton value={1}>
            <TableRestaurantOutlinedIcon fontSize="small" /> Dine-in
          </ToggleButton>
        </ToggleButtonGroup>
        <p className="m-0 mt-2 text-sm text-gray-600">
          {details.orderType === 0
            ? `We\u2019ll have it ready at ${restaurant?.name ?? 'the restaurant'}. The restaurant may call you about your order.`
            : 'We\u2019ll bring it to your table.'}
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {details.orderType === 1 && (
            <TextField
              label="Table number"
              value={details.table}
              onChange={(e) => set({ table: e.target.value.slice(0, 20) })}
              error={!!show('table')}
              helperText={show('table') ?? ' '}
              required
              autoFocus
              inputProps={{ inputMode: 'numeric' }}
            />
          )}
          <TextField
            label={details.orderType === 0 ? 'Your name' : 'Your name (optional)'}
            value={details.name}
            onChange={(e) => set({ name: e.target.value.slice(0, 80) })}
            error={!!show('name')}
            helperText={show('name') ?? ' '}
            required={details.orderType === 0}
            autoComplete="name"
          />
          {details.orderType === 0 && (
            <TextField
              label="Phone"
              type="tel"
              value={details.phone}
              onChange={(e) => set({ phone: e.target.value.slice(0, 30) })}
              error={!!show('phone')}
              helperText={show('phone') ?? ' '}
              required
              autoComplete="tel"
            />
          )}
        </div>
        <TextField
          label="Notes for the restaurant (optional)"
          placeholder="Allergies, pickup time, anything else"
          value={details.notes}
          onChange={(e) => set({ notes: e.target.value.slice(0, 500) })}
          fullWidth
          multiline
          minRows={2}
          sx={{ mt: 1 }}
        />
      </section>

      <section className="mt-4 rounded-2xl border border-gray-200 bg-white p-4">
        <h2 className="m-0 mb-3 text-base font-bold text-gray-900">Summary</h2>
        <ul className="m-0 mb-3 list-none space-y-2 p-0 text-sm">
          {lines.map((l) => {
            const options = [...l.selectedVariants.map((v) => v.name), ...l.selectedModifiers.map((m) => m.name)];
            const problem = check.checks[l.id]?.problem;
            return (
              <li key={l.id} className="flex justify-between gap-3">
                <span className={problem ? 'text-gray-400 line-through' : 'text-gray-800'}>
                  {l.quantity} × {l.menuItem.name}
                  {options.length > 0 && <span className="block text-xs text-gray-500">{options.join(' · ')}</span>}
                </span>
                <span className="shrink-0 text-gray-800">{money(lineTotal(l))}</span>
              </li>
            );
          })}
        </ul>
        <OrderTotals subtotal={subtotal} taxes={quote?.taxes} total={quote?.total} money={money} />
        <p className="m-0 mt-2 text-xs text-gray-500">You pay at the restaurant.</p>
        <Button
          variant="contained"
          size="large"
          disableElevation
          fullWidth
          onClick={place}
          disabled={placing || check.checking || !check.canOrder}
          startIcon={placing ? <CircularProgress size={18} color="inherit" /> : null}
          sx={{ mt: 2, borderRadius: 999, textTransform: 'none', fontWeight: 700 }}
        >
          {placing ? 'Placing your order…' : check.checking ? 'Checking your order…' : `Place order · ${money(quote?.total ?? subtotal)}`}
        </Button>
      </section>
    </div>
  );
}
