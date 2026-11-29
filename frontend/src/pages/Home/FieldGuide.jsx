import { useState } from 'react';
import { Link } from 'react-router-dom';
import FieldIcon from '../../components/FieldIcon';
import styles from './fieldGuide.module.css';

const routes = [
  { role: 'For workers', title: 'Find your next job.', index: '01', tool: 'Folded rule', icon: 'worker', steps: [
    ['Search your trade', 'Look for a skill or a place. Anyone can browse the board.'],
    ['Compare the details', 'Check the job description, pay amount and pay period.'],
    ['Apply and follow up', 'Log in as a laborer to apply and see your application status.'],
  ] },
  { role: 'For contractors', title: 'Find your next hire.', index: '02', tool: 'Working drawing', icon: 'contractor', steps: [
    ['Open your workspace', 'Start with a contractor account or log in to an existing one.'],
    ['Publish the job', 'Set the trade, location, pay and skills your job calls for.'],
    ['Review applicants', 'See who applied, decide on applications and close the listing when filled.'],
  ] },
];

// Two small instrument engravings share the same drafting grid and line weight as the main plate.
function ToolStudy({ contractor }) {
  return <svg className={styles.study} viewBox="0 0 272 110" fill="none" aria-hidden="true" focusable="false">
    <g className={styles.grid} stroke="currentColor" strokeWidth=".6" opacity=".25">
      <path d="M4 90h263M4 19h263M24 8v91m220-91v91M19 16h11m-6-6v12m211 70h18m-9-7v12"/>
      <path d="M18 103h232m-232-3v6m232-6v6" strokeDasharray="3 3"/>
    </g>
    {contractor ? <g className={styles.drawing} stroke="currentColor" strokeLinejoin="round">
      <path className={styles.paper} d="m37 58 107-44 91 32-106 51z" />
      <path d="m54 60 91-36 68 24-86 39zm25-7 63 23m-38-34 63 23m-30-36 61 21m-93 1 32-13 28 10-32 14zM91 82l-9 4m-2-5 6 8m105-46 6 7" strokeWidth=".9"/>
      <path className={styles.brass} d="m49 59 97-40 8 3-94 41c-5 4-13 18-18 16-6-1-3-11 7-20Z"/>
      <path d="m149 23-94 40c-4 3-9 10-10 13m105-53-90 40" strokeWidth="1"/>
      <path d="m186 25 27 9m-23-14 1 9m16 .1 1 8m-13-10 9 3" strokeWidth=".8"/>
    </g> : <g className={styles.drawing} stroke="currentColor" strokeLinejoin="round">
      <path className={styles.shadow} d="m20 78 83-1 72-44 66 43" strokeWidth="9"/>
      <path className={styles.paper} d="m19 64 87 0 0 12-87 .5Zm78 2 74-47 8 10-74 47Zm76-46 70 42-7 11-69-44Z"/>
      <path className={styles.brass} d="m99 66 69-44 4 6-69 44z"/>
      <path d="M26 65v6m9-6v3m8-3v6m9-6v3m8-3v6m9-6v3m8-3v6m9-6v3m33-20 4 4m5-11 3 4m7-10 3 4m6-10 3 4m30-9-3 5m11 0-2 4m10 1-3 5m10-1-2 4m10 1-2 4" strokeWidth="1.1"/>
      <g className={styles.brass}><circle cx="103" cy="70" r="4"/><circle cx="173" cy="25" r="4"/></g>
      <circle cx="103" cy="70" r="1"/><circle cx="173" cy="25" r="1"/>
    </g>}
  </svg>;
}

export default function FieldGuide({ contractorEntry, contractorAction }) {
  const [index, setIndex] = useState(0);
  const guide = routes[index];
  return <div className={styles.desk}>
    <div className={styles.controls} role="group" aria-label="Choose a work guide">
      <p className={styles.instruction}>Choose your route</p>
      {routes.map((r, i) => <button type="button" key={r.index} className={styles.choice} aria-pressed={i === index} aria-controls="work-route-sheet" onClick={() => setIndex(i)}>
        <span className={styles.choiceNumber}>{r.index}</span>
        <span><span className={styles.choiceTitle}>{r.role}</span><span className={styles.choiceDescription}>{i ? 'I need skilled workers' : 'I’m looking for a job'}</span></span>
        <FieldIcon name="arrow" size={21}/>
      </button>)}
    </div>
    <div className={styles.sheet} id="work-route-sheet" aria-label={guide.role}>
      <div className={styles.sheetRule}><span>FIELD SHEET · {guide.index}</span><span>{guide.role}</span></div>
      <div className={styles.sheetContent} key={guide.index}>
        <div className={styles.sheetIntro}><h3>{guide.title}</h3><ToolStudy contractor={index === 1}/></div>
        <ol className={styles.steps}>
          {guide.steps.map(([verb, more], i) => <li key={verb}><span className={styles.stepNumber} aria-hidden="true">{String(i + 1).padStart(2, '0')}</span><span><strong>{verb}</strong><span className={styles.explainer}>{more}</span></span></li>)}
        </ol>
        <Link className={styles.action} to={index === 1 ? contractorEntry : '/jobs'}>{index === 1 ? contractorAction : 'Explore jobs'}<FieldIcon name="arrow" size={17}/></Link>
      </div>
    </div>
  </div>;
}
