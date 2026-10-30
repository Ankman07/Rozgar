import styles from './header.module.css';

// Dashboard top bar: current user plus notification and role-switch actions.
const Header = ({ userName, switchLabel, onNotifications, onSwitch }) => {
  return (
    <header className={styles.root}>
      <div className={styles.user}>
        <span className={styles.avatar}>{userName.charAt(0)}</span>
        <span className={styles.username}>{userName}</span>
      </div>
      <div className={styles.actions}>
        <button type="button" className={styles.bell} onClick={onNotifications} aria-label="Notifications">
          🔔
        </button>
        <button type="button" className={styles.switch} onClick={onSwitch}>
          {switchLabel}
        </button>
      </div>
    </header>
  );
};

export default Header;
