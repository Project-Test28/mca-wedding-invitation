import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { App } from './app/App';

/** Runs at build time (scripts/postbuild.mjs): the opening screen as HTML, visible before any script arrives. */
export const render = () =>
  renderToString(
    <StrictMode>
      <App route="invitation" />
    </StrictMode>,
  );
