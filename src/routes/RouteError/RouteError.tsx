import { isRouteErrorResponse, useRouteError } from 'react-router';
import ServiceUnavailable from '@/components/ServiceUnavailable/ServiceUnavailable';
import {
  GENERIC_ERROR_MESSAGE,
  NOT_FOUND_MESSAGE,
} from '@/components/ServiceUnavailable/messages';

// errorElement of the root route: the page for a path that matches no route
// and for a route that fails to render. It replaces RootLayout, which is the
// one that shows the maintenance page. The error itself is never shown: it is
// reported by Sentry (onCaughtError in main.tsx).
function RouteError() {
  const error = useRouteError();
  const isNotFound = isRouteErrorResponse(error) && error.status === 404;

  return (
    <ServiceUnavailable
      message={isNotFound ? NOT_FOUND_MESSAGE : GENERIC_ERROR_MESSAGE}
    />
  );
}

export default RouteError;
