const LOOPBACK_HOST_PATTERN = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

// Rejecting other Host values stops DNS rebinding, where an attacker's domain
// resolves to 127.0.0.1 and their page becomes same-origin with this server.
export function isLoopbackHost(host: string | undefined): boolean {
  return host !== undefined && LOOPBACK_HOST_PATTERN.test(host);
}
