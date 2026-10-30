import styles from './navbar.module.css';

// Sidebar shared by the dashboard and admin panel. Items are { key, label, icon? }.
const Navbar = ({ title = 'Rozgar', items, active, onSelect }) => {
  return (
    <aside className={styles.root}>
      <div className={styles.logo}>
        <span className={styles.logoMark}>{title.charAt(0)}</span>
        <h2>{title}</h2>
      </div>
      <nav>
        <ul>
          {items.map((item) => (
            <li key={item.key}>
              <button
                type="button"
                className={`${styles.link} ${active === item.key ? styles.active : ''}`}
                onClick={() => onSelect(item.key)}
              >
                {item.icon && <span className={styles.icon}>{item.icon}</span>}
                {item.label}
              </button>
            </li>
          ))}
        </ul>
      </nav>
    </aside>
  );
};

export default Navbar;
