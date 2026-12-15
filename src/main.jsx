import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './css/tokens.css';
import './css/base.css';
import './css/layout.css';
import './css/components.css';
import './css/pages.css';
import './css/premium.css';
import './css/minimal.css';
import './css/utilities.css';
import './css/responsive.css';
import './css/topbar.css';
import './css/sidebar.css';
import { Sprite } from './icons.jsx';
import { UiProvider } from './ui.jsx';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode><Sprite /><UiProvider><App /></UiProvider></StrictMode>,
);
