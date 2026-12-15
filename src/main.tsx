import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { App } from './app/App';
import { matchRoute } from './app/router';
import { BASE, skipIntro } from './lib/env';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/ui.css';
import './styles/splash.css';
import './styles/sections.css';
import './styles/festive.css';

const container = document.getElementById('root') as HTMLElement;
const route = matchRoute(window.location.pathname, BASE);
const app = (
  <StrictMode>
    <App route={route} />
  </StrictMode>
);

// The published page already contains the opening screen (src/prerender.tsx); anything else starts empty.
if (container.hasChildNodes() && route === 'invitation' && !skipIntro()) hydrateRoot(container, app);
else createRoot(container).render(app);
