import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import { preloadPage } from './routes/lazyPages.js';
import './styles.css';

const start = () => ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Opening a page whose code loads on demand: fetch that code first, so the
// app's first render is the page itself (the prerendered copy stays on
// screen meanwhile) rather than a loading state
preloadPage(window.location.pathname).then(start);
