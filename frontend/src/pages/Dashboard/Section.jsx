import { useState } from 'react';
import Button from '../../components/Button';
import Inputs from '../../components/Inputs';
import Table from '../../components/Table';
import styles from './dashboard.module.css';

const Actions = ({ actions = [], onAction }) =>
  actions.map((label) => (
    <Button key={label} onClick={() => onAction(label)}>
      {label}
    </Button>
  ));

const FormCard = ({ card, onAction }) => (
  <>
    <form
      className={styles.form}
      onSubmit={(e) => {
        e.preventDefault();
        onAction(card.submit);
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

const ListCard = ({ card, onAction }) => (
  <ul className={styles.plainList}>
    {card.items.map(({ text, actions }) => (
      <li key={text} className={styles.listItem}>
        <span>{text}</span>
        <span className={styles.actions}>
          <Actions actions={actions} onAction={onAction} />
        </span>
      </li>
    ))}
  </ul>
);

const TableCard = ({ card, onAction }) => (
  <Table
    columns={card.columns}
    rows={card.rows.map(({ cells, actions }) => ({
      cells,
      actions: actions && <Actions actions={actions} onAction={onAction} />,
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

function SampleCard({ card }) {
  const [notice, setNotice] = useState('');
  const Body = CARD_TYPES[card.type];
  return <section className={styles.card}>
    <h2>{card.title}</h2>
    <Body card={card} onAction={(label) => setNotice(`${label}: preview only. Nothing was saved or sent.`)} />
    {notice && <p role="status" className={styles.previewFeedback}>{notice}</p>}
  </section>;
}

const Section = ({ section }) => (
  <div>
    <p className={styles.previewLabel}>Sample workspace</p>
    <h1 className={styles.sectionTitle}>{section.title}</h1>
    <p className={styles.previewIntro}>Explore this section with sample data. It does not change your account or contact anyone.</p>
    {section.cards.map((card) => <SampleCard key={card.title} card={card} />)}
  </div>
);

export default Section;
