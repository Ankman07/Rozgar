# 031. Tokens work once, so the widget is reset after every submit
Status: accepted
Date: 2026-11-14

## Context
A Turnstile token is valid for one check and for about 5 minutes (Cloudflare: 300 seconds). Reuse detection is eventually consistent, but a second submit with a spent token is normally refused as `timeout-or-duplicate`. A form that keeps its old token would fail on the second attempt, and a failed login is exactly when the person tries again.

## Decision
- The submit button is disabled until a token exists. After every submit that does not leave the page, the form clears its token and calls `reset()` on the widget, which produces a new one. An expired token (the expiry callback) also clears the token and disables the button.
- The widget is rendered explicitly (`render=explicit`) inside an effect, removed on cleanup, and safe under React StrictMode (a flag ignores the first, cancelled mount). The script is loaded once and shared; if it fails to load, the failure is forgotten so "Try again" loads it again.
- The signup form shows the widget only on its last step, so the 5-minute lifetime starts when the person is about to submit.
- The widget is bound to a form with `action: 'login'` or `'register'`, and the server requires the same value, so a token earned on one form cannot be used on the other.

## Alternatives considered
- **Let the widget refresh itself and not reset:** it refreshes expired tokens, but not spent ones.
- **Render the widget on the first signup step:** the token would often expire before a slow user reaches Submit.
- **A wrapper package for React:** the prompt said no new dependencies, and the lifecycle is small.
- **Invisible mode with `execute()` on submit:** a good option; it adds a wait on every submit. Managed mode was asked for.

## Consequences
- Observed in the browser with the real widget and the test site key (the test token is the same text every time, so a new token cannot be seen from the text): after a failed login the button became enabled again and a second attempt, with the right password, worked. After a successful login the page changes, so no reset is needed.
- Observed with a stand-in widget (a stub, not Cloudflare's): one widget exists after a StrictMode remount, `remove()` is called when the page is left, and expiry or an error disables the button.
- If the script is blocked (a privacy setting, an extension, no network), the form stays disabled with a message and a Try again button. Some real users will be affected; the form never submits without a token.
- A token that was spent but whose use was not yet visible across Cloudflare's network could still validate twice within a few seconds. The server does not track used tokens itself.
