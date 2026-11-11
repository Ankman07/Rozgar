import { useState } from 'react';
import Header from '../../layout/Header';
import Navbar from '../../layout/Navbar';
import { NAV_ITEMS, DASHBOARD_CONTENT } from '../../db/dashboardData';
import { currentUser } from '../../db/userData';
import Applicants from './Applicants';
import BrowseJobs from './BrowseJobs';
import JobPostings from './JobPostings';
import MyApplications from './MyApplications';
import Section from './Section';
import styles from './dashboard.module.css';

// Sections backed by the API. Every other section is still mock data rendered by <Section />.
const LIVE_SECTIONS = {
  'laborer:jobs': BrowseJobs,
  'laborer:applications': MyApplications,
  'contractor:jobs': JobPostings,
  'contractor:applications': Applicants,
};

const Dashboard = () => {
  const [role, setRole] = useState('laborer');
  const [section, setSection] = useState('profile');
  // TODO(phase-3): take identity from the logged-in user. Until then, who is acting is chosen with a select.
  const [actingAs, setActingAs] = useState({ laborer: '', contractor: '' });
  const LiveSection = LIVE_SECTIONS[`${role}:${section}`];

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
          {LiveSection ? (
            <LiveSection
              actingAsId={actingAs[role]}
              onActingAsChange={(id) => setActingAs((current) => ({ ...current, [role]: id }))}
            />
          ) : (
            <Section key={`${role}-${section}`} section={DASHBOARD_CONTENT[role][section]} />
          )}
        </div>
      </main>
    </div>
  );
};

export default Dashboard;
