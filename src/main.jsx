import { createRoot } from 'react-dom/client';
import './css/tokens.css';
import './css/app.css';
import './css/revenda-pro.css';
import { Sprite } from './icons.jsx';
import { UiProvider } from './ui.jsx';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(<><Sprite /><UiProvider><App /></UiProvider></>);
