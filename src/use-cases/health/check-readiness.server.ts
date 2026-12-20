export function checkReadiness(ping: () => Promise<void>) {
  return ping();
}
