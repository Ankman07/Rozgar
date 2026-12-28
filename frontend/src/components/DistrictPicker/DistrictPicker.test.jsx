import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const FILE = '../../data/districts.json'; // the real file, except where a test makes it late or missing
const MAHARASHTRA = '27';
const PUNE = 490;

// The list is kept in memory after the first load. Fresh modules give each test a first load of its own.
let DistrictPicker;
beforeEach(async () => {
  vi.doUnmock(FILE);
  vi.resetModules();
  ({ default: DistrictPicker } = await import('./index'));
});

// A small form around the picker, like the ones that use it: it owns the value.
const setup = ({ value: initial = '', ...props } = {}) => {
  const seen = { onChange: vi.fn(), onSubmit: vi.fn((e) => e.preventDefault()) };
  const Form = () => {
    const [value, setValue] = useState(initial);
    return (
      <form onSubmit={seen.onSubmit}>
        <DistrictPicker
          value={value}
          onChange={(next) => {
            seen.onChange(next);
            setValue(next);
          }}
          {...props}
        />
        <button type="button" onClick={() => setValue('')}>Clear all</button>
        <button type="submit">Send</button>
      </form>
    );
  };
  render(<Form />);
  return { user: userEvent.setup(), ...seen };
};
const stateSelect = () => screen.getByLabelText('State');
const districtSelect = () => screen.getByLabelText('District');
const optionsOf = (select) => within(select).getAllByRole('option').map((option) => option.textContent);
const ready = () => screen.findByRole('option', { name: 'Maharashtra' });

describe('DistrictPicker', () => {
  it('says that it is loading, then offers the states and asks for one first', async () => {
    let arrive;
    vi.doMock(FILE, async (importOriginal) => {
      await new Promise((resolve) => (arrive = resolve));
      return importOriginal();
    });
    setup();
    expect(optionsOf(stateSelect())).toEqual(['Loading…']);
    expect(optionsOf(districtSelect())).toEqual(['Loading…']);

    await waitFor(() => expect(arrive).toBeTypeOf('function'));
    await act(async () => arrive());
    await ready();
    expect(optionsOf(stateSelect())).toHaveLength(1 + 36);
    expect(optionsOf(districtSelect())).toEqual(['Choose a state first']);
  });

  it('lists only the districts of the chosen state, and gives the code as a number', async () => {
    const { user, onChange } = setup();
    await ready();
    await user.selectOptions(stateSelect(), 'Uttar Pradesh');
    expect(optionsOf(districtSelect())).toHaveLength(1 + 75); // the longest list there is
    expect(onChange).not.toHaveBeenCalled(); // a state alone is not an answer

    await user.selectOptions(stateSelect(), 'Maharashtra');
    expect(within(districtSelect()).queryByRole('option', { name: 'Lucknow' })).not.toBeInTheDocument();
    await user.selectOptions(districtSelect(), 'Pune');
    expect(onChange.mock.calls).toEqual([[PUNE]]);
    expect(districtSelect()).toHaveValue(String(PUNE));
  });

  it('changing the state clears the district and keeps the new state', async () => {
    const { user, onChange } = setup({ value: PUNE });
    await ready();
    await user.selectOptions(stateSelect(), 'Bihar');
    expect(onChange).toHaveBeenLastCalledWith('');
    expect(districtSelect()).toHaveValue('');
    expect(stateSelect()).toHaveDisplayValue('Bihar');
    expect(within(districtSelect()).getByRole('option', { name: 'Patna' })).toBeInTheDocument();
  });

  it('un-choosing the district keeps the state', async () => {
    const { user, onChange } = setup({ value: PUNE });
    await ready();
    await user.selectOptions(districtSelect(), '');
    expect(onChange).toHaveBeenLastCalledWith('');
    expect(stateSelect()).toHaveValue(MAHARASHTRA);
  });

  it('shows a district it is given, with its state, and goes back to empty when the page clears it', async () => {
    const { user } = setup({ value: PUNE });
    await ready();
    expect(stateSelect()).toHaveValue(MAHARASHTRA);
    expect(districtSelect()).toHaveValue(String(PUNE));

    await user.click(screen.getByRole('button', { name: 'Clear all' }));
    expect(stateSelect()).toHaveValue('');
    expect(districtSelect()).toHaveValue('');
  });

  it('works with the keyboard alone, state first', async () => {
    const { user } = setup();
    await ready();
    await user.tab();
    expect(stateSelect()).toHaveFocus();
    await user.tab();
    expect(districtSelect()).toHaveFocus();
  });

  it('shows an error beside the district, like the other fields', async () => {
    setup({ error: 'Choose your district' });
    await ready();
    expect(districtSelect()).toHaveAttribute('aria-invalid', 'true');
    expect(districtSelect()).toHaveAccessibleDescription('Choose your district');
    expect(screen.getByRole('alert')).toHaveTextContent('Choose your district');
  });

  it('when required, an unanswered picker stops the form', async () => {
    const { user, onSubmit } = setup({ required: true });
    await ready();
    expect(stateSelect()).toBeRequired();
    expect(districtSelect()).toBeRequired();
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('when the list does not load: says so, lets the rest of the form be sent, and loads it on request', async () => {
    const download = vi.fn(() => {
      throw new Error('offline');
    });
    vi.doMock(FILE, download);
    const { user, onSubmit } = setup({ required: true, value: PUNE });
    expect(await screen.findByRole('alert')).toHaveTextContent('The list of districts did not load.');
    expect(optionsOf(stateSelect())).toEqual(['Not available']);

    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(download).toHaveBeenCalledTimes(1); // it does not try again by itself

    vi.doUnmock(FILE);
    await user.click(screen.getByRole('button', { name: 'Load districts again' }));
    expect(stateSelect()).toHaveFocus(); // the button that had the focus is gone
    await ready();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(districtSelect()).toHaveValue(String(PUNE)); // the answer it already had is still there
    expect(stateSelect()).toBeRequired();
  });
});
