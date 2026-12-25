export function isDevDatabase(value: string | undefined) {
  const url = URL.parse(value ?? "");

  return (
    url?.protocol === "postgres:" &&
    url.hostname === "127.0.0.1" &&
    url.port === "54329" &&
    (url.pathname === "/mm" || /^\/mm_devtools_[a-f0-9]{32}$/.test(url.pathname)) &&
    url.search === "" &&
    url.hash === ""
  );
}

export function isLocalRequest(request: { peer?: string; host?: string; origin?: string }) {
  const { peer, host, origin } = request;

  return (
    peer === "127.0.0.1" &&
    host !== undefined &&
    /^(?:127\.0\.0\.1|localhost):\d+$/.test(host) &&
    origin === `http://${host}`
  );
}
