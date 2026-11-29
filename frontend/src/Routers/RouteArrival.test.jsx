import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Link, MemoryRouter, Route, Routes, useNavigate, useSearchParams } from 'react-router-dom';
import RouteArrival from './RouteArrival';
import MissingPage from './MissingPage';

function Board() {
  const [, set] = useSearchParams();
  const navigate = useNavigate();
  return <main><h1>Jobs</h1><input aria-label="Filter" onChange={e => set({ q: e.target.value }, { replace: true })}/>
    <button onClick={() => navigate(-1)}>Back</button></main>;
}
function mount(path = '/') {
  return render(<MemoryRouter initialEntries={[path]}><RouteArrival/><Routes>
    <Route path="/" element={<main><h1>Home</h1><Link to="/jobs">Explore jobs</Link></main>}/>
    <Route path="/jobs" element={<Board/>}/><Route path="*" element={<MissingPage/>}/>
  </Routes></MemoryRouter>);
}
beforeEach(() => { vi.spyOn(window, 'scrollTo').mockImplementation(() => {}); });
afterEach(() => { vi.restoreAllMocks(); });

it('announces forward navigation and starts at the top without focusing the first page on arrival', () => {
  mount();
  expect(document.activeElement).toBe(document.body);
  const link = screen.getByRole('link', { name: 'Explore jobs' });
  link.focus(); fireEvent.click(link);
  expect(document.title).toBe('Find a job | Rozgar');
  expect(screen.getByRole('heading', { name: 'Jobs' })).toHaveFocus();
  expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
});
it('updating the query does not move the keyboard out of the filter', () => {
  mount('/jobs'); const filter = screen.getByRole('textbox');
  filter.focus(); fireEvent.change(filter, { target: { value: 'welder' } });
  expect(filter).toHaveFocus(); expect(window.scrollTo).not.toHaveBeenCalled();
});
it('returns Back to the saved launch point, not the destination heading', () => {
  mount(); const link = screen.getByRole('link', { name: 'Explore jobs' });
  const old = Object.getOwnPropertyDescriptor(window, 'scrollY');
  Object.defineProperty(window, 'scrollY', { configurable: true, value: 1641 });
  try {
    act(() => window.dispatchEvent(new Event('scroll')));
    link.focus(); fireEvent.click(link);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('link', { name: 'Explore jobs' })).toHaveFocus();
    expect(window.scrollTo).toHaveBeenLastCalledWith(0, 1641);
  } finally { if (old) Object.defineProperty(window, 'scrollY', old); else delete window.scrollY; }
});
it('unknown addresses offer two usable recovery routes instead of a blank screen', () => {
  mount('/retired-link');
  expect(document.title).toBe('Page not found | Rozgar');
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Page not found');
  expect(screen.getByRole('link', { name: 'Browse jobs' })).toHaveAttribute('href', '/jobs');
  expect(screen.getByRole('link', { name: 'Go to homepage' })).toHaveAttribute('href', '/');
});
