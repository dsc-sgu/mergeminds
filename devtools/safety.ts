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

export function isSameOrigin(request: { host?: string; origin?: string; https: boolean }) {
  const { host, origin, https } = request;
  const protocol = https ? "https" : "http";

  return host !== undefined && origin === `${protocol}://${host}`;
}
