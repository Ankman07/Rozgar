import { useState } from 'react';
import Button from '../../components/Button';
import DistrictPicker from '../../components/DistrictPicker';
import styles from './accountSheet.module.css';

// Shown on the account page while the profile has no district: accounts from before districts existed have only
// the text that was typed then. It asks, and does not guess the district from that text.
export default function DistrictPrompt({ hiring, onSave }) {
  const [district, setDistrict] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const onSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    if (district === '') return setError('Choose your district');
    setSaving(true);
    setError('');
    try {
      await onSave({ districtCode: district }); // on success the profile has a district and this prompt is gone
    } catch (err) {
      setError(err.details?.[0]?.message ?? err.message);
      setSaving(false);
    }
  };

  return (
    <section aria-labelledby="district-prompt-title" className={styles.prompt}>
      <h2 id="district-prompt-title">Add your district</h2>
      <p>{hiring ? 'Your new job listings will start with it filled in.' : 'Contractors see it when you apply for a job.'}</p>
      <form onSubmit={onSubmit}>
        <DistrictPicker
          value={district}
          onChange={(code) => {
            setDistrict(code);
            setError('');
          }}
          error={error}
          required
        />
        <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save district'}</Button>
      </form>
    </section>
  );
}
