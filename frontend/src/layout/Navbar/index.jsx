import { useLayoutEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import Brand from '../../components/Brand';
import FieldIcon from '../../components/FieldIcon';
import { useAuth } from '../../auth/AuthContext';
import styles from './navbar.module.css';

// Sidebar shared by the dashboard and admin panel. Items are { key, label, icon? }.
// The bottom block shows who is logged in with a Logout button, or Login and Signup links when nobody is.
const Navbar = ({ title = 'Workspace', items, active, onSelect }) => {
  const { user, logout } = useAuth();
  // Sections share a URL, so RouteArrival only handles the initial visit.
  const previous = useRef(active);
  useLayoutEffect(() => {
    if (previous.current !== active && window.scrollY > 0) window.scrollTo(0, 0);
    previous.current = active;
  }, [active]);

  return (
    <aside className={styles.root}>
      <div className={styles.logo}>
        <Brand inverse />
        <h2>{title}</h2>
      </div>
      <nav aria-label="Workspace sections">
        <label className={styles.chooser}>
          <span>Section</span>
          <select value={active} onChange={(event) => onSelect(event.target.value)}>
            {items.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <ul>
          {items.map((item) => (
            <li key={item.key}>
              <button
                type="button"
                className={`${styles.link} ${active === item.key ? styles.active : ''}`}
                aria-current={active === item.key ? 'page' : undefined}
                onClick={() => onSelect(item.key)}
              >
                <FieldIcon className={styles.icon} name={item.key === 'notifications' ? 'bell' : item.key} size={19} />
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      </nav>
      <div className={styles.account}>
        {user ? (
          <>
            <span className={styles.email}>{user.email}</span>
            <button type="button" className={styles.link} onClick={logout}>
              Logout
            </button>
          </>
        ) : (
          <>
            <Link to="/login" className={styles.link}>
              Login
            </Link>
            <Link to="/signup" className={styles.link}>
              Signup
            </Link>
          </>
        )}
      </div>
    </aside>
  );
};

export default Navbar;
