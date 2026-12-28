import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import Header from '../../layout/Header';
import Navbar from '../../layout/Navbar';
import { NAV_ITEMS, DASHBOARD_CONTENT } from '../../db/dashboardData';
import Applicants from './Applicants';
import BrowseJobs from './BrowseJobs';
import JobPostings from './JobPostings';
import MyApplications from './MyApplications';
import Section from './Section';
import AccountSheet from './AccountSheet';
import styles from './dashboard.module.css';

// Sections backed by the API. Every other section is still mock data rendered by <Section />.
const LIVE_SECTIONS = {
  'laborer:jobs': BrowseJobs,
  'laborer:applications': MyApplications,
  'contractor:jobs': JobPostings,
  'contractor:applications': Applicants,
};

// The dashboard for the logged-in user. The role comes from the login (ProtectedRoute lets only laborers
// and contractors in), so there is no switching between roles.
const Dashboard = () => {
  const { user, profile, updateProfile } = useAuth();
  const { role } = user;
  const [searchParams] = useSearchParams();
  const [section, setSection] = useState(() => {
    // These two links only open a section already available in that role’s navigation.
    // Neither a URL parameter nor a CTA supplies a role or bypasses ProtectedRoute.
    const target = searchParams.get('section');
    return (role === 'contractor' && target === 'jobs') || (role === 'laborer' && target === 'browse')
      ? 'jobs'
      : 'profile';
  });
  const LiveSection = LIVE_SECTIONS[`${role}:${section}`];
  const displayName = profile?.name ?? profile?.companyName ?? user.email;

  return (
    <div className={styles.root}>
      <Navbar
        title={role === 'contractor' ? 'Contractor workspace' : 'Worker workspace'}
        items={NAV_ITEMS.map(({ key, ...labels }) => ({ key, label: labels[role] }))}
        active={section}
        onSelect={setSection}
      />
      <main className={styles.main}>
        <Header userName={displayName} onNotifications={() => setSection('notifications')} />
        <div className={styles.content}>
          {/* key remounts the section so uncontrolled form fields reset when navigating */}
          {section === 'profile' ? (
            <AccountSheet user={user} profile={profile} onSaveProfile={updateProfile} onJobs={() => setSection('jobs')} />
          ) : LiveSection ? (
            <LiveSection />
          ) : (
            <Section key={`${role}-${section}`} section={DASHBOARD_CONTENT[role][section]} />
          )}
        </div>
      </main>
    </div>
  );
};

export default Dashboard;
