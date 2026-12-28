// End-to-end through the React router and HTTP client, entirely within jsdom.
// Each scenario owns its synthetic API; no real identity, service or database is touched.
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { beforeAll, expect, it, vi } from 'vitest';
import App from '../App';
import { AuthProvider } from '../auth/AuthContext';
import { loadDistricts } from '../utils/hooks/useDistricts';

beforeAll(loadDistricts);

vi.mock('../components/TurnstileWidget', async () => {
  const React = await import('react');
  return {
    default: React.forwardRef(function Verification({ onToken }, ref) {
      React.useImperativeHandle(ref, () => ({ reset() {} }));
      return (
        <button type="button" onClick={() => onToken('synthetic-proof')}>
          Finish fixture check
        </button>
      );
    }),
  };
});

const company = { companyName: 'Fixture Foundry' };
const post = {
  _id: 'job-1',
  title: 'Fixture welder',
  description: 'Local fixture only',
  location: 'Pune',
  skills: ['welding'],
  pay: { min: 500, max: 850, period: 'day' },
  status: 'open',
  postedBy: company,
};
const application = {
  _id: 'app-1',
  job: post,
  status: 'pending',
  laborer: { name: 'Fixture Worker', currentLocation: 'Pune' },
};
const pageOf = (data, page = 1, totalPages = 1, total = data.length) => ({ data, page, limit: 10, total, totalPages });
const json = (body, status = 200) =>
  new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
const button = (name) => screen.getByRole('button', { name });
const press = (name) => fireEvent.click(button(name));
const write = (field, value) => fireEvent.change(document.getElementById(field), { target: { value } });
// Official codes: state 27 is Maharashtra; district 490 is Pune and 484 is Nagpur.
const chooseDistrict = (field, state, district) => {
  write(field + '-state', state);
  write(field, district);
};
function RouterProbe() {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <output data-testid="url">{pathname + search}</output>
      <button onClick={() => navigate(-1)}>Browser back fixture</button>
    </>
  );
}

function open(role, at, api) {
  const events = [];
  if (role) window.localStorage.setItem('rozgar.token', 'fixture-session');
  vi.stubGlobal('fetch', async (input, init = {}) => {
    const url = new URL(input, 'http://fixture.invalid');
    if (url.origin !== 'http://fixture.invalid') throw new Error('Unexpected external URL in fixture');
    const event = {
      method: init.method || 'GET',
      path: url.pathname,
      query: url.searchParams,
      body: init.body ? JSON.parse(init.body) : undefined,
      loggedIn: init.headers?.Authorization === 'Bearer fixture-session',
    };
    events.push(event);
    if (role && event.path === '/api/auth/me') {
      return json({
        user: { id: 'u', email: role + '@example.invalid', role, profile: role + '-profile' },
        profile: role === 'laborer' ? application.laborer : company,
      });
    }
    const response = api(event);
    if (!response) throw new Error('Unexpected local fixture route: ' + event.method + ' ' + event.path);
    return response;
  });
  render(
    <MemoryRouter initialEntries={[at]}>
      <AuthProvider>
        <App />
        <RouterProbe />
      </AuthProvider>
    </MemoryRouter>,
  );
  return events;
}

