import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";
import { Layout } from "@/components/layout/Layout";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { AuthProvider } from "@/hooks/useAuth";
import { ThemeProvider, useTheme } from "@/hooks/useTheme";
import AdminPage from "@/pages/Admin";
import ClaimPage from "@/pages/Claim";
import DetailPage from "@/pages/Detail";
import HomePage from "@/pages/Home";
import LoginPage from "@/pages/Login";
import NotFoundPage from "@/pages/NotFound";
import NotificationsPage from "@/pages/Notifications";
import ProfilePage from "@/pages/Profile";
import PublishPage from "@/pages/Publish";
import SearchPage from "@/pages/Search";

function AppToaster() {
  const { resolved } = useTheme();
  return (
    <Toaster
      theme={resolved}
      position="top-center"
      richColors
      closeButton
      toastOptions={{
        className: "font-sans",
      }}
    />
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/search" element={<SearchPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/items/:id" element={<DetailPage />} />
              <Route element={<ProtectedRoute />}>
                <Route path="/publish" element={<PublishPage />} />
                <Route path="/publish/:id/edit" element={<PublishPage />} />
                <Route path="/claim/:id" element={<ClaimPage />} />
                <Route path="/profile" element={<ProfilePage />} />
                <Route path="/notifications" element={<NotificationsPage />} />
              </Route>
              <Route element={<ProtectedRoute adminOnly />}>
                <Route path="/admin" element={<AdminPage />} />
              </Route>
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
          <AppToaster />
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}
