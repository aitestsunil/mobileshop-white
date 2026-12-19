import { Route, Routes } from "react-router-dom";
import { SiteConfigProvider } from "@client/context/SiteConfigContext";
import { CartProvider } from "@client/context/CartContext";
import { ToastProvider } from "@client/components/ui";
import { AdminAuthGuard } from "@client/components/AdminAuthGuard";
import { AdminLayout } from "@client/components/AdminLayout";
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
import { AdminSetupPage } from "@client/pages/AdminSetupPage";
import { AdminLoginPage } from "@client/pages/AdminLoginPage";
import { DashboardPage } from "@client/pages/admin/DashboardPage";
import { OrdersListPage } from "@client/pages/admin/OrdersListPage";
import { OrderDetailPage } from "@client/pages/admin/OrderDetailPage";
import { NewOrderPage } from "@client/pages/admin/NewOrderPage";
import { CustomersListPage } from "@client/pages/admin/CustomersListPage";
import { CustomerDetailPage } from "@client/pages/admin/CustomerDetailPage";
import { OnlineStorePage } from "@client/pages/admin/OnlineStorePage";
import { PageEditorPage } from "@client/pages/admin/PageEditorPage";
import { SettingsPage } from "@client/pages/admin/SettingsPage";
import { ProductsListPage } from "@client/pages/admin/ProductsListPage";
import { ProductFormPage } from "@client/pages/admin/ProductFormPage";
import { CategoriesPage } from "@client/pages/admin/CategoriesPage";
import { RepairsListPage } from "@client/pages/admin/RepairsListPage";
import { RepairDetailPage } from "@client/pages/admin/RepairDetailPage";
import { RepairPricesPage } from "@client/pages/admin/RepairPricesPage";
import { RepairSlotsPage } from "@client/pages/admin/RepairSlotsPage";

export function App() {
  return (
    <SiteConfigProvider>
      <CartProvider>
        <ToastProvider>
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
            <Route path="/order/:orderNumber" element={<OrderSuccessPage />} />
            <Route path="/repair" element={<RepairWizardPage />} />
            <Route path="/track" element={<TrackRepairPage />} />
            <Route path="/p/:slug" element={<CustomPage />} />
            <Route path="/pages/:slug" element={<CustomPage />} />
            <Route path="/about" element={<CustomPage slugOverride="about" />} />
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
              <Route path="products/categories" element={<CategoriesPage />} />
              <Route path="products/:id" element={<ProductFormPage />} />
              <Route path="repairs" element={<RepairsListPage />} />
              <Route path="repairs/prices" element={<RepairPricesPage />} />
              <Route path="repairs/slots" element={<RepairSlotsPage />} />
              <Route path="repairs/:id" element={<RepairDetailPage />} />
              <Route path="customers" element={<CustomersListPage />} />
              <Route path="customers/:id" element={<CustomerDetailPage />} />
              <Route path="online-store" element={<OnlineStorePage />} />
              <Route path="online-store/pages/:id" element={<PageEditorPage />} />
              <Route path="settings" element={<SettingsPage />} />
            </Route>

            {/* 404 */}
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </ToastProvider>
      </CartProvider>
    </SiteConfigProvider>
  );
}