it('contractor: validates paired pay, creates, closes/reopens, and confirms deletion of an own listing', async () => {
  let created,
    status = 'open';
  const events = open('contractor', '/dashboard', (e) => {
    if (e.path === '/api/contractors/contractor-profile/jobs')
      return json(pageOf(created ? [{ ...created, status }] : []));
    if (e.path === '/api/jobs' && e.method === 'POST') {
      created = { ...post, ...e.body };
      return json(created, 201);
    }
    if (e.path === '/api/jobs/job-1' && e.method === 'PATCH') {
      status = e.body.status;
      return json({ ...created, status });
    }
    if (e.path === '/api/jobs/job-1' && e.method === 'DELETE') {
      created = null;
      return json(null, 204);
    }
  });
  fireEvent.click(await screen.findByRole('button', { name: /Job Posting/i }));
  await screen.findByText(/no jobs posted/i);
  const load = events.find((e) => e.path.endsWith('/contractor-profile/jobs'));
  expect(Object.fromEntries(load.query)).toMatchObject({ status: 'all', page: '1', limit: '10' });
  write('title', 'Fixture welder');
  write('description', 'Local fixture only');
  chooseDistrict('districtCode', '27', '490');
  write('location', 'Hinjewadi');
  write('skills', 'welding, steel');
  write('payMin', '500');
  press(/Post Job/i);
  expect(await screen.findByText(/Enter both a minimum and a maximum/i)).toBeInTheDocument();
  expect(events.filter((e) => e.method === 'POST')).toHaveLength(0);
  write('payMax', '850');
  write('payPeriod', 'day');
  press(/Post Job/i);
  await screen.findByText('Job posted');
  const listings = screen.getByRole('heading', { name: /Your Job Listings/i }).parentElement;
  await within(listings).findByText('Fixture welder');
  expect(listings).toHaveTextContent('Hinjewadi, Pune, Maharashtra');
  expect(events.find((e) => e.method === 'POST')).toMatchObject({
    loggedIn: true,
    body: {
      title: 'Fixture welder',
      description: 'Local fixture only',
      skills: ['welding', 'steel'],
      districtCode: 490,
      location: 'Hinjewadi',
      pay: { min: 500, max: 850, period: 'day' },
    },
  });
  press(/^close$/i);
  fireEvent.click(await screen.findByRole('button', { name: /reopen/i }));
  await screen.findByRole('button', { name: /^close$/i });
  expect(events.filter((e) => e.method === 'PATCH').map((e) => e.body)).toEqual([
    { status: 'closed' },
    { status: 'open' },
  ]);
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
  press(/^delete$/i);
  expect(events.filter((e) => e.method === 'DELETE')).toHaveLength(0);
  press(/^delete$/i);
  await screen.findByText(/no jobs posted/i);
  expect(confirm).toHaveBeenCalledTimes(2);
});

it('contractor: prevents double posting and keeps a confirmed write separate from a failed refresh', async () => {
  let respondToPost;
  let reads = 0;
  const events = open('contractor', '/dashboard?section=jobs', (e) => {
    if (e.path === '/api/contractors/contractor-profile/jobs') {
      reads += 1;
      if (reads === 2) return json({ error: 'Temporary read failure' }, 503);
      return json(pageOf(reads === 1 ? [] : [post]));
    }
    if (e.path === '/api/jobs' && e.method === 'POST') {
      return new Promise((resolve) => { respondToPost = () => resolve(json(post, 201)); });
    }
  });
  await screen.findByText(/no jobs posted/i);
  write('title', 'Fixture welder');
  write('description', 'Local fixture only');
  chooseDistrict('districtCode', '27', '490');
  const submit = button('Post Job');
  const form = submit.form;
  fireEvent.submit(form);
  // Dispatch submit directly to exercise the guard in addition to the disabled button.
  fireEvent.submit(form);
  expect(button('Posting…')).toBeDisabled();
  expect(screen.getByLabelText(/Job Title/)).toHaveValue('Fixture welder');
  expect(events.filter((e) => e.method === 'POST')).toHaveLength(1);
  respondToPost();
  expect(await screen.findByText('Job posted')).toBeInTheDocument();
  expect(screen.getByLabelText(/Job Title/)).toHaveValue('');
  const refresh = await screen.findByRole('button', { name: 'Refresh listings' });
  expect(screen.queryByText(/no jobs posted/i)).not.toBeInTheDocument();
  fireEvent.click(refresh);
  const listings = screen.getByRole('heading', { name: /Your Job Listings/i }).parentElement;
  await within(listings).findByText('Fixture welder');
  expect(reads).toBe(3);
  expect(events.filter((e) => e.method === 'POST')).toHaveLength(1);
});

it('contractor: retains the draft and shows field errors if the write is rejected', async () => {
  let reads = 0;
  open('contractor', '/dashboard?section=jobs', (e) => {
    if (e.path === '/api/contractors/contractor-profile/jobs') {
      reads += 1;
      return json(pageOf([]));
    }
    if (e.path === '/api/jobs' && e.method === 'POST') {
      return json({ error: 'Invalid', details: [{ field: 'title', message: 'Title is too short' }] }, 400);
    }
  });
  await screen.findByText(/no jobs posted/i);
  write('title', 'A');
  write('description', 'Local fixture only');
  chooseDistrict('districtCode', '27', '490');
  press('Post Job');
  expect(await screen.findByRole('alert')).toHaveTextContent('Title is too short');
  expect(screen.getByLabelText(/Job Title/)).toHaveValue('A');
  expect(button('Post Job')).toBeEnabled();
  expect(screen.queryByText('Job posted')).not.toBeInTheDocument();
  expect(reads).toBe(1);
});

