import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import { SiteConfigProvider } from "@client/context/SiteConfigContext";
import { CartProvider } from "@client/context/CartContext";
import { ToastProvider } from "@client/components/ui";
import { StoreHomePage } from "@client/pages/store/StoreHomePage";
import { CatalogPage } from "@client/pages/store/CatalogPage";
import { ProductDetailPage } from "@client/pages/store/ProductDetailPage";
import { SearchPage } from "@client/pages/store/SearchPage";
import { CartPage } from "@client/pages/store/CartPage";
import { CheckoutPage } from "@client/pages/store/CheckoutPage";
import { OrderSuccessPage } from "@client/pages/store/OrderSuccessPage";
import { CustomPage } from "@client/pages/store/CustomPage";
import { NotFoundPage } from "@client/pages/store/NotFoundPage";
import { RepairWizardPage } from "@client/pages/store/RepairWizardPage";
import { TrackRepairPage } from "@client/pages/store/TrackRepairPage";

// Lazy-loaded admin bundle so storefront customers never download admin code
const AdminAuthGuard = lazy(() =>
  import("@client/components/AdminAuthGuard").then((m) => ({
    default: m.AdminAuthGuard,
  })),
);
const AdminLayout = lazy(() =>
  import("@client/components/AdminLayout").then((m) => ({
    default: m.AdminLayout,
  })),
);
const AdminSetupPage = lazy(() =>
  import("@client/pages/AdminSetupPage").then((m) => ({
    default: m.AdminSetupPage,
  })),
);
const AdminLoginPage = lazy(() =>
  import("@client/pages/AdminLoginPage").then((m) => ({
    default: m.AdminLoginPage,
  })),
);
const DashboardPage = lazy(() =>
  import("@client/pages/admin/DashboardPage").then((m) => ({
    default: m.DashboardPage,
  })),
);
const OrdersListPage = lazy(() =>
  import("@client/pages/admin/OrdersListPage").then((m) => ({
    default: m.OrdersListPage,
  })),
);
const OrderDetailPage = lazy(() =>
  import("@client/pages/admin/OrderDetailPage").then((m) => ({
    default: m.OrderDetailPage,
  })),
);
const NewOrderPage = lazy(() =>
  import("@client/pages/admin/NewOrderPage").then((m) => ({
    default: m.NewOrderPage,
  })),
);
const CustomersListPage = lazy(() =>
  import("@client/pages/admin/CustomersListPage").then((m) => ({
    default: m.CustomersListPage,
  })),
);
const CustomerDetailPage = lazy(() =>
  import("@client/pages/admin/CustomerDetailPage").then((m) => ({
    default: m.CustomerDetailPage,
  })),
);
const OnlineStorePage = lazy(() =>
  import("@client/pages/admin/OnlineStorePage").then((m) => ({
    default: m.OnlineStorePage,
  })),
);
const PageEditorPage = lazy(() =>
  import("@client/pages/admin/PageEditorPage").then((m) => ({
    default: m.PageEditorPage,
  })),
);
const SettingsPage = lazy(() =>
  import("@client/pages/admin/SettingsPage").then((m) => ({
    default: m.SettingsPage,
  })),
);
const ProductsListPage = lazy(() =>
  import("@client/pages/admin/ProductsListPage").then((m) => ({
    default: m.ProductsListPage,
  })),
);
const ProductFormPage = lazy(() =>
  import("@client/pages/admin/ProductFormPage").then((m) => ({
    default: m.ProductFormPage,
  })),
);
const CategoriesPage = lazy(() =>
  import("@client/pages/admin/CategoriesPage").then((m) => ({
    default: m.CategoriesPage,
  })),
);
const RepairsListPage = lazy(() =>
  import("@client/pages/admin/RepairsListPage").then((m) => ({
    default: m.RepairsListPage,
  })),
);
const RepairDetailPage = lazy(() =>
  import("@client/pages/admin/RepairDetailPage").then((m) => ({
    default: m.RepairDetailPage,
  })),
);
const RepairPricesPage = lazy(() =>
  import("@client/pages/admin/RepairPricesPage").then((m) => ({
    default: m.RepairPricesPage,
  })),
);
const RepairSlotsPage = lazy(() =>
  import("@client/pages/admin/RepairSlotsPage").then((m) => ({
    default: m.RepairSlotsPage,
  })),
);

function AdminFallback() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center p-6 text-sm text-ink-muted">
      Loading admin...
    </div>
  );
}

export function App() {
  return (
    <SiteConfigProvider>
      <CartProvider>
        <ToastProvider>
          <Suspense fallback={<AdminFallback />}>
            <Routes>
              {/* Public Storefront */}
              <Route path="/" element={<StoreHomePage />} />
              <Route
                path="/phones"
                element={
                  <CatalogPage
                    productType="preowned_phone"
                    title="Pre-Owned Phones"
                  />
                }
              />
              <Route
                path="/accessories"
                element={
                  <CatalogPage productType="accessory" title="Accessories" />
                }
              />
              <Route path="/product/:slug" element={<ProductDetailPage />} />
              <Route path="/search" element={<SearchPage />} />
              <Route path="/cart" element={<CartPage />} />
              <Route path="/checkout" element={<CheckoutPage />} />
              <Route
                path="/order/:orderNumber"
                element={<OrderSuccessPage />}
              />
              <Route path="/repair" element={<RepairWizardPage />} />
              <Route path="/track" element={<TrackRepairPage />} />
              <Route path="/p/:slug" element={<CustomPage />} />
              <Route path="/pages/:slug" element={<CustomPage />} />
              <Route
                path="/about"
                element={<CustomPage slugOverride="about" />}
              />
              <Route
                path="/contact"
                element={<CustomPage slugOverride="contact" />}
              />

              {/* Admin Auth */}
              <Route path="/admin/setup" element={<AdminSetupPage />} />
              <Route path="/admin/login" element={<AdminLoginPage />} />

              {/* Protected Admin */}
              <Route
                path="/admin"
                element={
                  <AdminAuthGuard>
                    <AdminLayout />
                  </AdminAuthGuard>
                }
              >
                <Route index element={<DashboardPage />} />
                <Route path="orders" element={<OrdersListPage />} />
                <Route path="orders/new" element={<NewOrderPage />} />
                <Route path="orders/:id" element={<OrderDetailPage />} />
                <Route path="products" element={<ProductsListPage />} />
                <Route path="products/new" element={<ProductFormPage />} />
                <Route
                  path="products/categories"
                  element={<CategoriesPage />}
                />
                <Route path="products/:id" element={<ProductFormPage />} />
                <Route path="repairs" element={<RepairsListPage />} />
                <Route path="repairs/prices" element={<RepairPricesPage />} />
                <Route path="repairs/slots" element={<RepairSlotsPage />} />
                <Route path="repairs/:id" element={<RepairDetailPage />} />
                <Route path="customers" element={<CustomersListPage />} />
                <Route
                  path="customers/:id"
                  element={<CustomerDetailPage />}
                />
                <Route path="online-store" element={<OnlineStorePage />} />
                <Route
                  path="online-store/pages/:id"
                  element={<PageEditorPage />}
                />
                <Route path="settings" element={<SettingsPage />} />
              </Route>

              {/* 404 */}
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </ToastProvider>
      </CartProvider>
    </SiteConfigProvider>
  );
}
