import { BrowserRouter, Routes, Route, Navigate, Link, useParams, useSearchParams } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider, createTheme, CssBaseline } from '@mui/material';
import RestaurantMenuIcon from '@mui/icons-material/RestaurantMenu';
import { RestaurantLayout } from '@/pages/RestaurantLayout';
import { MenuPage } from '@/pages/MenuPage';
import { CartPage } from '@/pages/CartPage';
import { CheckoutPage } from '@/pages/CheckoutPage';
import { OrderStatusPage } from '@/pages/OrderStatusPage';

function HomePage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#faf8f5] p-8 text-center">
      <RestaurantMenuIcon sx={{ fontSize: 56, color: '#ea580c' }} />
      <h1 className="m-0 text-2xl font-bold text-gray-900">Orderdelite</h1>
      <p className="m-0 max-w-sm text-gray-600">
        Open your restaurant's link to see its menu and order — for example{' '}
        <Link to="/indian-affair-langley" className="font-medium text-orange-700">
          /indian-affair-langley
        </Link>
        .
      </p>
    </div>
  );
}

/** Old links (/:slug/menu/:menuId[/category/:categoryId], /:slug/item/:itemId) open the same place on the menu page. */
function LegacyRedirect() {
  const { restaurantSlug, menuId, categoryId, itemId } = useParams();
  const [params] = useSearchParams();
  const next = new URLSearchParams(params);
  if (menuId) next.set('menu', menuId);
  if (categoryId) next.set('category', categoryId);
  if (itemId) next.set('item', itemId);
  return <Navigate to={`/${restaurantSlug}?${next}`} replace />;
}

const theme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: '#ea580c' },
    secondary: { main: '#16a34a' },
  },
  shape: { borderRadius: 12 },
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 60 * 1000, retry: 1 },
  },
});

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/:restaurantSlug" element={<RestaurantLayout />}>
              <Route index element={<MenuPage />} />
              <Route path="cart" element={<CartPage />} />
              <Route path="checkout" element={<CheckoutPage />} />
              <Route path="order/:orderId" element={<OrderStatusPage />} />
            </Route>
            <Route path="/:restaurantSlug/menu/:menuId" element={<LegacyRedirect />} />
            <Route path="/:restaurantSlug/menu/:menuId/category/:categoryId" element={<LegacyRedirect />} />
            <Route path="/:restaurantSlug/item/:itemId" element={<LegacyRedirect />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
