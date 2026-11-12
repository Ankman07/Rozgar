import { createElement } from 'react';
import { Routes, Route } from 'react-router-dom';
import ProtectedRoute from '../components/ProtectedRoute';
import { Home, Login, Signup, Jobs, Dashboard, Notifications, Admin } from '../pages';

// Wraps a page so only logged-in users (optionally only certain roles) can open it.
const protect = (Page, roles) => createElement(ProtectedRoute, { roles }, createElement(Page));

const Routers = () =>
  createElement(
    Routes,
    null,
    createElement(Route, { path: '/', element: createElement(Home) }),
    createElement(Route, { path: '/login', element: createElement(Login) }),
    createElement(Route, { path: '/signup', element: createElement(Signup) }),
    createElement(Route, { path: '/jobs', element: createElement(Jobs) }), // public: no login needed to search
    createElement(Route, { path: '/dashboard', element: protect(Dashboard, ['laborer', 'contractor']) }),
    createElement(Route, { path: '/notifications', element: protect(Notifications) }),
    createElement(Route, { path: '/admin', element: protect(Admin, ['admin']) })
  );

export default Routers;
