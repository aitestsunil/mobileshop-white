import { Navigate, Route, Routes } from "react-router-dom";
import { SiteConfigProvider } from "@client/context/SiteConfigContext";
import { ToastProvider } from "@client/components/ui";
import { AdminAuthGuard } from "@client/components/AdminAuthGuard";
import { AdminLayout } from "@client/components/AdminLayout";
import { HomePage } from "@client/pages/HomePage";
import { AdminSetupPage } from "@client/pages/AdminSetupPage";
import { AdminLoginPage } from "@client/pages/AdminLoginPage";
import { AdminSectionPage } from "@client/pages/admin/AdminSectionPage";
import { ProductsListPage } from "@client/pages/admin/ProductsListPage";
import { ProductFormPage } from "@client/pages/admin/ProductFormPage";
import { CategoriesPage } from "@client/pages/admin/CategoriesPage";

export function App() {
  return (
    <SiteConfigProvider>
      <ToastProvider>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/admin/setup" element={<AdminSetupPage />} />
          <Route path="/admin/login" element={<AdminLoginPage />} />

          <Route
            path="/admin"
            element={
              <AdminAuthGuard>
                <AdminLayout />
              </AdminAuthGuard>
            }
          >
            <Route
              index
              element={
                <AdminSectionPage
                  title="Dashboard"
                  description="Overview of orders, repairs, and store activity."
                />
              }
            />
            <Route
              path="orders"
              element={
                <AdminSectionPage
                  title="Orders"
                  description="View and fulfill customer orders."
                />
              }
            />
            <Route path="products" element={<ProductsListPage />} />
            <Route path="products/new" element={<ProductFormPage />} />
            <Route path="products/categories" element={<CategoriesPage />} />
            <Route path="products/:id" element={<ProductFormPage />} />
            <Route
              path="repairs"
              element={
                <AdminSectionPage
                  title="Repairs"
                  description="Track repair bookings, quotes, and service statuses."
                />
              }
            />
            <Route
              path="customers"
              element={
                <AdminSectionPage
                  title="Customers"
                  description="Browse customer profiles and contact details."
                />
              }
            />
            <Route
              path="online-store"
              element={
                <AdminSectionPage
                  title="Online Store"
                  description="Manage pages, menus, banners, and SEO."
                />
              }
            />
            <Route
              path="settings"
              element={
                <AdminSectionPage
                  title="Settings"
                  description="Configure branding, theme colors, contact info, and business rules."
                />
              }
            />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ToastProvider>
    </SiteConfigProvider>
  );
}
