import FieldIcon from '../../components/FieldIcon';
import { useState } from 'react';
import styles from './accountSheet.module.css';

export default function AccountSheet({ user, profile, onJobs }) {
  const hiring = user.role === 'contractor';
  const [notice, setNotice] = useState('');
  // The authenticated session already has these fields. A fixed allowlist avoids
  // presenting sample identities, verification status or sensitive identifiers.
  const entries = [
    [hiring ? 'Company' : 'Name', hiring ? profile?.companyName : profile?.name],
    ['Email', user.email],
    ['Location', hiring ? profile?.operationalLocation : profile?.currentLocation],
    hiring ? ['Business type', profile?.businessType] : ['Skills', profile?.skills],
  ].filter(([, value]) => typeof value === 'string' && value.trim());
  return (
    <article className={styles.sheet} data-role={user.role}>
      <div className={styles.spine} aria-hidden="true"><i /> <span>ROZGAR / WORKSPACE</span><b>{hiring ? 'C' : 'W'} 01</b></div>
      <div className={styles.body}>
        <p className={styles.kicker}><i /> Account record</p>
        <h1>{hiring ? 'Contractor Profile' : 'Laborer Profile'}</h1>
        <p className={styles.lede}>Your sign-in details and the information provided at registration.</p>
        <section aria-labelledby="account-details-title" className={styles.record}>
          <h2 id="account-details-title">Account details</h2>
          <dl>{entries.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        </section>
        <button type="button" onClick={onJobs} className={styles.action}>
          {hiring ? 'Post a job' : 'Find work'} <FieldIcon name="arrow" size={18}/>
        </button>
        <details className={styles.tryout}>
          <summary>Preview profile tools</summary>
          <p>Try the editor with sample text. Changes here are not saved to your account.</p>
          <form onSubmit={(event) => { event.preventDefault(); setNotice('Preview only. Your account details have not changed.'); }}>
            <label>{hiring ? 'Company' : 'Name'}<input name="displayName" autoComplete="off" /></label>
            <label>Email<input name="email" type="email" autoComplete="off" /></label>
            <label>Contact<input name="contact" type="tel" autoComplete="off" /></label>
            {!hiring && <><label>Skill<input name="skill" autoComplete="off" /></label><label>Certification<input name="certification" autoComplete="off" /></label><label>Date completed<input name="completed" type="date" /></label></>}
            <button type="submit">Preview changes</button>
          </form>
          {notice && <p role="status">{notice}</p>}
        </details>
      </div>
    </article>
  );
}
