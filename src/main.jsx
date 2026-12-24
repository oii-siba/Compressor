import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './index.css';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);

const initialLoader = document.getElementById('app-initial-loader');
if (initialLoader) {
  requestAnimationFrame(() => {
    initialLoader.classList.add('is-ready');
    setTimeout(() => {
      initialLoader.remove();
    }, 260);
  });
}
