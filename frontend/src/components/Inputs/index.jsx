import styles from './inputs.module.css';

// Renders a labelled <input>, <select> (when `options` is given) or <textarea> (when `multiline` is set).
const Inputs = ({ label, id, options, multiline = false, placeholder, ...rest }) => {
  let field;
  if (options) {
    field = (
      <select id={id} name={id} {...rest}>
        <option value="">{placeholder ?? 'Select'}</option>
        {options.map(({ value, label: text }) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    );
  } else if (multiline) {
    field = <textarea id={id} name={id} placeholder={placeholder} {...rest} />;
  } else {
    field = <input id={id} name={id} placeholder={placeholder} {...rest} />;
  }

  return (
    <div className={styles.group}>
      <label htmlFor={id}>{label}</label>
      {field}
    </div>
  );
};

export default Inputs;
