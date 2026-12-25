import { timingSafeEqual } from "node:crypto";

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

export function isAuthorized(
  request: { peer?: string; host?: string; origin?: string; token?: string },
  secret: string,
) {
  const { peer, host, origin, token } = request;

  if (
    peer !== "127.0.0.1" ||
    !host ||
    !/^127\.0\.0\.1:\d+$/.test(host) ||
    origin !== `http://${host}` ||
    !token
  ) {
    return false;
  }

  const expected = Buffer.from(secret);
  const provided = Buffer.from(token);

  return provided.length === expected.length && timingSafeEqual(provided, expected);
}
