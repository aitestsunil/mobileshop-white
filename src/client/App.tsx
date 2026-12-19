import { Navigate, Route, Routes } from "react-router-dom";
import { SiteConfigProvider } from "@client/context/SiteConfigContext";
import { HomePage } from "@client/pages/HomePage";
import { AdminSetupPage } from "@client/pages/AdminSetupPage";
import { AdminHomePage } from "@client/pages/AdminHomePage";

export function App() {
  return (
    <SiteConfigProvider>
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/admin/setup" element={<AdminSetupPage />} />
        <Route path="/admin" element={<AdminHomePage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </SiteConfigProvider>
  );
}
