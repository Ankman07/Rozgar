import { useEffect, useSyncExternalStore } from 'react';
import { indexDistricts } from '../helpers/districts';

// The district list is loaded once and shared by every component that shows or asks for a place. It lives outside
// React so that a retry in one of them (the picker) also fills in the place names in all the others.
const LOADING = { index: null, failed: false };
let state = LOADING;
let request = null;
const listeners = new Set();

const setState = (next) => {
  state = next;
  listeners.forEach((listener) => listener());
};
const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

// import() makes the file its own chunk, so a page without a place on it never downloads it. The promise never
// rejects: a failure is a state that the picker shows, and calling this again tries again.
export const loadDistricts = () => {
  if (state.failed) setState(LOADING);
  request ??= import('../../data/districts.json').then(
    (file) => setState({ index: indexDistricts(file.default), failed: false }),
    () => {
      request = null;
      setState({ index: null, failed: true });
    }
  );
  return request;
};

// { index, failed, retry }. `index` is null while loading and after a failure (see utils/helpers/districts.js).
export const useDistricts = () => {
  const current = useSyncExternalStore(subscribe, () => state);
  useEffect(() => {
    loadDistricts();
  }, []);
  return { ...current, retry: loadDistricts };
};
