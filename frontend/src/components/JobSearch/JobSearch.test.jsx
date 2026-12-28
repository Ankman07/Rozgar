import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadDistricts } from '../../utils/hooks/useDistricts';
import JobSearch from './index';

// The API module is replaced by a fake whose answers the test controls one at a time. Like a real fetch, a request
// whose AbortSignal has fired fails with an AbortError, whatever the server would have said.
const api = vi.hoisted(() => ({ requests: [] }));
vi.mock('../../services/api', () => ({
  jobs: {
    search: (params, { signal } = {}) =>
      new Promise((resolve, reject) => {
        const request = { params, signal, resolve: null, reject: null };
        request.resolve = (data) => (signal?.aborted ? reject(Object.assign(new Error('aborted'), { name: 'AbortError' })) : resolve(data));
        request.reject = reject;
        signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
        api.requests.push(request);
      }),
  },
}));

const page = (...titles) => ({
  data: titles.map((title, i) => ({ _id: `${title}-${i}`, title, description: `${title} description`, location: 'Pune', skills: [], postedBy: { companyName: 'Acme' } })),
  page: 1,
  limit: 20,
  total: titles.length,
  totalPages: 1,
});

const setup = (url = '/jobs') => {
  // delay: null makes user-event act at once, without waiting on any timer between keystrokes. With fake timers
  // that is what keeps typing from moving the clock: the debounce can only fire when this test advances it.
  const user = userEvent.setup({ delay: null });
  render(
    <MemoryRouter initialEntries={[url]}>
      <JobSearch />
      <Address />
    </MemoryRouter>
  );
  return user;
};
// The address bar, and the browser's back button.
const Address = () => {
  const navigate = useNavigate();
  return <button onClick={() => navigate(-1)}>back from {useLocation().search}</button>;
};
const address = () => new URLSearchParams(screen.getByText(/^back from/).textContent.replace('back from ', ''));
const stateSelect = () => screen.getByLabelText('State:');
const districtSelect = () => screen.getByLabelText('District:');
const nearbyBox = () => screen.getByRole('checkbox', { name: 'Include nearby districts' });

// The list is loaded before any test, so that no test depends on when it arrives (DistrictPicker's tests cover that).
beforeAll(loadDistricts);

