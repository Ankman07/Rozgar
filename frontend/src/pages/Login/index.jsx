import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Button from '../../components/Button';
import Inputs from '../../components/Inputs';
import styles from './login.module.css';

const Login = () => {
  const navigate = useNavigate();
  const [tab, setTab] = useState('mobile');
  const [otpSent, setOtpSent] = useState(false);
  const [form, setForm] = useState({ mobile: '', otp: '', username: '', password: '' });

  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const switchTab = (next) => {
    setTab(next);
    setOtpSent(false);
  };

  const sendOtp = () => {
    if (!form.mobile) {
      alert('Please enter a valid mobile number');
      return;
    }
    // Simulated: a real OTP request goes here.
    alert(`OTP sent to ${form.mobile}`);
    setOtpSent(true);
  };

  const onSubmit = (e) => {
    e.preventDefault();
    if (tab === 'mobile' && !form.otp) {
      alert('Please enter the OTP');
      return;
    }
    if (tab === 'password' && !(form.username && form.password)) {
      alert('Please enter both username and password');
      return;
    }
    // Credentials aren't verified yet.
    navigate('/dashboard');
  };

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <h1>Login</h1>
      </div>
      <div className={styles.content}>
        <div className={styles.tabs}>
          <button
            type="button"
            className={`${styles.tabButton} ${tab === 'mobile' ? styles.active : ''}`}
            onClick={() => switchTab('mobile')}
          >
            Mobile OTP
          </button>
          <button
            type="button"
            className={`${styles.tabButton} ${tab === 'password' ? styles.active : ''}`}
            onClick={() => switchTab('password')}
          >
            Username &amp; Password
          </button>
        </div>
        <form onSubmit={onSubmit}>
          {tab === 'mobile' && !otpSent && (
            <>
              <Inputs label="Mobile Number" id="mobile" type="tel" value={form.mobile} onChange={onChange} />
              <Button fullWidth onClick={sendOtp}>
                Send OTP
              </Button>
            </>
          )}
          {tab === 'mobile' && otpSent && (
            <>
              <Inputs label="Enter OTP" id="otp" type="text" value={form.otp} onChange={onChange} required />
              <Button type="submit" fullWidth>
                Login
              </Button>
            </>
          )}
          {tab === 'password' && (
            <>
              <Inputs label="Username" id="username" type="text" value={form.username} onChange={onChange} required />
              <Inputs
                label="Password"
                id="password"
                type="password"
                value={form.password}
                onChange={onChange}
                required
              />
              <Button type="submit" fullWidth>
                Login
              </Button>
            </>
          )}
        </form>
        <div className={styles.helpLinks}>
          <a
            href="#"
            onClick={(e) => {
              e.preventDefault();
              alert('Password recovery process initiated. Please check your email.');
            }}
          >
            Forgot Password
          </a>{' '}
          |{' '}
          <a
            href="#"
            onClick={(e) => {
              e.preventDefault();
              alert('Please try again later or contact support.');
            }}
          >
            OTP not received?
          </a>
        </div>
      </div>
    </div>
  );
};

export default Login;
