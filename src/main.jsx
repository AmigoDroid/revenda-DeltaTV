import { createRoot } from 'react-dom/client';
import './css/tokens.css';
import './css/app.css';
import './css/revenda-pro.css';
import './css/banners.css';
import './css/mobile.css';
import './install.jsx';
import { Sprite } from './icons.jsx';
import { UiProvider } from './ui.jsx';
import App from './App.jsx';

// Só na versão publicada: no desenvolvimento o cache atrapalharia.
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

createRoot(document.getElementById('root')).render(<><Sprite /><UiProvider><App /></UiProvider></>);
