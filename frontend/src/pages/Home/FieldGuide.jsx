import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import styles from './fieldGuide.module.css';

const routes = [
  { role: 'For workers', title: 'Find your next job.', steps: [
    ['Search your trade', 'Look for a skill or a place. Anyone can browse the board.'],
    ['Compare the details', 'Check the job description, pay amount and pay period.'],
    ['Apply and follow up', 'Log in as a laborer to apply and see your application status.'],
  ] },
  { role: 'For contractors', title: 'Find your next hire.', steps: [
    ['Open your workspace', 'Start with a contractor account or log in to an existing one.'],
    ['Publish the job', 'Set the trade, location, pay and skills your job calls for.'],
    ['Review applicants', 'See who applied, decide on applications and close the listing when filled.'],
  ] },
];

export default function FieldGuide({ contractorEntry, contractorAction }) {
  const [index, setIndex] = useState(0);
  const guide = routes[index];
  return <div className={styles.desk}>
    <div className={styles.controls} role="group" aria-label="Choose a work guide">
      {routes.map((r, i) => <button type="button" key={r.role} className={styles.choice} aria-pressed={i === index}
        aria-controls="work-route-sheet" onClick={() => setIndex(i)}>
        {r.role}
        <ArrowRight size={21} />
      </button>)}
    </div>
    <div id="work-route-sheet" aria-label={guide.role} aria-live="polite">
      <div key={guide.role}>
        <div className={styles.sheetIntro}><h3>{guide.title}</h3></div>
        <ol className={styles.steps}>
          {guide.steps.map(([verb, more], i) => <li key={verb}>
            <span className={styles.stepNumber} aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
            <span><strong>{verb}</strong><span className={styles.explainer}>{more}</span></span>
          </li>)}
        </ol>
        <Link className={styles.action} to={index === 1 ? contractorEntry : '/jobs'}>
          {index === 1 ? contractorAction : 'Explore jobs'}<ArrowRight size={17}/>
        </Link>
      </div>
    </div>
  </div>;
}
