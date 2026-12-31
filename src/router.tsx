import { createBrowserRouter, type RouteObject } from 'react-router';
import ProtectedRoute from './routes/ProtectedRoute/ProtectedRoute';
import RootLayout from './routes/RootLayout/RootLayout';
import RouteError from './routes/RouteError/RouteError';
import SessionRestore from './routes/SessionRestore/SessionRestore';
import AppLayout from './routes/AppLayout/AppLayout';
import HomeRoute from './routes/HomeRoute/HomeRoute';
import LoginPage from './pages/LoginPage/LoginPage';
import SignupPage from './pages/SignupPage/SignupPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage/ResetPasswordPage';

export const routes: RouteObject[] = [
  {
    // RootLayout wraps every route, including signup, so scroll handling
    // applies to all pages.
    element: <RootLayout />,
    // Unknown paths and render errors of any page.
    errorElement: <RouteError />,
    children: [
      // Signup needs no session check: it stays outside SessionRestore, which
      // runs the first time the user reaches any other route.
      { path: '/signup', element: <SignupPage /> },
      {
        element: <SessionRestore />,
        children: [
          { path: '/login', element: <LoginPage /> },
          { path: '/forgot-password', element: <ForgotPasswordPage /> },
          { path: '/reset-password', element: <ResetPasswordPage /> },
          {
            element: <ProtectedRoute />,
            children: [
              {
                element: <AppLayout />,
                children: [{ path: '/', element: <HomeRoute /> }],
              },
            ],
          },
        ],
      },
    ],
  },
];

export const router = createBrowserRouter(routes);
