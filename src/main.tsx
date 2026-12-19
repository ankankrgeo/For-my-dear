import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import '@fontsource-variable/bodoni-moda/standard.css';
import '@fontsource-variable/bodoni-moda/standard-italic.css';
import '@fontsource-variable/petrona/wght.css';
import '@fontsource-variable/petrona/wght-italic.css';
import '@fontsource-variable/hanken-grotesk/wght.css';
import '@fontsource-variable/hanken-grotesk/wght-italic.css';
import '@fontsource-variable/spline-sans-mono/wght.css';
import '@fontsource/kalam/latin-400.css';

import './styles/tokens.css';
import './styles/base.css';
import './styles/atmosphere.css';
import './styles/header.css';
import './styles/hero.css';
import './styles/plates.css';
import './styles/memories.css';
import './styles/chapter-interlude.css';
import './styles/voice.css';
import './styles/letter.css';
import './styles/footer.css';
import './styles/tactile.css';
import './styles/intro.css';
import './styles/midnight.css';
import './styles/error-boundary.css';

import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary scope="app">
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
