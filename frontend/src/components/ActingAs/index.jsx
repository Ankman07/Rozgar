import { useEffect, useState } from 'react';
import Inputs from '../Inputs';
import { contractors, laborers } from '../../services/api';

const ROLES = {
  contractor: { label: 'Posting as:', load: contractors.list, text: (c) => c.companyName },
  laborer: { label: 'Applying as:', load: laborers.list, text: (l) => l.name },
};

// TODO(phase-3): take identity from the logged-in user. This select is a stand-in for login:
// the API has no authentication yet, so the page simply tells it who is acting.
// Phase 3 should replace this one component, and nothing else in the dashboard should need to change.
const ActingAs = ({ role, value, onChange }) => {
  const { label, load, text } = ROLES[role];
  const [people, setPeople] = useState([]);
  const [error, setError] = useState('');

  useEffect(() => {
    load()
      .then(setPeople)
      .catch((err) => setError(err.message));
  }, [load]);

  return (
    <>
      <Inputs
        label={label}
        id={`acting-as-${role}`}
        options={people.map((person) => ({ value: person._id, label: text(person) }))}
        placeholder={`Choose a ${role}`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {error && <p>{error}</p>}
    </>
  );
};

export default ActingAs;
