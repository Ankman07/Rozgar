import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadDistricts } from '../../utils/hooks/useDistricts';
import Signup from './index';

// As in the Login tests, the captcha widget is a button that "solves" it. It also records how often it is rendered.
const widget = vi.hoisted(() => ({ resets: 0, mounted: 0, action: null }));
vi.mock('../../components/TurnstileWidget', async () => {
  const React = await import('react');
  return {
    default: React.forwardRef((props, ref) => {
      React.useEffect(() => {
        widget.mounted += 1;
        widget.action = props.action;
        return () => {
          widget.mounted -= 1;
        };
      }, [props.action]);
      React.useImperativeHandle(ref, () => ({ reset: () => (widget.resets += 1) }));
      return (
        <button type="button" onClick={() => props.onToken('captcha-token')}>
          solve captcha
        </button>
      );
    }),
  };
});

const auth = vi.hoisted(() => ({ register: vi.fn(), user: null }));
vi.mock('../../auth/AuthContext', async (importOriginal) => ({
  ...(await importOriginal()),
  useAuth: () => ({ user: auth.user, register: auth.register }),
}));

const apiError = (message, extra = {}) => Object.assign(new Error(message), extra);

const setup = (url = '/signup') => {
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/signup" element={<Signup />} />
        <Route path="/dashboard" element={<p>DASHBOARD</p>} />
      </Routes>
    </MemoryRouter>
  );
  return user;
};
const next = (user) => user.click(screen.getByRole('button', { name: 'Next' }));

// Fills the three laborer steps and stops on the last one, with the Submit button showing.
const reachLastStep = async (user) => {
  await user.type(screen.getByLabelText('Email'), 'ravi@example.com');
  await user.type(screen.getByLabelText('Password'), 'correct horse');
  await user.type(screen.getByLabelText('Name'), 'Ravi Kumar');
  await user.type(screen.getByLabelText('Age'), '30');
  await user.selectOptions(screen.getByLabelText('Gender'), 'male');
  await user.type(screen.getByLabelText('Contact Information'), '9876543210');
  await next(user);
  await user.type(screen.getByLabelText('Aadhaar Number (12 digits)'), '123456789012');
  await user.selectOptions(screen.getByLabelText('Education Level'), 'primary');
  await next(user);
  await user.selectOptions(screen.getByLabelText('State'), 'Maharashtra');
  await user.selectOptions(screen.getByLabelText('District'), 'Pune');
  await user.type(screen.getByLabelText('Area or landmark (optional)'), 'Hinjewadi');
  await user.selectOptions(screen.getByLabelText('Preferred Language'), 'english');
};
const submitButton = () => screen.getByRole('button', { name: 'Submit' });

beforeAll(loadDistricts);
beforeEach(() => {
  auth.register.mockReset();
  auth.user = null;
  Object.assign(widget, { resets: 0, mounted: 0, action: null });
});

