import { Link } from 'react-router-dom';
import Button from '../../components/Button';
import styles from './home.module.css';

const Home = () => {
  return (
    <div className={styles.root}>
      <h1 className={styles.title}>Rozgar</h1>
      <p className={styles.tagline}>Find work. Post jobs.</p>
      <div className={styles.actions}>
        <Link to="/signup">
          <Button>Sign up</Button>
        </Link>
        <Link to="/login">
          <Button variant="secondary">Log in</Button>
        </Link>
        <Link to="/jobs">
          <Button variant="secondary">Browse jobs</Button>
        </Link>
      </div>
    </div>
  );
};

export default Home;
