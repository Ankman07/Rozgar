import Button from '../../components/Button';
import Inputs from '../../components/Inputs';
import Table from '../../components/Table';
import styles from './dashboard.module.css';

// Placeholder handlers: nothing is persisted yet.
const onAction = (label) => alert(`Action performed: ${label}`);

const Actions = ({ actions = [] }) =>
  actions.map((label) => (
    <Button key={label} onClick={() => onAction(label)}>
      {label}
    </Button>
  ));

const FormCard = ({ card }) => (
  <>
    <form
      className={styles.form}
      onSubmit={(e) => {
        e.preventDefault();
        alert('Form submitted successfully!');
      }}
    >
      {card.fields.map(({ id, label, ...props }) => (
        <Inputs key={id} id={id} label={label} {...props} />
      ))}
      <div>
        <Button type="submit">{card.submit}</Button>
      </div>
    </form>
    {card.list && (
      <ul className={styles.plainList}>
        {card.list.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    )}
  </>
);

const ListCard = ({ card }) => (
  <ul className={styles.plainList}>
    {card.items.map(({ text, actions }) => (
      <li key={text} className={styles.listItem}>
        <span>{text}</span>
        <span className={styles.actions}>
          <Actions actions={actions} />
        </span>
      </li>
    ))}
  </ul>
);

const TableCard = ({ card }) => (
  <Table
    columns={card.columns}
    rows={card.rows.map(({ cells, actions }) => ({
      cells,
      actions: actions && <Actions actions={actions} />,
    }))}
  />
);

const NotificationsCard = ({ card }) =>
  card.items.map((text) => (
    <div key={text} className={styles.notification}>
      {text}
    </div>
  ));

const TextCard = ({ card }) => card.lines.map((line) => <p key={line}>{line}</p>);

const CARD_TYPES = {
  form: FormCard,
  list: ListCard,
  table: TableCard,
  notifications: NotificationsCard,
  text: TextCard,
};

const Section = ({ section }) => (
  <div>
    <h2 className={styles.sectionTitle}>{section.title}</h2>
    {section.cards.map((card) => {
      const Body = CARD_TYPES[card.type];
      return (
        <div key={card.title} className={styles.card}>
          <h3>{card.title}</h3>
          <Body card={card} />
        </div>
      );
    })}
  </div>
);

export default Section;
