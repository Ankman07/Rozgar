import { useState } from 'react';
import Button from '../../components/Button';
import Inputs from '../../components/Inputs';
import { laborers, contractors } from '../../services/api';
import { toLaborerPayload, toContractorPayload } from '../../services/dataUtils';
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

const INITIAL_FORM = {
  name: '',
  age: '',
  gender: '',
  contact: '',
  aadhaar: '',
  education: '',
  skills: '',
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
  const [tab, setTab] = useState('laborer');
  const [step, setStep] = useState(1);
  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState(null); // { type: 'success' | 'error', message }

  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const switchTab = (next) => {
    setTab(next);
    setStep(1);
    setStatus(null);
  };

  const submit = async () => {
    setSubmitting(true);
    setStatus(null);
    try {
      if (tab === 'laborer') {
        await laborers.create(toLaborerPayload(form));
      } else {
        await contractors.create(toContractorPayload(form));
      }
      setStatus({ type: 'success', message: 'Registration successful!' });
      setForm(INITIAL_FORM);
      setStep(1);
    } catch (err) {
      setStatus({ type: 'error', message: `An error occurred: ${err.message}` });
    } finally {
      setSubmitting(false);
    }
  };

  const onSubmit = (e) => {
    e.preventDefault(); // native required-field validation has already run for the visible step
    if (step < MAX_STEPS[tab]) {
      setStep(step + 1);
    } else {
      submit();
    }
  };

  // Field ids double as keys into `form`, since Inputs uses `id` as the input name.
  const field = (label, name, props = {}) => (
    <Inputs label={label} id={name} value={form[name]} onChange={onChange} required {...props} />
  );

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <h1>Registration Portal</h1>
        <p>A unified platform for laborers and contractors</p>
      </div>
      <div className={styles.content}>
        <div className={styles.tabs}>
          {['laborer', 'contractor'].map((t) => (
            <button
              key={t}
              type="button"
              className={`${styles.tabButton} ${tab === t ? styles.active : ''}`}
              onClick={() => switchTab(t)}
            >
              {t === 'laborer' ? 'Laborer' : 'Contractor'}
            </button>
          ))}
        </div>
        <div className={styles.progressBar}>
          {[1, 2, 3].map((n) => (
            <div key={n} className={`${styles.progressStep} ${n <= step ? styles.active : ''}`}>
              {n}
            </div>
          ))}
        </div>
        <form onSubmit={onSubmit}>
          {tab === 'laborer' && step === 1 && (
            <section className={styles.section}>
              <h2>Basic Details</h2>
              <div className={styles.grid}>
                {field('Name', 'name', { type: 'text' })}
                {field('Age', 'age', { type: 'number' })}
                {field('Gender', 'gender', { options: GENDERS, placeholder: 'Select gender' })}
                {field('Contact Information', 'contact', { type: 'tel' })}
              </div>
            </section>
          )}
          {tab === 'laborer' && step === 2 && (
            <section className={styles.section}>
              <h2>Education and Skills</h2>
              <div className={styles.grid}>
                {field('Aadhaar Number or Labor Card Number', 'aadhaar', { type: 'text' })}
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
                {field('Current Location', 'currentLocation', { type: 'text' })}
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
                {field('PAN Number or Business Registration Number', 'pan', { type: 'text' })}
              </div>
            </section>
          )}
          {tab === 'contractor' && step === 2 && (
            <section className={styles.section}>
              <h2>Job Posting and Location</h2>
              <div className={styles.grid}>
                {field('Job Posting Requirements', 'jobPosting', {
                  multiline: true,
                  required: false,
                  placeholder: 'Describe your job posting requirements and terms',
                })}
                {field('Operational Location', 'operationalLocation', { type: 'text' })}
              </div>
            </section>
          )}
          {status && (
            <p role="status" className={`${styles.status} ${styles[status.type]}`}>
              {status.message}
            </p>
          )}
          <div className={styles.buttonGroup}>
            {step > 1 ? (
              <Button variant="secondary" onClick={() => setStep(step - 1)}>
                Previous
              </Button>
            ) : (
              <span />
            )}
            <Button type="submit" disabled={submitting}>
              {step === MAX_STEPS[tab] ? 'Submit' : 'Next'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default Signup;
