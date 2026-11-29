import { Link } from 'react-router-dom';
import Brand from '../../components/Brand';
import { useAuth } from '../../auth/AuthContext';
import styles from './navbar.module.css';

// Sidebar shared by the dashboard and admin panel. Items are { key, label, icon? }.
// The bottom block shows who is logged in with a Logout button, or Login and Signup links when nobody is.
const Navbar = ({ title = 'Rozgar', items, active, onSelect }) => {
  const { user, logout } = useAuth();

  return (
    <aside className={styles.root}>
      <div className={styles.logo}>
        <Brand inverse />
        <h2>{title}</h2>
      </div>
      <nav>
        <ul>
          {items.map((item) => (
            <li key={item.key}>
              <button
                type="button"
                className={`${styles.link} ${active === item.key ? styles.active : ''}`}
                aria-current={active === item.key ? 'page' : undefined}
                onClick={() => onSelect(item.key)}
              >
                {item.icon && <span className={styles.icon}>{item.icon}</span>}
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
