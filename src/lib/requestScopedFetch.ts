/** Share a GET only within one operation, while giving each reader its own body. */
export function createRequestScopedFetch(
  fetcher: (url: string, init: RequestInit, marketCode?: string | null) => Promise<Response>
) {
  const requests = new Map<string, Promise<Response>>();
  return (url: string, init: RequestInit, marketCode?: string | null): Promise<Response> => {
    if ((init.method || "GET").toUpperCase() !== "GET") return fetcher(url, init, marketCode);
    const key = JSON.stringify([marketCode || "", url]);
    let response = requests.get(key);
    if (!response) {
      response = fetcher(url, init, marketCode);
      requests.set(key, response);
    }
    return response.then((result) => result.clone());
  };
}
