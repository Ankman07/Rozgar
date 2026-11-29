import { createElement, Fragment, lazy, Suspense } from 'react';
import { Routes, Route } from 'react-router-dom';
import ProtectedRoute from '../components/ProtectedRoute';
import RouteArrival from './RouteArrival';
import MissingPage from './MissingPage';
import RouteLoading from '../components/RouteLoading';
import { Home, Login, Signup, Jobs, Notifications } from '../pages';

// Route-level code splitting. The dashboard and the admin page (which carries Chart.js) are loaded only when
// someone opens them, so a visitor who only looks at jobs or signs up does not download them. This matters on a slow
// phone connection: the first page has less to fetch. They are not exported from pages/index.js on purpose, because
// a static import there would pull them back into the main bundle.
const Dashboard = lazy(() => import('../pages/Dashboard'));
const Admin = lazy(() => import('../pages/Admin'));

// Wraps a page so only logged-in users (optionally only certain roles) can open it. The Suspense shows a small
// loading state while a lazy page is being fetched.
const protect = (Page, roles) =>
  createElement(ProtectedRoute, { roles }, createElement(Suspense, { fallback: createElement(RouteLoading) }, createElement(Page)));

const Routers = () =>
  createElement(
    Fragment,
    null,
    createElement(RouteArrival),
    createElement(
      Routes,
      null,
      createElement(Route, { path: '/', element: createElement(Home) }),
      createElement(Route, { path: '/login', element: createElement(Login) }),
      createElement(Route, { path: '/signup', element: createElement(Signup) }),
      createElement(Route, { path: '/jobs', element: createElement(Jobs) }), // public: no login needed to search
      createElement(Route, { path: '/dashboard', element: protect(Dashboard, ['laborer', 'contractor']) }),
      createElement(Route, { path: '/notifications', element: protect(Notifications) }),
      createElement(Route, { path: '/admin', element: protect(Admin, ['admin']) }),
      createElement(Route, { path: '*', element: createElement(MissingPage) })
    )
  );

export default Routers;
