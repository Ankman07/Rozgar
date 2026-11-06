import { useState } from 'react';
import Header from '../../layout/Header';
import Navbar from '../../layout/Navbar';
import { NAV_ITEMS, DASHBOARD_CONTENT } from '../../db/dashboardData';
import { currentUser } from '../../db/userData';
import JobPostings from './JobPostings';
import Section from './Section';
import styles from './dashboard.module.css';

const Dashboard = () => {
  const [role, setRole] = useState('laborer');
  const [section, setSection] = useState('profile');

  const otherRole = role === 'laborer' ? 'contractor' : 'laborer';
  const label = otherRole.charAt(0).toUpperCase() + otherRole.slice(1);

  const switchRole = () => {
    setRole(otherRole);
    setSection('profile');
  };

  return (
    <div className={styles.root}>
      <Navbar
        items={NAV_ITEMS.map(({ key, icon, ...labels }) => ({ key, icon, label: labels[role] }))}
        active={section}
        onSelect={setSection}
      />
      <main className={styles.main}>
        <Header
          userName={currentUser.name}
          switchLabel={`Switch to ${label} Dashboard`}
          onNotifications={() => setSection('notifications')}
          onSwitch={switchRole}
        />
        <div className={styles.content}>
          {/* key remounts the section so uncontrolled form fields reset when navigating */}
          {role === 'contractor' && section === 'jobs' ? (
            <JobPostings />
          ) : (
            <Section key={`${role}-${section}`} section={DASHBOARD_CONTENT[role][section]} />
          )}
        </div>
      </main>
    </div>
  );
};

export default Dashboard;
