import styles from './inputs.module.css';

// Renders a labelled <input>, <select> (when `options` is given) or <textarea> (when `multiline` is set).
// `hint` is a short help line under the field; `error` is a validation message shown beside it.
const Inputs = ({ label, id, options, multiline = false, placeholder, hint, error, ...rest }) => {
  const shared = { id, name: id, 'aria-invalid': error ? true : undefined, ...rest };

  let field;
  if (options) {
    field = (
      <select {...shared}>
        <option value="">{placeholder ?? 'Select'}</option>
        {options.map(({ value, label: text }) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    );
  } else if (multiline) {
    field = <textarea placeholder={placeholder} {...shared} />;
  } else {
    field = <input placeholder={placeholder} {...shared} />;
  }

  return (
    <div className={styles.group}>
      <label htmlFor={id}>{label}</label>
      {field}
      {hint && <small className={styles.hint}>{hint}</small>}
      {error && (
        <small role="alert" className={styles.error}>
          {error}
        </small>
      )}
    </div>
  );
};

export default Inputs;
