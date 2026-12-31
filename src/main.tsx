import React from 'react';
import ReactDOM from 'react-dom/client';
import * as Sentry from '@sentry/react';
import App from './App';
import ServiceUnavailable from './components/ServiceUnavailable/ServiceUnavailable';
import { GENERIC_ERROR_MESSAGE } from './components/ServiceUnavailable/messages';
import { initSentry, maybeThrowTestError } from './lib/sentry';
import 'normalize.css';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';

initSentry();
maybeThrowTestError();

ReactDOM.createRoot(document.getElementById('root')!, {
  onUncaughtError: Sentry.reactErrorHandler(),
  onCaughtError: Sentry.reactErrorHandler(),
  onRecoverableError: Sentry.reactErrorHandler(),
}).render(
  <React.StrictMode>
    <Sentry.ErrorBoundary
      fallback={<ServiceUnavailable message={GENERIC_ERROR_MESSAGE} />}
    >
      <App />
    </Sentry.ErrorBoundary>
  </React.StrictMode>,
);