it('contractor: reads applicants from the owned job and sends accept and reject decisions with the application id', async () => {
  const events = open('contractor', '/dashboard', (e) => {
    if (e.path === '/api/contractors/contractor-profile/jobs') return json(pageOf([post]));
    if (e.path === '/api/jobs/job-1/applications') return json([application]);
    if (e.path === '/api/applications/app-1' && e.method === 'PATCH')
      return json({ ...application, status: e.body.status });
  });
  fireEvent.click(await screen.findByRole('button', { name: /Application Management/i }));
  await screen.findByText('Fixture Worker');
  press(/^accept$/i);
  await screen.findByText(/\[accepted\]/);
  press(/^reject$/i);
  await screen.findByText(/\[rejected\]/);
  expect(events.filter((e) => e.method === 'PATCH').map((e) => [e.loggedIn, e.body.status])).toEqual([
    [true, 'accepted'],
    [true, 'rejected'],
  ]);
});

it('laborer: confirms each job independently, explains a prior application, and reads their application status', async () => {
  const otherPost = { ...post, _id: 'job-2', title: 'Fixture mason' };
  let respondToApplication;
  const events = open('laborer', '/dashboard', (e) => {
    if (e.path === '/api/jobs' && e.method === 'GET') return json(pageOf([post, otherPost]));
    if (e.path === '/api/jobs/job-1/applications' && e.method === 'POST') {
      return new Promise((resolve) => { respondToApplication = () => resolve(json(application, 201)); });
    }
    if (e.path === '/api/jobs/job-2/applications' && e.method === 'POST')
      return json({ error: 'Duplicate application' }, 409);
    if (e.path === '/api/laborers/laborer-profile/applications') return json([application]);
  });
  fireEvent.click(await screen.findByRole('button', { name: /Browse Jobs/i }));
  const welder = within((await screen.findByText('Fixture welder')).closest('li'));
  const mason = within(screen.getByText('Fixture mason').closest('li'));
  fireEvent.click(welder.getByRole('button', { name: 'Apply' }));
  const pending = welder.getByRole('button', { name: /Applying/ });
  expect(pending).toBeDisabled();
  expect(pending.querySelector('svg')).toBeNull();
  fireEvent.click(pending);
  expect(mason.getByRole('button', { name: 'Apply' })).toBeEnabled();
  respondToApplication();
  expect(await welder.findByRole('button', { name: 'Applied' })).toBeDisabled();
  expect(welder.getByRole('button', { name: 'Applied' }).querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  expect(welder.getByRole('status')).toHaveTextContent(/Applied to .*Fixture welder/i);
  fireEvent.click(welder.getByRole('button', { name: 'Applied' }));
  fireEvent.click(mason.getByRole('button', { name: 'Apply' }));
  expect(await mason.findByRole('button', { name: 'Applied' })).toBeDisabled();
  expect(mason.getByRole('button', { name: 'Applied' }).querySelector('svg')).toBeNull();
  expect(mason.getByRole('status')).toHaveTextContent(/already applied to .*Fixture mason/i);
  press(/Applications/i);
  await screen.findByText('pending');
  expect(screen.getByText('Fixture welder')).toBeInTheDocument();
  expect(events.filter((e) => e.method === 'POST').map((e) => [e.loggedIn, e.body])).toEqual([
    [true, {}],
    [true, {}],
  ]);
});

it('laborer: preserves retry after a failed application without claiming success', async () => {
  let writes = 0;
  open('laborer', '/dashboard?section=browse', (e) => {
    if (e.path === '/api/jobs' && e.method === 'GET') return json(pageOf([post]));
    if (e.path === '/api/jobs/job-1/applications' && e.method === 'POST') {
      writes += 1;
      return writes === 1 ? json({ error: 'Please try again' }, 503) : json(application, 201);
    }
  });
  const listing = within((await screen.findByText('Fixture welder')).closest('li'));
  fireEvent.click(listing.getByRole('button', { name: 'Apply' }));
  expect(await listing.findByText('Please try again')).toBeInTheDocument();
  expect(listing.getByRole('button', { name: 'Apply' })).toBeEnabled();
  fireEvent.click(listing.getByRole('button', { name: 'Apply' }));
  expect(await listing.findByRole('button', { name: 'Applied' })).toBeDisabled();
  expect(writes).toBe(2);
});

it('public search: preserves repeated skills, filters with no login, pagination history and first-page reset', async () => {
  const events = open(null, '/jobs?q=welder&skill=steel&skill=welding&period=day', (e) => {
    if (e.path === '/api/jobs')
      return json(
        pageOf([{ ...post, title: 'Fixture page ' + (e.query.get('page') || 1) }], +(e.query.get('page') || 1), 2, 11),
      );
  });
  await screen.findByText('Fixture page 1');
  expect(screen.getByRole('link', { name: /Log in to apply/i })).toHaveAttribute('href', '/login');
  expect(events[0].query.getAll('skill')).toEqual(['steel', 'welding']);
  expect(events[0].loggedIn).toBe(false);
  press(/^next$/i);
  await screen.findByText('Fixture page 2');
  press(/Browser back fixture/);
  await screen.findByText('Fixture page 1');
  press(/^next$/i);
  await screen.findByText('Fixture page 2');
  chooseDistrict('district', '27', '484');
  await screen.findByText('Fixture page 1');
  const filters = new URLSearchParams(screen.getByTestId('url').textContent.split('?')[1]);
  expect(filters.getAll('skill')).toEqual(['steel', 'welding']);
  expect(filters.get('district')).toBe('484');
  expect(filters.get('nearby')).toBe('true');
  expect(filters.has('page')).toBe(false);
  // What the URL says is what the API is asked for.
  expect(Object.fromEntries(events.at(-1).query)).toMatchObject({ q: 'welder', district: '484', nearby: 'true' });
});

it('contractor signup: uses two steps, preserves back navigation, and submits exactly the contractor profile after verification', async () => {
  let registered = false;
  const events = open(null, '/signup', (e) => {
    if (e.method === 'POST' && e.path === '/api/auth/register') {
      registered = true;
      return json({ token: 'fixture-session' }, 201);
    }
    if (registered && e.path === '/api/auth/me')
      return json({
        user: { id: 'u', role: 'contractor', profile: 'contractor-profile', email: 'contractor@example.invalid' },
        profile: company,
      });
  });
  press(/^Contractor$/i);
  for (const [field, value] of Object.entries({
    email: 'contractor@example.invalid',
    password: 'fixture-only-data',
    companyName: 'Fixture Foundry',
    businessType: 'Workshop',
    contactDetails: '0000000000',
    pan: 'ABCDE1234F',
  }))
    write(field, value);
  expect(screen.queryByText('Finish fixture check')).not.toBeInTheDocument();
  press(/^Next$/i);
  chooseDistrict('districtCode', '27', '490');
  write('operationalLocation', 'Hinjewadi');
  press(/^Previous$/i);
  expect(document.getElementById('companyName')).toHaveValue('Fixture Foundry');
  press(/^Next$/i);
  expect(document.getElementById('districtCode')).toHaveValue('490');
  expect(document.getElementById('operationalLocation')).toHaveValue('Hinjewadi');
  expect(button(/^Submit$/i)).toBeDisabled();
  press(/Finish fixture check/i);
  press(/^Submit$/i);
  await waitFor(() => expect(screen.getByTestId('url')).toHaveTextContent('/dashboard'));
  const req = events.find((e) => e.path === '/api/auth/register');
  expect(req.body).toMatchObject({
    role: 'contractor',
    turnstileToken: 'synthetic-proof',
    profile: { companyName: 'Fixture Foundry', districtCode: 490, operationalLocation: 'Hinjewadi' },
  });
  expect(Object.keys(req.body.profile).sort()).toEqual([
    'businessType',
    'companyName',
    'contactDetails',
    'districtCode',
    'jobPosting',
    'operationalLocation',
    'pan',
  ]);
});

it.each([
  ['contractor', '/api/contractors/contractor-profile', 'Fixture Foundry'],
  ['laborer', '/api/laborers/laborer-profile', 'Fixture Worker'],
])('%s account: asks once for a missing district, saves only that, and keeps the rest of the profile', async (role, path, name) => {
  let writes = 0;
  const events = open(role, '/dashboard', (e) => {
    if (e.path === path && e.method === 'PATCH') {
      writes += 1;
      return writes === 1 ? json({ error: 'Please try again' }, 503) : json({ ...e.body, updatedAt: 'now' });
    }
    if (e.path === '/api/contractors/contractor-profile/jobs') return json(pageOf([]));
  });
  expect(await screen.findByRole('heading', { name: 'Add your district' })).toBeInTheDocument();
  chooseDistrict('districtCode', '27', '490');
  press('Save district');
  expect(await screen.findByRole('alert')).toHaveTextContent('Please try again');
  expect(document.getElementById('districtCode')).toHaveValue('490');

  press('Save district');
  expect(await screen.findByText('District saved.')).toHaveAttribute('role', 'status');
  expect(screen.queryByRole('heading', { name: 'Add your district' })).not.toBeInTheDocument();
  const record = screen.getByRole('region', { name: 'Account details' });
  expect(record).toHaveTextContent('Pune, Maharashtra');
  expect(record).toHaveTextContent(name);
  expect(screen.getByRole('heading', { name: 'Account details' })).toHaveFocus();
  expect(events.filter((e) => e.method === 'PATCH').map((e) => [e.path, e.loggedIn, e.body])).toEqual([
    [path, true, { districtCode: 490 }],
    [path, true, { districtCode: 490 }],
  ]);

  if (role === 'contractor') {
    fireEvent.click(screen.getByRole('button', { name: /Job Posting/i }));
    await screen.findByText(/no jobs posted/i);
    expect(document.getElementById('districtCode')).toHaveValue('490'); // the new listing starts from it
  }
});

it('notifications: authenticated demo can clear and simulate an alert without sending an external request', async () => {
  const events = open('laborer', '/notifications', () => undefined);
  fireEvent.click(await screen.findByRole('button', { name: /Clear All/i }));
  write('type', 'email');
  write('recipient', 'fixture@example.invalid');
  write('message', 'Fixture local notice');
  press(/Send Alert/i);
  await screen.findByText(/email alert sent to fixture@example.invalid/i, {}, { timeout: 3500 });
  expect(events.map((e) => e.path)).toEqual(['/api/auth/me']);
});

// New pathways should deliver the action their visible labels promise, not just
// an HTTP 200 from the app shell. This is particularly important across roles.
it('home: a guest can browse unfiltered jobs without registration or an authorization header', async () => {
  const events = open(null, '/', (e) => e.path === '/api/jobs' && json(pageOf([post])));
  fireEvent.click(screen.getByRole('link', { name: /^find work$/i }));
  await screen.findByText('Fixture welder');
  const request = events.find((e) => e.path === '/api/jobs');
  expect(request.query.toString()).toBe('');
  expect(request.loggedIn).toBe(false);
});

it('home: a guest who chooses to post a job starts on the contractor form', async () => {
  open(null, '/', () => undefined);
  fireEvent.click(screen.getAllByRole('link', { name: /^post a job$/i })[0]);
  expect(await screen.findByLabelText(/Company Name/i)).toBeInTheDocument();
  expect(screen.getByTestId('url')).toHaveTextContent('/signup?role=contractor');
});

it('home: an existing contractor who chooses to post sees the listing form, not the default profile', async () => {
  const events = open(
    'contractor',
    '/',
    (e) => e.path === '/api/contractors/contractor-profile/jobs' && json(pageOf([])),
  );
  await waitFor(() =>
    expect(screen.getAllByRole('link', { name: /^post a job$/i })[0]).toHaveAttribute(
      'href',
      '/dashboard?section=jobs',
    ),
  );
  fireEvent.click(screen.getAllByRole('link', { name: /^post a job$/i })[0]);
  expect(await screen.findByLabelText(/Job Title/i)).toBeInTheDocument();
  await waitFor(() => expect(events.some((e) => e.path.endsWith('/contractor-profile/jobs') && e.loggedIn)).toBe(true));
});

it.each([
  ['laborer', /my dashboard/i, '/dashboard'],
  ['admin', /open admin panel/i, '/admin'],
])('home: %s sees a valid role destination instead of a misleading hiring action', async (role, label, target) => {
  open(role, '/', () => undefined);
  await waitFor(() => expect(screen.getAllByRole('link', { name: label })[0]).toHaveAttribute('href', target));
  expect(screen.queryAllByRole('link', { name: /^post a job$/i })).toHaveLength(0);
});
