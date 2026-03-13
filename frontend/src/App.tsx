import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './contexts/AuthContext';
import { Navbar } from './components/common/Navbar';
import { ProtectedRoute } from './components/common/ProtectedRoute';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { RestaurantListPage } from './pages/RestaurantListPage';
import { RestaurantDetailPage } from './pages/RestaurantDetailPage';
import { MyOrdersPage } from './pages/MyOrdersPage';
import { MenuDashboardPage } from './pages/MenuDashboardPage';
import { RestaurantOrdersPage } from './pages/RestaurantOrdersPage';

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <div className="loading">Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === 'restaurant') return <Navigate to="/dashboard" replace />;
  return <RestaurantListPage />;
}

export default function App() {
  return (
    <>
      <Navbar />
      <main className="container">
        <Routes>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          {/* Customer routes */}
          <Route
            path="/restaurants/:id"
            element={
              <ProtectedRoute role="customer">
                <RestaurantDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/orders"
            element={
              <ProtectedRoute role="customer">
                <MyOrdersPage />
              </ProtectedRoute>
            }
          />

          {/* Restaurant owner routes */}
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute role="restaurant">
                <MenuDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/orders"
            element={
              <ProtectedRoute role="restaurant">
                <RestaurantOrdersPage />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<div className="empty-state">Page not found</div>} />
        </Routes>
      </main>
    </>
  );
}
