import React from 'react';
import { createRoot } from 'react-dom/client';
import 'bootstrap/dist/css/bootstrap.min.css';
import 'bootstrap/dist/js/bootstrap.bundle.min.js';
import '@fortawesome/fontawesome-free/css/all.min.css';
import 'leaflet/dist/leaflet.css';
import './styles/base.css';
import './styles/animations.css';
import './styles/auth.css';
import './styles/navbar.css';
import './styles/planner.css';
import './styles/sections.css';
import './styles/landing.css';
import './styles/react-overrides.css';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
