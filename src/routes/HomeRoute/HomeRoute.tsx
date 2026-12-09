import AdminHomePage from '@/pages/AdminHomePage/AdminHomePage';
import HomePage from '@/pages/HomePage/HomePage';
import useAuthStore from '@/stores/authStore';

// The home page ("/") depends on the role, which the store gets from the login
// and from GET /api/auth/me after a reload. The role is listed one by one: a
// signed-out admin (role null) must not fall through to the user's home, which
// would ask the API for products during the redirect to /login. This is a UI
// choice, not a security boundary: the API and RLS enforce access.
function HomeRoute() {
  const role = useAuthStore((state) => state.role);

  if (role === 'admin') {
    return <AdminHomePage />;
  }
  if (role === 'user') {
    return <HomePage />;
  }
  return null;
}

export default HomeRoute;
