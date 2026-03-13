import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';

export function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <nav className="navbar">
      <div className="container navbar-inner">
        <Link to="/" className="navbar-brand">
          DineHub
        </Link>
        <div className="navbar-links">
          {user ? (
            <>
              {user.role === 'customer' ? (
                <>
                  <Link to="/">Restaurants</Link>
                  <Link to="/orders">My Orders</Link>
                </>
              ) : (
                <>
                  <Link to="/dashboard">Menu</Link>
                  <Link to="/dashboard/orders">Orders</Link>
                </>
              )}
              <span className="navbar-user">{user.name}</span>
              <button className="btn btn-secondary btn-sm" onClick={handleLogout}>
                Logout
              </button>
            </>
          ) : (
            <>
              <Link to="/login">Login</Link>
              <Link to="/register" className="btn btn-primary btn-sm">
                Sign Up
              </Link>
            </>
          )}
        </div>
      </div>
    </nav>
  );
}
