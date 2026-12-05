/** The engine's worker: the simulation never runs on the UI thread (01_architecture.md §4). */
import { expose } from 'comlink';
import { createHost } from '../engine/host';

// The accounting invariants run every month in development, and in builds made for the end-to-end tests.
expose(createHost({ checkInvariants: import.meta.env.DEV || import.meta.env.VITE_CHECK_INVARIANTS === '1' }));
