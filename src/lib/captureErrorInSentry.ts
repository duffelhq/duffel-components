import * as Sentry from "@sentry/browser";

const SENSITIVE_KEY =
  /client_key|authori[sz]ation|token|secret|password|^passengers$|given_name|family_name|email|phone_number|born_on|identity_documents|loyalty_programme_accounts/i;
const REDACTED = "[Filtered]";

const scrub = (value: unknown, depth = 0): unknown => {
  if (depth > 10 || value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((item) => scrub(item, depth + 1));
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      SENSITIVE_KEY.test(key) ? REDACTED : scrub(item, depth + 1),
    ]),
  );
};

export const scrubSentryEvent = <T extends Sentry.Event>(event: T): T => {
  if (event.contexts) event.contexts = scrub(event.contexts) as T["contexts"];
  if (event.extra) event.extra = scrub(event.extra) as T["extra"];
  if (event.request?.headers) delete event.request.headers;
  if (event.request?.cookies) delete event.request.cookies;
  if (event.breadcrumbs) {
    event.breadcrumbs = event.breadcrumbs.map((breadcrumb) =>
      scrubSentryBreadcrumb(breadcrumb),
    );
  }
  return event;
};

export const scrubSentryBreadcrumb = (
  breadcrumb: Sentry.Breadcrumb,
): Sentry.Breadcrumb => {
  // Logged and console arguments can be whole props or order payloads whose
  // field names give no hint of what they hold, so they are dropped entirely.
  if (
    breadcrumb.category === "log" ||
    breadcrumb.category === "log.group" ||
    breadcrumb.category === "console"
  ) {
    return { ...breadcrumb, data: undefined };
  }
  if (breadcrumb.data) {
    return {
      ...breadcrumb,
      data: scrub(breadcrumb.data) as Sentry.Breadcrumb["data"],
    };
  }
  return breadcrumb;
};

let hasSentryInitiated = false;
function initiateSentry() {
  Sentry.init({
    dsn: "https://903950caba7d4802afe6c1e985ad5ebd@o128085.ingest.sentry.io/4504854496149504",

    /**
     * The release identifier used when uploading respective source maps. Specify
     * this value to allow Sentry to resolve the correct source maps when
     * processing events.
     */
    release: process.env.COMPONENT_VERSION,

    /**
     * List of integrations that should be installed after SDK was initialized.
     * Accepts either a list of integrations or a function that receives
     * default integrations and returns a new, updated list.
     */
    integrations: [new Sentry.BrowserTracing()],

    /**
     * Sample rate to determine trace sampling.
     *
     * 0.0 = 0% chance of a given trace being sent (send no traces) 1.0 = 100% chance of a given trace being sent (send
     * all traces)
     *
     * Tracing is enabled if either this or `tracesSampler` is defined. If both are defined, `tracesSampleRate` is
     * ignored.
     */
    tracesSampleRate: 1,

    /**
     * Events can include data set on the scope by the component or the host
     * page, so authorization material and passenger details are removed
     * before anything leaves the browser.
     */
    beforeBreadcrumb: scrubSentryBreadcrumb,
    beforeSend: scrubSentryEvent,
    beforeSendTransaction: scrubSentryEvent,
  });
  hasSentryInitiated = true;
}

export const captureErrorInSentry = (error: Error) => {
  if (!hasSentryInitiated) {
    initiateSentry();
  }

  return Sentry.captureException(error);
};
