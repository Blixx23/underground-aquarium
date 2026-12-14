/**
 * IndexNow: tells Bing (and Yandex, Seznam, Naver) the moment pages change,
 * instead of waiting for them to recrawl. Bing also feeds DuckDuckGo, Yahoo
 * and Copilot. Google doesn't use it.
 *
 * The key isn't a secret: it's public at /795c05d5f38c1f125a8b2f0c014d6ee4.txt so Bing can
 * check we own the site.
 */
export const INDEXNOW_KEY = "795c05d5f38c1f125a8b2f0c014d6ee4";
const HOST = "www.undergroundaquarium.com";

/** Send up to 10,000 full URLs per request (IndexNow's limit). Returns the HTTP statuses. */
export async function submitToIndexNow(urls: string[]): Promise<number[]> {
  const ours = [...new Set(urls)].filter((u) => u.startsWith(`https://${HOST}/`));
  const statuses: number[] = [];
  for (let i = 0; i < ours.length; i += 10000) {
    const res = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        host: HOST,
        key: INDEXNOW_KEY,
        keyLocation: `https://${HOST}/${INDEXNOW_KEY}.txt`,
        urlList: ours.slice(i, i + 10000),
      }),
    });
    statuses.push(res.status);
  }
  return statuses;
}
