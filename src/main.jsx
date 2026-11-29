import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import { preloadPage } from './routes/lazyPages.js';
import { startBankData } from './data/sheets.js';
import './styles.css';

const start = () => ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// The bank list every page waits on starts now, alongside any page code.
startBankData();

// Opening a page whose code loads on demand: fetch that code first, so the
// app's first render is the page itself (the prerendered copy stays on
// screen meanwhile) rather than a loading state. Never more than a few
// seconds: past that the app starts anyway and the page shows its loading
// state until the code arrives.
const atMost = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
Promise.race([preloadPage(window.location.pathname), atMost(3000)]).then(start);
