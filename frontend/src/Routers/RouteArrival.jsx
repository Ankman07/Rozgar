import { useLayoutEffect, useRef } from 'react';
import { useLocation, useNavigationType } from 'react-router-dom';

const titles = {
  '/': 'Rozgar | Find work. Post jobs.',
  '/jobs': 'Find a job', '/login': 'Log in', '/signup': 'Create an account',
  '/dashboard': 'Your workspace', '/notifications': 'Notifications', '/admin': 'Administration',
};
const titleFor = (path) => {
  const title = titles[path.replace(/\/+$/, '') || '/'] ?? 'Page not found';
  return title === titles['/'] ? title : `${title} | Rozgar`;
};

// Router links don't perform a document navigation. Explicitly give the new page a
// reading start, and return Back/Forward to the visitor's own place. Query-only
// updates are deliberately not page changes: typing in a job filter must retain focus.
export default function RouteArrival() {
  const { pathname, key, hash } = useLocation();
  const navigation = useNavigationType();
  const current = useRef(null);
  const visits = useRef(new Map());
  useLayoutEffect(() => {
    const previous = current.current;
    current.current = { key, pathname };
    document.title = titleFor(pathname);
    const visitsByKey = visits.current;
    const remember = () => {
      const old = visitsByKey.get(key) ?? {};
      visitsByKey.set(key, { ...old, y: window.scrollY });
      if (visitsByKey.size > 32) visitsByKey.delete(visitsByKey.keys().next().value);
    };
    const rememberLink = (e) => {
      const link = e.target.closest?.('a[href]');
      if (!link) return;
      visitsByKey.set(key, { y: window.scrollY, href: link.getAttribute('href'), label: link.textContent });
    };
    let observer;
    if (previous && previous.pathname !== pathname) {
      const saved = navigation === 'POP' ? visitsByKey.get(key) : null;
      const arrive = () => {
        const main = document.querySelector('main');
        if (!main) return false; // protected pages can briefly show a loading state
        const anchor = hash ? document.getElementById(hash.slice(1)) : null;
        const backLink = saved?.href && Array.from(document.querySelectorAll('a[href]'))
          .find(a => a.getAttribute('href') === saved.href && a.textContent === saved.label);
        const target = backLink || anchor || main.querySelector('h1') || main;
        if (!target.hasAttribute('tabindex') && !target.matches('a[href],button,input,select,textarea')) target.tabIndex = -1;
        target.focus({ preventScroll: true });
        if (anchor && !saved) anchor.scrollIntoView();
        else window.scrollTo(0, saved?.y ?? 0);
        return true;
      };
      if (!arrive()) {
        observer = new MutationObserver(() => { if (arrive()) observer.disconnect(); });
        observer.observe(document.body, { childList: true, subtree: true });
      }
    }
    window.addEventListener('scroll', remember, { passive: true });
    document.addEventListener('click', rememberLink, true);
    return () => {
      observer?.disconnect();
      window.removeEventListener('scroll', remember);
      document.removeEventListener('click', rememberLink, true);
    };
  }, [pathname, key, hash, navigation]);
  return null;
}
