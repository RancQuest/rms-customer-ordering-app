import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import Skeleton from '@mui/material/Skeleton';
import Snackbar from '@mui/material/Snackbar';
import TextField from '@mui/material/TextField';
import AddIcon from '@mui/icons-material/Add';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import RestaurantMenuIcon from '@mui/icons-material/RestaurantMenu';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import { useRestaurant } from '@/context/RestaurantContext';
import { getMenuCategories, getMenuItems, getMenus, getModifierGroups, getVariantGroups } from '@/api/menu';
import { DietaryBadges } from '@/components/DietaryBadges';
import { ItemDetailModal, type AddToCartPayload } from '@/components/ItemDetailModal';
import { useCartStore, useRestaurantCart } from '@/store/cartStore';
import { MENU_TYPE_LABELS, optionGroupsFor, priceRange, type OptionGroup } from '@/lib/menu';
import { openState, summarizeHours, type OpenState } from '@/lib/hours';
import type { MenuItem } from '@/types/api';

interface Section {
  id: string;
  name: string;
  items: MenuItem[];
}

const byOrderThenName = (a: { displayOrder: number; name: string }, b: { displayOrder: number; name: string }) =>
  a.displayOrder - b.displayOrder || a.name.localeCompare(b.name);

/** The restaurant's published menus: one tab per menu, its categories as sections in menu order, and the item dialog. */
export function MenuPage() {
  const { slug, restaurant, restaurantId, api, money } = useRestaurant();
  const timeZone = restaurant?.timeZone;
  const utcOffsetMinutes = restaurant?.utcOffsetMinutes;
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const addItem = useCartStore((s) => s.addItem);
  const { count, total } = useRestaurantCart(restaurantId);

  const enabled = !!restaurantId;
  const rid = restaurantId ?? '';
  const menusQ = useQuery({ queryKey: ['menus', rid], queryFn: () => getMenus(api, rid).then((r) => r.data.items), enabled });
  const categoriesQ = useQuery({ queryKey: ['categories', rid], queryFn: () => getMenuCategories(api, rid).then((r) => r.data), enabled });
  const itemsQ = useQuery({ queryKey: ['items', rid], queryFn: () => getMenuItems(api, rid).then((r) => r.data), enabled });
  const variantGroupsQ = useQuery({ queryKey: ['variantGroups', rid], queryFn: () => getVariantGroups(api, rid).then((r) => r.data), enabled });
  const modifierGroupsQ = useQuery({ queryKey: ['modifierGroups', rid], queryFn: () => getModifierGroups(api, rid).then((r) => r.data), enabled });

  const queries = [menusQ, categoriesQ, itemsQ, variantGroupsQ, modifierGroupsQ];
  const loading = queries.some((q) => q.isLoading);
  const failed = queries.find((q) => q.isError);

  const menus = useMemo(
    () => [...(menusQ.data ?? [])].sort((a, b) => a.menuType - b.menuType || a.name.localeCompare(b.name)),
    [menusQ.data]
  );
  const states = useMemo(
    () => new Map<string, OpenState>(menus.map((m) => [m.id, openState(m.availabilityWindows, { timeZone, utcOffsetMinutes }, now)])),
    [menus, timeZone, utcOffsetMinutes, now]
  );
  // Without ?menu=, open on the first menu being served right now.
  const menu =
    menus.find((m) => m.id === params.get('menu')) ?? menus.find((m) => states.get(m.id)?.open) ?? menus[0];
  const menuState = menu ? states.get(menu.id) : undefined;

  // Items can be ordered while some menu being served shows their category (a category can be on several menus).
  const orderableCategories = useMemo(() => {
    const set = new Set<string>();
    for (const m of menus)
      if (states.get(m.id)?.open)
        for (const l of m.categoryLinks ?? []) if (l.isEnabled) set.add(l.menuCategoryId);
    return set;
  }, [menus, states]);
  const notServedReason = (item: MenuItem) =>
    orderableCategories.has(item.menuCategoryId) ? undefined : `Not served right now${menuState && !menuState.open ? ` · ${menuState.label}` : ''}`;

  const groupsByItem = useMemo(() => {
    const map = new Map<string, OptionGroup[]>();
    for (const item of itemsQ.data ?? []) map.set(item.id, optionGroupsFor(item, variantGroupsQ.data, modifierGroupsQ.data));
    return map;
  }, [itemsQ.data, variantGroupsQ.data, modifierGroupsQ.data]);

  const sections = useMemo<Section[]>(() => {
    if (!menu) return [];
    const names = new Map((categoriesQ.data ?? []).map((c) => [c.id, c.name]));
    const items = (itemsQ.data ?? []).filter((i) => i.isActive);
    return [...(menu.categoryLinks ?? [])]
      .filter((l) => l.isEnabled)
      .sort((a, b) => a.displayOrder - b.displayOrder)
      .map((l) => ({
        id: l.menuCategoryId,
        name: names.get(l.menuCategoryId) ?? l.categoryName ?? 'Other',
        items: items.filter((i) => i.menuCategoryId === l.menuCategoryId).sort(byOrderThenName),
      }))
      .filter((s) => s.items.length > 0);
  }, [menu, categoriesQ.data, itemsQ.data]);

  const term = search.trim().toLowerCase();
  const shown = useMemo(
    () =>
      term
        ? sections
            .map((s) => ({
              ...s,
              items: s.items.filter((i) =>
                [i.name, i.description, i.dietaryInfo].some((t) => t?.toLowerCase().includes(term))
              ),
            }))
            .filter((s) => s.items.length > 0)
        : sections,
    [sections, term]
  );

  const openItemId = params.get('item');
  const openItem = openItemId ? itemsQ.data?.find((i) => i.id === openItemId && i.isActive) : undefined;

  const setParam = (key: string, value: string | null) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: key !== 'item' }
    );

  const add = (payload: AddToCartPayload) => {
    if (!restaurantId) return;
    const replaced = addItem(restaurantId, payload);
    setToast(
      replaced
        ? `Started a new order with ${payload.menuItem.name} (your order from another restaurant was cleared)`
        : `${payload.quantity > 1 ? `${payload.quantity} × ` : ''}${payload.menuItem.name} added`
    );
  };

  const quickAdd = (item: MenuItem) => {
    if (notServedReason(item)) {
      setParam('item', item.id);
      return;
    }
    if ((groupsByItem.get(item.id) ?? []).length > 0) setParam('item', item.id);
    else add({ menuItem: item, quantity: 1, selectedVariants: [], selectedModifiers: [] });
  };

  const closeItem = () => {
    if (window.history.state?.idx > 0 && params.get('item')) window.history.back();
    else setParam('item', null);
  };

  // Old links: /:slug/menu/:menuId/category/:categoryId arrive here as ?category=… — scroll to that section once.
  const scrolledTo = useRef<string | null>(null);
  useEffect(() => {
    const category = params.get('category');
    if (!category || loading || scrolledTo.current === category) return;
    scrolledTo.current = category;
    document.getElementById(`cat-${category}`)?.scrollIntoView({ behavior: 'smooth' });
  }, [params, loading]);

  const orderPlaced = params.get('orderPlaced');

  return (
    <div className="pt-4">
      {orderPlaced && (
        <Alert severity="success" onClose={() => setParam('orderPlaced', null)} sx={{ mb: 2, borderRadius: 3 }}>
          Thanks! Your order has been placed.
        </Alert>
      )}

      {loading ? (
        <MenuSkeleton />
      ) : failed ? (
        <Alert
          severity="error"
          sx={{ borderRadius: 3 }}
          action={
            <Button color="inherit" size="small" onClick={() => queries.forEach((q) => q.refetch())}>
              Retry
            </Button>
          }
        >
          We couldn't load the menu. Please try again.
        </Alert>
      ) : !menu ? (
        <Empty title="The menu is coming soon" text="This restaurant hasn't published its menu yet. Please check back later." />
      ) : (
        <>
          <div className="mb-3">
            {menus.length > 1 ? (
              <div role="tablist" aria-label="Menus" className="flex gap-2 overflow-x-auto pb-1">
                {menus.map((m) => {
                  const active = m.id === menu.id;
                  return (
                    <button
                      key={m.id}
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setParam('menu', m.id);
                        window.scrollTo({ top: 0 });
                      }}
                      className={`shrink-0 cursor-pointer rounded-full border px-4 py-2 text-sm font-semibold transition-colors ${
                        active
                          ? 'border-orange-600 bg-orange-600 text-white'
                          : 'border-gray-200 bg-white text-gray-700 hover:border-orange-300'
                      }`}
                    >
                      <span
                        aria-hidden
                        className={`mr-1.5 inline-block h-2 w-2 rounded-full align-middle ${states.get(m.id)?.open ? 'bg-green-500' : active ? 'bg-orange-200' : 'bg-gray-300'}`}
                      />
                      {m.name}
                      <span className={`ml-1.5 text-xs font-normal ${active ? 'text-orange-100' : 'text-gray-400'}`}>
                        {MENU_TYPE_LABELS[m.menuType] ?? ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <h2 className="m-0 text-2xl font-bold text-gray-900">{menu.name}</h2>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
              <span className={`font-semibold ${menuState?.open ? 'text-green-700' : 'text-gray-700'}`}>{menuState?.label}</span>
              {summarizeHours(menu.availabilityWindows) && (
                <span className="text-gray-500">Served {summarizeHours(menu.availabilityWindows)}</span>
              )}
            </div>
            {menu.description && <p className="mb-0 mt-1 text-sm text-gray-600">{menu.description}</p>}
            {menuState && !menuState.open && (
              <Alert severity="info" sx={{ mt: 2, borderRadius: 3 }}>
                {menu.name} isn’t being served right now. You can look through it; ordering opens when it does ({menuState.label.replace(/^Opens /, '')}).
              </Alert>
            )}
          </div>

          <CategoryBar sections={shown} search={search} onSearch={setSearch} />

          {shown.length === 0 ? (
            term ? (
              <Empty title={`No dishes match “${search.trim()}”`} text="Try another word, or clear the search.">
                <Button onClick={() => setSearch('')} sx={{ textTransform: 'none' }}>
                  Clear search
                </Button>
              </Empty>
            ) : (
              <Empty title="Nothing on this menu right now" text="Please check another menu or come back later." />
            )
          ) : (
            shown.map((section) => (
              <section
                key={section.id}
                id={`cat-${section.id}`}
                data-section={section.id}
                className="pt-6"
                style={{ scrollMarginTop: 'calc(var(--header-h, 64px) + 64px)' }}
              >
                <h3 className="m-0 mb-3 text-lg font-bold text-gray-900">
                  {section.name}
                  <span className="ml-2 text-sm font-normal text-gray-400">{section.items.length}</span>
                </h3>
                <div className="grid gap-3 md:grid-cols-2">
                  {section.items.map((item) => (
                    <ItemCard
                      key={item.id}
                      item={item}
                      groups={groupsByItem.get(item.id) ?? []}
                      money={money}
                      onOpen={() => setParam('item', item.id)}
                      onQuickAdd={() => quickAdd(item)}
                      notServed={notServedReason(item)}
                    />
                  ))}
                </div>
              </section>
            ))
          )}
        </>
      )}

      {openItem && (
        <ItemDetailModal
          key={openItem.id}
          item={openItem}
          groups={groupsByItem.get(openItem.id) ?? []}
          unavailableReason={notServedReason(openItem)}
          money={money}
          onClose={closeItem}
          onAdd={(payload) => {
            add(payload);
            closeItem();
          }}
        />
      )}

      {count > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-orange-100 bg-white/95 p-3 backdrop-blur sm:hidden">
          <Button
            component={Link}
            to={`/${slug}/cart`}
            variant="contained"
            fullWidth
            size="large"
            disableElevation
            sx={{ borderRadius: 999, textTransform: 'none', fontWeight: 700, justifyContent: 'space-between', px: 3 }}
          >
            <span>
              View order · {count} item{count === 1 ? '' : 's'}
            </span>
            <span>{money(total)}</span>
          </Button>
        </div>
      )}

      <Snackbar
        open={!!toast}
        autoHideDuration={3000}
        onClose={() => setToast(null)}
        message={toast}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
        sx={{ bottom: { xs: 88, sm: 24 } }}
        action={
          <Button component={Link} to={`/${slug}/cart`} color="primary" size="small" sx={{ fontWeight: 700 }}>
            View order
          </Button>
        }
      />
    </div>
  );
}

/** Sticky row under the header: search, then one chip per category that scrolls to it; the chip in view is highlighted. */
function CategoryBar({ sections, search, onSearch }: { sections: Section[]; search: string; onSearch: (v: string) => void }) {
  const [active, setActive] = useState<string | null>(null);
  const chipRow = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const els = sections.map((s) => document.getElementById(`cat-${s.id}`)).filter((e): e is HTMLElement => !!e);
    if (!els.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive((visible[0].target as HTMLElement).dataset.section ?? null);
      },
      { rootMargin: '-140px 0px -55% 0px' }
    );
    els.forEach((e) => observer.observe(e));
    return () => observer.disconnect();
  }, [sections]);

  // Keep the highlighted chip in view in the scrolling chip row.
  useEffect(() => {
    if (!active) return;
    const chip = chipRow.current?.querySelector<HTMLElement>(`[data-chip="${active}"]`);
    chip?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [active]);

  return (
    <div
      className="sticky z-10 -mx-4 border-b border-orange-100 bg-[#faf8f5]/95 px-4 py-2 backdrop-blur"
      style={{ top: 'var(--header-h, 64px)' }}
    >
      <div className="flex items-center gap-3">
        <TextField
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          placeholder="Search dishes"
          size="small"
          inputProps={{ 'aria-label': 'Search dishes' }}
          sx={{ width: { xs: search ? '100%' : 150, sm: 220 }, flexShrink: 0, '& .MuiOutlinedInput-root': { borderRadius: 999, bgcolor: '#fff' } }}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchRoundedIcon fontSize="small" />
              </InputAdornment>
            ),
            endAdornment: search ? (
              <InputAdornment position="end">
                <IconButton size="small" aria-label="Clear search" onClick={() => onSearch('')}>
                  <CloseRoundedIcon fontSize="small" />
                </IconButton>
              </InputAdornment>
            ) : undefined,
          }}
        />
        <div ref={chipRow} className={`flex min-w-0 gap-1.5 overflow-x-auto py-1 ${search ? 'hidden sm:flex' : ''}`}>
          {sections.map((s) => (
            <button
              key={s.id}
              data-chip={s.id}
              onClick={() => document.getElementById(`cat-${s.id}`)?.scrollIntoView({ behavior: 'smooth' })}
              className={`shrink-0 cursor-pointer whitespace-nowrap rounded-full border px-3 py-1 text-sm transition-colors ${
                active === s.id
                  ? 'border-gray-900 bg-gray-900 font-semibold text-white'
                  : 'border-transparent bg-transparent text-gray-700 hover:bg-orange-100'
              }`}
            >
              {s.name}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function ItemCard({
  item,
  groups,
  money,
  onOpen,
  onQuickAdd,
  notServed,
}: {
  item: MenuItem;
  groups: OptionGroup[];
  money: (n: number) => string;
  onOpen: () => void;
  onQuickAdd: () => void;
  /** Why it can't be ordered right now (its menu isn't being served). */
  notServed?: string;
}) {
  const { from, varies } = priceRange(item, groups);
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen();
        }
      }}
      className="group flex cursor-pointer gap-3 rounded-2xl border border-gray-200 bg-white p-4 text-left shadow-sm transition hover:border-orange-300 hover:shadow focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
    >
      <div className="min-w-0 flex-1">
        <div className="font-semibold text-gray-900">{item.name}</div>
        {item.description && <p className="line-clamp-2 m-0 mt-1 text-sm text-gray-600">{item.description}</p>}
        <div className="mt-2">
          <DietaryBadges info={item.dietaryInfo} />
        </div>
        <div className="mt-2 text-sm font-semibold text-gray-900">
          {varies && <span className="mr-1 font-normal text-gray-500">From</span>}
          {money(from)}
          {notServed ? (
            <span className="ml-2 text-xs font-normal text-gray-500">Not served right now</span>
          ) : (
            groups.length > 0 && <span className="ml-2 text-xs font-normal text-gray-400">Options available</span>
          )}
        </div>
      </div>
      <IconButton
        disabled={!!notServed}
        aria-label={notServed ? `${item.name}: not served right now` : groups.length ? `Choose options for ${item.name}` : `Add ${item.name} to order`}
        onClick={(e) => {
          e.stopPropagation();
          onQuickAdd();
        }}
        sx={{
          alignSelf: 'flex-end',
          bgcolor: '#fff7ed',
          color: 'primary.main',
          border: '1px solid #fed7aa',
          '&:hover': { bgcolor: 'primary.main', color: '#fff' },
        }}
      >
        <AddIcon />
      </IconButton>
    </div>
  );
}

function Empty({ title, text, children }: { title: string; text: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 py-16 text-center">
      <RestaurantMenuIcon sx={{ fontSize: 48, color: '#fdba74' }} />
      <h2 className="m-0 text-lg font-bold text-gray-800">{title}</h2>
      <p className="m-0 max-w-sm text-gray-600">{text}</p>
      {children}
    </div>
  );
}

function MenuSkeleton() {
  return (
    <div>
      <div className="mb-4 flex gap-2">
        <Skeleton variant="rounded" width={140} height={38} sx={{ borderRadius: 999 }} />
        <Skeleton variant="rounded" width={140} height={38} sx={{ borderRadius: 999 }} />
      </div>
      <Skeleton width={160} height={32} />
      <div className="mt-2 grid gap-3 md:grid-cols-2">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} variant="rounded" height={118} sx={{ borderRadius: 4 }} />
        ))}
      </div>
    </div>
  );
}
