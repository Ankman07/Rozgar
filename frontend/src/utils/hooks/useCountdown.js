import { useEffect, useState } from 'react';

// A countdown in whole seconds. start(30) begins counting down from 30; `remaining` is 0 when it is over.
// Used to disable a form until a rate limit lets the user try again.
export const useCountdown = () => {
  const [endsAt, setEndsAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (endsAt <= Date.now()) return undefined;
    const timer = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= endsAt) clearInterval(timer);
    }, 250);
    return () => clearInterval(timer);
  }, [endsAt]);

  const start = (seconds) => {
    const current = Date.now();
    setNow(current);
    setEndsAt(current + Math.max(1, Number(seconds) || 30) * 1000); // 30 seconds if the server gave no number
  };

  return { remaining: Math.max(0, Math.ceil((endsAt - now) / 1000)), start };
};
