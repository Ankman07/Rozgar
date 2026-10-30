import styles from './button.module.css';

const Button = ({ variant = 'primary', small = false, fullWidth = false, type = 'button', children, ...rest }) => {
  const className = [styles.btn, styles[variant], small && styles.small, fullWidth && styles.fullWidth]
    .filter(Boolean)
    .join(' ');
  return (
    <button type={type} className={className} {...rest}>
      {children}
    </button>
  );
};

export default Button;