beforeEach(() => {
  api.requests.length = 0;
  // The clock is moved ONLY by hand (settle below, and user-event's own zero-delay steps). If it also ran in real
  // time, a slow machine could let typing "take" more than 300 ms of fake time and fire the debounce early: a flaky test.
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

const settle = (ms) => act(async () => vi.advanceTimersByTime(ms));

describe('JobSearch', () => {
  it('labels published job facts and never invents missing pay, location or skills', async () => {
    setup();
    const result = page('Site electrician', 'First-year apprentice');
    Object.assign(result.data[0], {
      pay: { min: 850, max: 1050, period: 'day' },
      skills: ['Wiring', 'Control panel maintenance'],
    });
    delete result.data[1].location;
    await act(async () => api.requests[0].resolve(result));

    const paid = screen.getByText('Site electrician').closest('li');
    const facts = within(paid);
    expect(facts.getByText('Pay').tagName).toBe('DT');
    expect(facts.getByText('850-1050 per day').tagName).toBe('DD');
    expect(facts.getByText('Location').tagName).toBe('DT');
    expect(facts.getByText('Pune').tagName).toBe('DD');
    expect(within(facts.getByRole('list', { name: 'Skills' })).getAllByRole('listitem')).toHaveLength(2);
    expect(facts.getByText('Control panel maintenance')).toBeInTheDocument();

    const noFacts = within(screen.getByText('First-year apprentice').closest('li'));
    expect(noFacts.queryByText('Pay')).not.toBeInTheDocument();
    expect(noFacts.queryByText('Location')).not.toBeInTheDocument();
    expect(noFacts.queryByRole('list', { name: 'Skills' })).not.toBeInTheDocument();
  });

  it('a trade shortcut keeps the district and a skill still being typed, and sends one new search', async () => {
    const user = setup('/jobs?page=3&district=484&nearby=true');
    await act(async () => api.requests[0].resolve(page()));
    await user.type(screen.getByLabelText(/^Skills/), 'steel fixing');
    await user.click(screen.getByRole('button', { name: 'Welding' }));
    expect(api.requests).toHaveLength(2);
    expect(api.requests.at(-1).params).toMatchObject({ q: 'welder', skill: ['steel fixing'], district: '484', nearby: 'true', page: null });
    await settle(400);
    expect(api.requests).toHaveLength(2);
  });

  it('edits a shared search without leaving an invalid highest-pay sort behind', async () => {
    const user = setup('/jobs?q=electrician&period=day&minPay=550&sort=payHigh&location=Pune');
    await act(async () => api.requests[0].resolve(page()));
    await user.click(screen.getByRole('button', { name: /remove pay filter/i }));
    expect(api.requests.at(-1).params).toMatchObject({ q: 'electrician', location: 'Pune', minPay: null, period: null, sort: null });
    await user.click(screen.getByRole('button', { name: /clear all filters/i }));
    expect(screen.getByRole('heading', { name: 'Job listings' })).toHaveFocus();
    expect(screen.getByLabelText('Search:')).toHaveValue('');
    expect(screen.queryByRole('button', { name: /remove location filter/i })).not.toBeInTheDocument();
    expect(api.requests.at(-1).params).toMatchObject({ q: null, location: null });
  });

  it('an old ?location= link still searches, and shows a chip that removes it', async () => {
    const user = setup('/jobs?location=pune');
    expect(api.requests[0].params).toMatchObject({ location: 'pune', district: null, nearby: null });
    await user.click(screen.getByRole('button', { name: 'Remove location filter: pune' }));
    expect(api.requests.at(-1).params.location).toBeNull();
    expect(address().toString()).toBe('');
  });

  it('offers a manual recovery for a failed search and never retries without a click', async () => {
    const user = setup();
    await act(async () => api.requests[0].reject(new Error('Network is unavailable')));
    await settle(2_000);
    expect(api.requests).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Retry search' }));
    expect(api.requests).toHaveLength(2);
    await act(async () => api.requests[1].resolve(page('Electrician')));
    expect(screen.getByText('Electrician', { selector: 'strong' })).toBeInTheDocument();
  });

  it('keeps an unsupported sort in an old shared link visible and removable', async () => {
    const user = setup('/jobs?sort=oldest');
    await act(async () => api.requests[0].reject(new Error('Unsupported sort')));
    await user.click(screen.getByRole('button', { name: 'Remove sort filter: oldest' }));
    expect(api.requests.at(-1).params.sort).toBeNull();
    await act(async () => api.requests.at(-1).resolve(page()));
  });

  it('loads the first page when it opens, and shows the results', async () => {
    setup();
    expect(api.requests).toHaveLength(1);
    expect(screen.getByText('Searching...')).toBeInTheDocument();

    await act(async () => api.requests[0].resolve(page('Welder', 'Mason')));
    expect(screen.getByText('Welder')).toBeInTheDocument();
    expect(screen.getByText('2 jobs found')).toBeInTheDocument();
  });

  it('typing quickly sends ONE request after the debounce, not one per letter', async () => {
    const user = setup();
    await act(async () => api.requests[0].resolve(page()));
    const before = api.requests.length;

    await user.type(screen.getByLabelText('Search:'), 'welder'); // six keystrokes in a row
    expect(api.requests.length).toBe(before); // nothing sent yet: still waiting for typing to stop

    await settle(299);
    expect(api.requests.length).toBe(before); // 299 ms: not yet

    await settle(2);
    expect(api.requests.length).toBe(before + 1); // 300 ms after the last key: one request
    expect(api.requests.at(-1).params.q).toBe('welder');
  });

  it('a slow earlier answer never overwrites a newer one', async () => {
    const user = setup();
    const [first] = api.requests; // the first search, for everything; it is slow and stays unanswered

    await user.type(screen.getByLabelText('Search:'), 'cook');
    await settle(301); // a new search starts, because the URL changed
    expect(api.requests).toHaveLength(2);
    const second = api.requests[1];

    // The first request was cancelled the moment the second one began.
    expect(first.signal.aborted).toBe(true);
    expect(second.signal.aborted).toBe(false);

    // The newer answer arrives first, then the old one arrives late. The old one must change nothing.
    await act(async () => second.resolve(page('Cook for canteen')));
    await act(async () => first.resolve(page('OLD RESULT 1', 'OLD RESULT 2', 'OLD RESULT 3')));

    expect(screen.getByText('Cook for canteen')).toBeInTheDocument();
    expect(screen.queryByText('OLD RESULT 1')).not.toBeInTheDocument();
    expect(screen.getByText('1 job found')).toBeInTheDocument();
  });

  it('a cancelled request is not shown as an error', async () => {
    const user = setup();
    await user.type(screen.getByLabelText('Search:'), 'a');
    await settle(301);
    await act(async () => api.requests[1].resolve(page('Answer')));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows validation messages from the API in plain words', async () => {
    setup();
    await act(async () => api.requests[0].reject(Object.assign(new Error('Validation failed'), { status: 400, details: [{ field: 'minPay', message: 'minPay needs a period' }] })));
    expect(screen.getByRole('alert')).toHaveTextContent('minPay needs a period');
  });

  it('a 429 shows a calm message, waits, and does NOT search again by itself', async () => {
    setup();
    await act(async () => api.requests[0].reject(Object.assign(new Error('Too many requests'), { status: 429, retryAfter: 10 })));

    expect(screen.getByRole('status')).toHaveTextContent('You are searching a little fast');
    expect(screen.getByRole('status')).toHaveTextContent('10 seconds');
    expect(screen.getByRole('button', { name: 'Try again' })).toBeDisabled();
    // A rate-limited request did not search any jobs. It is not an empty result.
    expect(screen.queryByText('No jobs match your search.')).not.toBeInTheDocument();

    await settle(30_000); // far longer than the wait
    expect(api.requests).toHaveLength(1); // no retry loop
    expect(screen.getByRole('button', { name: 'Try again' })).toBeEnabled();
  });

  it('Try again after a 429 searches once more', async () => {
    const user = setup();
    await act(async () => api.requests[0].reject(Object.assign(new Error('Too many requests'), { status: 429, retryAfter: 2 })));
    await settle(3_000);

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(api.requests).toHaveLength(2);
    await act(async () => api.requests[1].resolve(page('Back again')));
    expect(screen.getByText('Back again')).toBeInTheDocument();
  });

  describe('district', () => {
    const PUNE = 490;
    const SATARA = 494;
    const inPlaces = (...places) => {
      const result = page(...places.map((place, i) => `Job ${i + 1}`));
      places.forEach((place, i) => Object.assign(result.data[i], { location: undefined }, place));
      return result;
    };
    const card = (title) => within(screen.getByText(title).closest('li'));

    it('choosing a district searches it with nearby switched on, from page 1, and replaces an old text location', async () => {
      const user = setup('/jobs?page=3&location=pune&q=welder');
      expect(nearbyBox()).toBeDisabled();
      await user.selectOptions(stateSelect(), 'Maharashtra');
      expect(api.requests).toHaveLength(1); // a state alone is not a search
      await user.selectOptions(districtSelect(), 'Pune');

      expect(api.requests).toHaveLength(2);
      expect(api.requests[1].params).toMatchObject({ q: 'welder', district: '490', nearby: 'true', location: null, page: null });
      expect(Object.fromEntries(address())).toEqual({ q: 'welder', district: '490', nearby: 'true' });
      expect(nearbyBox()).toBeChecked();
    });

    it('a shared link fills in the form, and the checkbox turns nearby off and on', async () => {
      const user = setup('/jobs?district=490&nearby=true');
      expect(stateSelect()).toHaveDisplayValue('Maharashtra');
      expect(districtSelect()).toHaveDisplayValue('Pune');
      await user.click(nearbyBox());
      expect(Object.fromEntries(address())).toEqual({ district: '490' });
      expect(nearbyBox()).not.toBeChecked();
      await user.click(nearbyBox());
      expect(api.requests.at(-1).params).toMatchObject({ district: '490', nearby: 'true' });
    });

    it('going back to a page with another district shows that district in the form', async () => {
      const user = setup('/jobs?district=490');
      await act(async () => api.requests[0].resolve({ ...page('A'), total: 40, totalPages: 2 }));
      await user.click(screen.getByRole('button', { name: 'Next' })); // a page change adds to the history
      await user.selectOptions(districtSelect(), 'Satara');
      expect(districtSelect()).toHaveValue(String(SATARA));
      await user.click(screen.getByText(/^back from/));
      expect(districtSelect()).toHaveValue(String(PUNE));
      expect(nearbyBox()).not.toBeChecked();
    });

    it('changing the state drops the district and nearby together', async () => {
      const user = setup('/jobs?district=490&nearby=true&q=cook');
      await user.selectOptions(stateSelect(), 'Bihar');
      expect(Object.fromEntries(address())).toEqual({ q: 'cook' });
      expect(stateSelect()).toHaveDisplayValue('Bihar');
    });

    it('is one chip, and removing it removes both parts and empties the form', async () => {
      const user = setup('/jobs?district=490&nearby=true&q=cook');
      const chips = screen.getByRole('group', { name: 'Applied filters' });
      expect(within(chips).getAllByRole('button', { name: /^remove/i }).map((chip) => chip.getAttribute('aria-label'))).toEqual([
        'Remove search filter: cook',
        'Remove district filter: Pune, Maharashtra and nearby districts',
      ]);
      await user.click(screen.getByRole('button', { name: /remove district filter/i }));
      expect(Object.fromEntries(address())).toEqual({ q: 'cook' });
      expect(stateSelect()).toHaveValue('');
      expect(districtSelect()).toHaveValue('');
      expect(screen.getByRole('heading', { name: 'Job listings' })).toHaveFocus();
    });

    it('names just the district when nearby is off, and still offers to remove a code it does not know', () => {
      setup('/jobs?district=490');
      expect(screen.getByRole('button', { name: 'Remove district filter: Pune, Maharashtra' })).toBeInTheDocument();
      cleanup();
      setup('/jobs?district=nowhere');
      expect(screen.getByRole('button', { name: 'Remove district filter: code nowhere' })).toBeInTheDocument();
    });

    it('shows places in words, and on a nearby search says which jobs are in the chosen district', async () => {
      setup('/jobs?district=490&nearby=true');
      const result = inPlaces({ districtCode: PUNE, location: 'Hinjewadi' }, { districtCode: SATARA });
      await act(async () => api.requests[0].resolve(result));
      expect(card('Job 1').getByText('Hinjewadi, Pune, Maharashtra')).toBeInTheDocument();
      expect(card('Job 1').getByText('In your district')).toBeInTheDocument();
      expect(card('Job 2').getByText('Satara, Maharashtra')).toBeInTheDocument();
      expect(card('Job 2').getByText('Nearby district')).toBeInTheDocument();
      expect(document.body).not.toHaveTextContent(/\bkm\b|kilomet/i); // centre-to-centre distances would mislead
    });

    it('does not mark cards on a search that is not about nearby', async () => {
      setup('/jobs?district=490');
      await act(async () => api.requests[0].resolve(inPlaces({ districtCode: PUNE })));
      expect(card('Job 1').getByText('Pune, Maharashtra')).toBeInTheDocument();
      expect(screen.queryByText('In your district')).not.toBeInTheDocument();
    });

    it('an empty search in one district offers the nearby ones, and an empty nearby search offers every district', async () => {
      const user = setup('/jobs?district=490&q=cook');
      await act(async () => api.requests[0].resolve(page()));
      await user.click(screen.getByRole('button', { name: 'Include nearby districts' }));
      expect(api.requests[1].params).toMatchObject({ q: 'cook', district: '490', nearby: 'true' });

      await act(async () => api.requests[1].resolve(page()));
      expect(screen.queryByRole('button', { name: 'Include nearby districts' })).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Search all districts' }));
      expect(api.requests[2].params).toMatchObject({ q: 'cook', district: null, nearby: null });

      await act(async () => api.requests[2].resolve(page()));
      expect(screen.queryByRole('button', { name: 'Search all districts' })).not.toBeInTheDocument();
    });
  });

  it('says so when nothing matches, and does not look like an error', async () => {
    setup();
    await act(async () => api.requests[0].resolve(page()));
    expect(screen.getByText('No jobs match your search.')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
