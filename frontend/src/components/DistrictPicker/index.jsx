import { useState } from 'react';
import Button from '../Button';
import Inputs from '../Inputs';
import { useDistricts } from '../../utils/hooks/useDistricts';
import styles from './districtPicker.module.css';

// Asks for a district with two native selects: the state first, so that the second list is short (75 at most).
// `value` is a district code or '', and onChange gets the new one. The state is not part of the value: a district
// already says which state it is in. Renders as separate fields, so the form's own layout places them.
const DistrictPicker = ({ id = 'districtCode', value, onChange, required = false, error, stateLabel = 'State', districtLabel = 'District' }) => {
  const { index, failed, retry } = useDistricts();
  // Only needed between choosing a state and choosing a district. It is forgotten once there is a district, so when
  // the page clears that district ("Clear all filters") both selects go back to empty.
  const [pendingState, setPendingState] = useState('');

  const stateId = `${id}-state`;
  const chosenState = index?.byCode.get(value)?.state ?? pendingState;
  // A list that did not load cannot be answered, so it must not stop the rest of the form from being sent.
  const mustAnswer = required && !failed;
  const unavailable = failed ? 'Not available' : 'Loading…';

  const onState = (e) => {
    setPendingState(Number(e.target.value) || '');
    if (value !== '') onChange('');
  };
  const onDistrict = (e) => {
    const code = Number(e.target.value) || '';
    setPendingState(code ? '' : chosenState);
    onChange(code);
  };

  return (
    <>
      <Inputs
        label={stateLabel}
        id={stateId}
        options={index?.states ?? []}
        placeholder={index ? 'Select state' : unavailable}
        value={chosenState}
        onChange={onState}
        required={mustAnswer}
      />
      <Inputs
        label={districtLabel}
        id={id}
        options={index?.byState.get(chosenState) ?? []}
        placeholder={!index ? unavailable : chosenState ? 'Select district' : 'Choose a state first'}
        value={value}
        onChange={onDistrict}
        required={mustAnswer}
        error={error}
      />
      {failed && (
        <div className={styles.failed}>
          <p role="alert">The list of districts did not load. You can still fill in the rest.</p>
          <Button
            small
            variant="secondary"
            onClick={() => {
              retry();
              // This button is about to disappear. Keep the keyboard focus on the field it was for.
              document.getElementById(stateId)?.focus();
            }}
          >
            Load districts again
          </Button>
        </div>
      )}
    </>
  );
};

export default DistrictPicker;
