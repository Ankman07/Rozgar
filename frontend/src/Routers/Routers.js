import { createElement } from 'react';
import { Routes, Route } from 'react-router-dom';
import { Home, Login, Signup, Dashboard, Notifications, Admin } from '../pages';

const Routers = () =>
  createElement(
    Routes,
    null,
    createElement(Route, { path: '/', element: createElement(Home) }),
    createElement(Route, { path: '/login', element: createElement(Login) }),
    createElement(Route, { path: '/signup', element: createElement(Signup) }),
    createElement(Route, { path: '/dashboard', element: createElement(Dashboard) }),
    createElement(Route, { path: '/notifications', element: createElement(Notifications) }),
    createElement(Route, { path: '/admin', element: createElement(Admin) })
  );

export default Routers;
