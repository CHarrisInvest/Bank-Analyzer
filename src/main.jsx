import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import { preloadPage } from './routes/lazyPages.js';
import { startBankData } from './data/sheets.js';
import { needsBankList } from './routes/bankListRoutes.js';
import './styles.css';

const start = () => ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// A page built on the bank list (search, screener, bank pages) starts it
// now, alongside the page's code; other pages fetch it later, when idle
// (App.jsx), so it never competes with what they show.
if (needsBankList(window.location.pathname)) startBankData();

// Opening a page whose code loads on demand: fetch that code first, so the
// app's first render is the page itself (the prerendered copy stays on
// screen meanwhile) rather than a loading state. Never more than a few
// seconds: past that the app starts anyway and the page shows its loading
// state until the code arrives.
const atMost = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
Promise.race([preloadPage(window.location.pathname), atMost(3000)]).then(start);
