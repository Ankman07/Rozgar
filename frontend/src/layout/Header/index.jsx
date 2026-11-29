import styles from './header.module.css';
import FieldIcon from '../../components/FieldIcon';

// Dashboard top bar: current user plus a notifications button. The role-switch button only shows
// when `onSwitch` is given (the dashboard no longer passes it, because the role comes from the login).
const Header = ({ userName, switchLabel, onNotifications, onSwitch }) => {
  return (
    <header className={styles.root}>
      <div className={styles.user}>
        <span className={styles.avatar}>{userName.charAt(0).toUpperCase()}</span>
        <span className={styles.username}>{userName}</span>
      </div>
      <div className={styles.actions}>
        <button type="button" className={styles.bell} onClick={onNotifications} aria-label="Notifications">
          <FieldIcon name="bell" />
        </button>
        {onSwitch && (
          <button type="button" className={styles.switch} onClick={onSwitch}>
            {switchLabel}
          </button>
        )}
      </div>
    </header>
  );
};

export default Header;
