import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/themes.css';
import './styles/layout.css';
import './styles/settings.css';
import './styles/editor.css';
import './styles/modules.css';
import './styles/print.css';
import { App } from './App';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
