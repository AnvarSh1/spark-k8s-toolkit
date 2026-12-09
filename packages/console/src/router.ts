type RouteHandler = (params: Record<string, string>) => void;

const routes: Array<{ pattern: RegExp; keys: string[]; handler: RouteHandler }> = [];

export function route(path: string, handler: RouteHandler) {
  const keys: string[] = [];
  const pattern = new RegExp(
    '^' + path.replace(/:(\w+)/g, (_, key) => { keys.push(key); return '([^/]+)'; }) + '$'
  );
  routes.push({ pattern, keys, handler });
}

export function navigate(path: string) {
  window.location.hash = path;
}

export function start() {
  const resolve = () => {
    const hash = window.location.hash.slice(1) || '/';
    for (const { pattern, keys, handler } of routes) {
      const match = hash.match(pattern);
      if (match) {
        const params: Record<string, string> = {};
        keys.forEach((key, i) => { params[key] = match[i + 1]; });
        handler(params);
        return;
      }
    }
  };

  window.addEventListener('hashchange', resolve);
  resolve();
}
