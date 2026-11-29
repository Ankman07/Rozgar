import { useState } from 'react';
import Button from '../../components/Button';
import Table from '../../components/Table';
import Navbar from '../../layout/Navbar';
import { ADMIN_NAV, USERS, APPROVALS, COMPLAINTS, CHARTS } from '../../db/adminData';
import LineChart from './LineChart';
import styles from './admin.module.css';

// Placeholder: nothing is sent to the backend yet.
const onAction = (label) => alert(`Action: ${label} - This would trigger the corresponding backend action.`);

const toRows = ({ rows }) =>
  rows.map(({ cells, actions }) => ({
    cells,
    actions: actions.map(({ label, variant }) => (
      <Button key={label} small variant={variant} onClick={() => onAction(label)}>
        {label}
      </Button>
    )),
  }));

const SECTIONS = {
  users: { title: 'User Management', render: () => <Table columns={USERS.columns} rows={toRows(USERS)} /> },
  approvals: {
    title: 'Job and Training Post Approvals',
    render: () => <Table columns={APPROVALS.columns} rows={toRows(APPROVALS)} />,
  },
  analytics: {
    title: 'Reporting and Analytics',
    render: () => CHARTS.map((chart) => <LineChart key={chart.title} {...chart} />),
  },
  complaints: {
    title: 'Complaint Resolution',
    render: () => <Table columns={COMPLAINTS.columns} rows={toRows(COMPLAINTS)} />,
  },
};

const Admin = () => {
  const [section, setSection] = useState('users');
  const { title, render } = SECTIONS[section];

  return (
    <div className={styles.root}>
      <Navbar title="Admin Panel" items={ADMIN_NAV} active={section} onSelect={setSection} />
      <main className={styles.main}>
        <header className={styles.header}>
          <p className={styles.eyebrow}>Operations desk</p>
          <h1>Rozgar Administration</h1>
        </header>
        <section className={styles.card}>
          <h2>{title}</h2>
          {render()}
        </section>
      </main>
    </div>
  );
};

export default Admin;
