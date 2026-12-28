import { useRef, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { homeFor, useAuth } from '../../auth/AuthContext';
import Button from '../../components/Button';
import DistrictPicker from '../../components/DistrictPicker';
import Inputs from '../../components/Inputs';
import TurnstileWidget from '../../components/TurnstileWidget';
import { AccessLayout } from '../../components/WorkPages';
import { captchaMessage } from '../../utils/captchaMessages';
import { useCountdown } from '../../utils/hooks/useCountdown';
import styles from './signup.module.css';

const GENDERS = [
  { value: 'male', label: 'Male' },
  { value: 'female', label: 'Female' },
  { value: 'other', label: 'Other' },
];

const EDUCATION = [
  { value: 'primary', label: 'Primary' },
  { value: 'secondary', label: 'Secondary' },
  { value: 'higher', label: 'Higher Secondary' },
  { value: 'graduate', label: 'Graduate' },
  { value: 'postgraduate', label: 'Post Graduate' },
];

const LANGUAGES = ['English', 'Hindi', 'Tamil', 'Telugu', 'Kannada', 'Malayalam'].map((l) => ({
  value: l.toLowerCase(),
  label: l,
}));

const MAX_STEPS = { laborer: 3, contractor: 2 };
const STEP_LABELS = { laborer: ['Account', 'Skills', 'Preferences'], contractor: ['Business', 'Job details'] };

// The form fields that go into `profile` in the register request. The names match the API.
const PROFILE_FIELDS = {
  laborer: ['name', 'age', 'gender', 'contact', 'aadhaar', 'education', 'skills', 'districtCode', 'currentLocation', 'language'],
  contractor: ['companyName', 'businessType', 'contactDetails', 'pan', 'jobPosting', 'districtCode', 'operationalLocation'],
};

// Which step each field is on, so an error from the API can take the user back to it.
const FIELD_STEP = {
  laborer: { email: 1, password: 1, name: 1, age: 1, gender: 1, contact: 1, aadhaar: 2, education: 2, skills: 2, districtCode: 3, currentLocation: 3, language: 3 },
  contractor: { email: 1, password: 1, companyName: 1, businessType: 1, contactDetails: 1, pan: 1, jobPosting: 2, districtCode: 2, operationalLocation: 2 },
};

const INITIAL_FORM = {
  email: '',
  password: '',
  name: '',
  age: '',
  gender: '',
  contact: '',
  aadhaar: '',
  education: '',
  skills: '',
  districtCode: '',
  currentLocation: '',
  language: '',
  companyName: '',
  businessType: '',
  contactDetails: '',
  pan: '',
  jobPosting: '',
  operationalLocation: '',
};

const Signup = () => {
  const navigate = useNavigate();
  const { user, register } = useAuth();
  const [searchParams] = useSearchParams();
  // “Post a job” may preselect the public contractor form. Never pass an arbitrary role to registration.
  const [tab, setTab] = useState(() => searchParams.get('role') === 'contractor' ? 'contractor' : 'laborer');
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({}); // { fieldName: message } from the API
  const [error, setError] = useState(''); // an error that belongs to no single field
  const wait = useCountdown(); // runs after a 429 "too many sign-ups"
  const [token, setToken] = useState(''); // the captcha proof; empty until the widget has produced one
  const widget = useRef(null);

  // Someone who is already logged in has no reason to see the form.
  if (user) return <Navigate to={homeFor(user.role)} replace />;

  const setField = (name, value) => {
    setForm({ ...form, [name]: value });
    if (fieldErrors[name]) setFieldErrors({ ...fieldErrors, [name]: undefined });
  };
  const onChange = ({ target: { name, value } }) => setField(name, name === 'pan' ? value.toUpperCase() : value);

  const switchTab = (next) => {
    setTab(next);
    setStep(1);
    setFieldErrors({});
    setError('');
  };

  // Shows the server's complaints beside the fields and goes back to the first step that has one.
  const showServerErrors = (err) => {
    let errors = {};
    if (err.details?.length) {
      // Field names come back as "profile.pan"; the form uses "pan".
      errors = Object.fromEntries(err.details.map(({ field, message }) => [field.replace(/^profile\./, ''), message]));
    } else if (err.status === 409) {
      errors = { email: err.message }; // the email is already registered
    }

    const steps = Object.keys(errors).map((name) => FIELD_STEP[tab][name]).filter(Boolean);
    if (steps.length === 0) {
      setError(captchaMessage(err) ?? err.message);
    } else {
      setStep(Math.min(...steps));
    }
    setFieldErrors(errors);
  };

  const submit = async () => {
    setSubmitting(true);
    setError('');
    setFieldErrors({});
    try {
      const profile = Object.fromEntries(PROFILE_FIELDS[tab].map((name) => [name, form[name]]));
      const loggedIn = await register({ email: form.email, password: form.password, role: tab, profile, turnstileToken: token });
      navigate(homeFor(loggedIn.role), { replace: true });
    } catch (err) {
      if (err.status === 429) {
        wait.start(err.retryAfter); // the rate limit says wait: count down and keep the form as it is
      } else {
        showServerErrors(err);
      }
      setSubmitting(false);
      // A token works once. Whatever went wrong, ask the widget for a new one.
      setToken('');
      widget.current?.reset();
    }
  };

  const onSubmit = (e) => {
    e.preventDefault(); // native required-field validation has already run for the visible step
    if (step < MAX_STEPS[tab]) {
      setStep(step + 1);
    } else if (token) {
      submit(); // never send the form without a token (the button is disabled, but Enter can submit too)
    }
  };

  const lastStep = step === MAX_STEPS[tab];

  // Field ids double as keys into `form`, since Inputs uses `id` as the input name.
  const field = (label, name, props = {}) => (
    <Inputs label={label} id={name} value={form[name]} onChange={onChange} error={fieldErrors[name]} required {...props} />
  );
  const districtField = (
    <DistrictPicker value={form.districtCode} onChange={(code) => setField('districtCode', code)} error={fieldErrors.districtCode} required />
  );
  const areaField = (name) =>
    field('Area or landmark (optional)', name, { type: 'text', required: false, placeholder: 'e.g., Hinjewadi' });

  return (
    <AccessLayout signup hiring={tab === 'contractor'}>
      <header className={styles.header}>
        <p className={styles.kicker}>New account</p>
        <h1>Registration Portal</h1>
        <p className={styles.intro}>Choose Laborer to find work or Contractor to post jobs.</p>
      </header>
      <div className={styles.content}>
        {/* The live site is a public portfolio demo, and this form asks for an Aadhaar number and a PAN. */}
        <p role="note" className={styles.demoNotice}>
          This is a portfolio demo. Do not enter real identity numbers or personal data.
        </p>
        <div role="group" aria-label="Account type" className={styles.tabs}>
          {['laborer', 'contractor'].map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tab === t}
              className={`${styles.tabButton} ${tab === t ? styles.active : ''}`}
              onClick={() => switchTab(t)}
            >
              {t === 'laborer' ? 'Laborer' : 'Contractor'}
            </button>
          ))}
        </div>
        <div className={styles.progressBar}>
          <p aria-live="polite">Step {step} of {MAX_STEPS[tab]}</p>
          <ol aria-label="Registration progress">
            {STEP_LABELS[tab].map((label, i) => (
              <li key={label} aria-current={i + 1 === step ? 'step' : undefined}
                  className={i + 1 <= step ? styles.reached : undefined}>
                {label}
              </li>
            ))}
          </ol>
        </div>
        <form onSubmit={onSubmit}>
          {step === 1 && (
            <section className={styles.section}>
              <h2>Your Account</h2>
              <div className={styles.grid}>
                {field('Email', 'email', { type: 'email', autoComplete: 'email' })}
                {field('Password', 'password', {
                  type: 'password',
                  autoComplete: 'new-password',
                  minLength: 8,
                  hint: 'At least 8 characters.',
                })}
              </div>
            </section>
          )}
          {tab === 'laborer' && step === 1 && (
            <section className={styles.section}>
              <h2>Basic Details</h2>
              <div className={styles.grid}>
                {field('Name', 'name', { type: 'text' })}
                {field('Age', 'age', { type: 'number', min: 18, max: 100, hint: 'You must be 18 or older.' })}
                {field('Gender', 'gender', { options: GENDERS, placeholder: 'Select gender' })}
                {field('Contact Information', 'contact', { type: 'tel' })}
              </div>
            </section>
          )}
          {tab === 'laborer' && step === 2 && (
            <section className={styles.section}>
              <h2>Education and Skills</h2>
              <div className={styles.grid}>
                {field('Aadhaar Number (12 digits)', 'aadhaar', {
                  type: 'text',
                  inputMode: 'numeric',
                  maxLength: 12,
                  hint: 'We keep only the last 4 digits. The rest is discarded and never saved.',
                })}
                {field('Education Level', 'education', { options: EDUCATION, placeholder: 'Select education level' })}
                {field('Skills', 'skills', {
                  type: 'text',
                  required: false,
                  placeholder: 'e.g., plumbing, electrical work, masonry',
                })}
              </div>
            </section>
          )}
          {tab === 'laborer' && step === 3 && (
            <section className={styles.section}>
              <h2>Experience and Preferences</h2>
              <div className={styles.grid}>
                {districtField}
                {areaField('currentLocation')}
                {field('Preferred Language', 'language', { options: LANGUAGES, placeholder: 'Select language' })}
              </div>
            </section>
          )}
          {tab === 'contractor' && step === 1 && (
            <section className={styles.section}>
              <h2>Business Information</h2>
              <div className={styles.grid}>
                {field('Company Name', 'companyName', { type: 'text' })}
                {field('Business Type', 'businessType', { type: 'text' })}
                {field('Contact Details', 'contactDetails', { type: 'tel' })}
                {field('PAN', 'pan', {
                  type: 'text',
                  maxLength: 10,
                  required: false, // the API treats it as optional, and a demo should not push people to give one
                  autoCapitalize: 'characters',
                  hint: 'Optional. Format: ABCDE1234F',
                })}
              </div>
            </section>
          )}
          {tab === 'contractor' && step === 2 && (
            <section className={styles.section}>
              <h2>Job Posting and Location</h2>
              <div className={styles.grid}>
                {districtField}
                {areaField('operationalLocation')}
                {field('Job Posting Requirements', 'jobPosting', {
                  multiline: true,
                  required: false,
                  placeholder: 'Describe your job posting requirements and terms',
                })}
              </div>
            </section>
          )}
          {/* Only on the last step: the token lasts 5 minutes, so it is requested when the user is about to submit. */}
          {lastStep && (
            <>
              <TurnstileWidget ref={widget} action="register" onToken={setToken} onExpire={() => setToken('')} />
              <p className={styles.privacy}>
                To prevent abuse, this form uses Cloudflare Turnstile, a service from Cloudflare that runs a check in your browser.
              </p>
            </>
          )}
          {wait.remaining > 0 ? (
            <p role="alert" className={`${styles.status} ${styles.error}`}>
              Too many attempts. Try again in {wait.remaining} {wait.remaining === 1 ? 'second' : 'seconds'}.
            </p>
          ) : (
            error && (
              <p role="alert" className={`${styles.status} ${styles.error}`}>
                {error}
              </p>
            )
          )}
          <div className={styles.buttonGroup}>
            {step > 1 ? (
              <Button variant="secondary" onClick={() => setStep(step - 1)}>
                Previous
              </Button>
            ) : (
              <span />
            )}
            <Button type="submit" disabled={submitting || (lastStep && (wait.remaining > 0 || !token))}>
              {lastStep ? 'Submit' : 'Next'}
            </Button>
          </div>
        </form>
      </div>
    </AccessLayout>
  );
};

export default Signup;