describe('Signup', () => {
  it('opens the two-step contractor form directly from the post-a-job link', () => {
    setup('/signup?role=contractor');
    expect(screen.getByRole('button', { name: 'Contractor' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Company Name')).toBeInTheDocument();
    expect(screen.getByText('Step 1 of 2')).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Registration progress' })).getAllByRole('listitem')).toHaveLength(2);
  });

  it('does not let an unknown role change the default three-step laborer form', () => {
    setup('/signup?role=admin');
    expect(screen.getByRole('button', { name: 'Laborer' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByLabelText('Name')).toBeInTheDocument();
    expect(screen.getByText('Step 1 of 3')).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Registration progress' })).getAllByRole('listitem')).toHaveLength(3);
  });

  it('explains what happens to the Aadhaar number, next to the field that asks for it', async () => {
    const user = setup();
    await user.type(screen.getByLabelText('Email'), 'ravi@example.com');
    await user.type(screen.getByLabelText('Password'), 'correct horse');
    await user.type(screen.getByLabelText('Name'), 'Ravi Kumar');
    await user.type(screen.getByLabelText('Age'), '30');
    await user.selectOptions(screen.getByLabelText('Gender'), 'male');
    await user.type(screen.getByLabelText('Contact Information'), '9876543210');
    await next(user);

    expect(screen.getByLabelText('Aadhaar Number (12 digits)')).toBeInTheDocument();
    expect(screen.getByText(/We keep only the last 4 digits\. The rest is discarded and never saved\./)).toBeInTheDocument();
  });

  it('shows the captcha only on the last step, for the "register" action, with the one-line notice', async () => {
    const user = setup();
    expect(screen.queryByRole('button', { name: 'solve captcha' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Cloudflare Turnstile/)).not.toBeInTheDocument();

    await reachLastStep(user);
    expect(screen.getByRole('button', { name: 'solve captcha' })).toBeInTheDocument();
    expect(widget.action).toBe('register');
    expect(screen.getByText(/this form uses Cloudflare Turnstile/)).toBeInTheDocument();
  });

  it('keeps Submit disabled until there is a token, and sends the token with the registration', async () => {
    auth.register.mockResolvedValue({ role: 'laborer' });
    const user = setup();
    await reachLastStep(user);
    expect(submitButton()).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'solve captcha' }));
    expect(submitButton()).toBeEnabled();
    await user.click(submitButton());

    expect(auth.register).toHaveBeenCalledTimes(1);
    expect(auth.register.mock.calls[0][0]).toMatchObject({
      email: 'ravi@example.com',
      role: 'laborer',
      turnstileToken: 'captcha-token',
      profile: expect.objectContaining({ name: 'Ravi Kumar', aadhaar: '123456789012', districtCode: 490, currentLocation: 'Hinjewadi' }),
    });
    expect(await screen.findByText('DASHBOARD')).toBeInTheDocument();
  });

  it('needs a district but not an area, and shows a complaint about the district beside it', async () => {
    auth.register.mockRejectedValue(
      apiError('Validation failed', { status: 400, details: [{ field: 'profile.districtCode', message: 'Choose your district' }] })
    );
    const user = setup();
    await reachLastStep(user);
    await user.clear(screen.getByLabelText('Area or landmark (optional)'));
    await user.click(screen.getByRole('button', { name: 'solve captcha' }));

    await user.selectOptions(screen.getByLabelText('State'), 'Bihar'); // clears the district
    await user.click(submitButton());
    expect(auth.register).not.toHaveBeenCalled(); // the browser asks for the district first

    await user.selectOptions(screen.getByLabelText('District'), 'Patna');
    await user.click(submitButton());
    expect(auth.register.mock.calls[0][0].profile).toMatchObject({ districtCode: 212, currentLocation: '' });
    expect(await screen.findByText('Choose your district')).toBeInTheDocument();
    expect(screen.getByLabelText('District')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('District')).toHaveValue('212');
  });

  it('shows the API\'s field errors next to their fields, and takes the user back to the step that has them', async () => {
    auth.register.mockRejectedValue(
      apiError('Validation failed', {
        status: 400,
        details: [{ field: 'profile.aadhaar', message: 'Aadhaar must be a 12-digit number' }],
      })
    );
    const user = setup();
    await reachLastStep(user);
    await user.click(screen.getByRole('button', { name: 'solve captcha' }));
    await user.click(submitButton());

    const field = await screen.findByLabelText('Aadhaar Number (12 digits)'); // back on step 2
    expect(field).toHaveAttribute('aria-invalid', 'true');
    const message = screen.getByText('Aadhaar must be a 12-digit number');
    expect(message).toHaveAttribute('role', 'alert');
    expect(field.closest('div')).toContainElement(message); // in the same group as the field, not a banner elsewhere
  });

  it('an email that is already registered (409) shows next to the email field, on the first step', async () => {
    auth.register.mockRejectedValue(apiError('Email is already registered', { status: 409 }));
    const user = setup();
    await reachLastStep(user);
    await user.click(screen.getByRole('button', { name: 'solve captcha' }));
    await user.click(submitButton());

    const field = await screen.findByLabelText('Email');
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Email is already registered')).toBeInTheDocument();
  });

  it('resets the widget after a submit that fails: a token works once', async () => {
    auth.register.mockRejectedValue(apiError('Validation failed', { status: 400, details: [{ field: 'profile.aadhaar', message: 'bad' }] }));
    const user = setup();
    await reachLastStep(user);
    await user.click(screen.getByRole('button', { name: 'solve captcha' }));
    await user.click(submitButton());

    await screen.findByLabelText('Aadhaar Number (12 digits)');
    expect(widget.resets).toBe(1);
  });

  it.each([
    ['captcha_required', 400, 'Please complete the verification and try again.'],
    ['captcha_failed', 400, 'Please complete the verification and try again.'],
    ['captcha_unavailable', 503, 'Verification is unavailable right now. Please try again in a moment.'],
  ])('%s shows its message and resets the widget, and stays on the last step', async (code, status, message) => {
    auth.register.mockRejectedValue(apiError('different wording from the server', { status, code }));
    const user = setup();
    await reachLastStep(user);
    await user.click(screen.getByRole('button', { name: 'solve captcha' }));
    await user.click(submitButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(widget.resets).toBe(1);
    expect(submitButton()).toBeDisabled(); // needs a new token
  });

  it('429 shows a countdown and does not lose what was typed', async () => {
    auth.register.mockRejectedValue(apiError('Too many sign-ups', { status: 429, retryAfter: 45 }));
    const user = setup();
    await reachLastStep(user);
    await user.click(screen.getByRole('button', { name: 'solve captcha' }));
    await user.click(submitButton());

    expect(await screen.findByRole('alert')).toHaveTextContent('Too many attempts. Try again in 45 seconds.');
    expect(screen.getByLabelText('District')).toHaveValue('490');
    expect(screen.getByLabelText('Area or landmark (optional)')).toHaveValue('Hinjewadi');
    expect(auth.register).toHaveBeenCalledTimes(1); // no retry loop
  });

  it('the contractor tab has two steps, and the captcha is on the second', async () => {
    const user = setup();
    await user.click(screen.getByRole('button', { name: 'Contractor' }));
    await user.type(screen.getByLabelText('Email'), 'boss@example.com');
    await user.type(screen.getByLabelText('Password'), 'correct horse');
    await user.type(screen.getByLabelText('Company Name'), 'Acme');
    await user.type(screen.getByLabelText('Business Type'), 'Construction');
    await user.type(screen.getByLabelText('Contact Details'), '9876543210');
    await user.type(screen.getByLabelText('PAN'), 'ABCDE1234F');
    expect(screen.queryByRole('button', { name: 'solve captcha' })).not.toBeInTheDocument();
    await next(user);

    expect(screen.getByLabelText('State')).toBeRequired();
    expect(screen.getByLabelText('District')).toBeRequired();
    await user.type(screen.getByLabelText('Area or landmark (optional)'), 'Okhla');
    expect(screen.getByRole('button', { name: 'solve captcha' })).toBeInTheDocument();
  });

  it('going back from the last step removes the captcha (and its token with it)', async () => {
    const user = setup();
    await reachLastStep(user);
    await user.click(screen.getByRole('button', { name: 'solve captcha' }));
    expect(submitButton()).toBeEnabled();

    await user.click(screen.getByRole('button', { name: 'Previous' }));
    expect(screen.queryByRole('button', { name: 'solve captcha' })).not.toBeInTheDocument();
    expect(widget.mounted).toBe(0);
  });
});

describe('Signup identity and age fields', () => {
  it('shows a lowercase PAN in uppercase and does not require one', async () => {
    const user = setup('/signup?role=contractor');
    const pan = screen.getByLabelText('PAN');
    expect(pan).not.toBeRequired();
    expect(pan).toHaveAttribute('autocapitalize', 'characters');
    await user.type(pan, 'abcde1234f');
    expect(pan).toHaveValue('ABCDE1234F');
  });

  it('tells a laborer the minimum age is 18', () => {
    setup();
    expect(screen.getByLabelText('Age')).toHaveAttribute('min', '18');
    expect(screen.getByLabelText('Age')).toHaveAccessibleDescription('You must be 18 or older.');
  });
});
