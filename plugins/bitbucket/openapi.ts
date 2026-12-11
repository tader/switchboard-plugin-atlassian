/** Objects bypass core's URL cache; keep a shared 24-hour document and coalesce loads.
 * Returning the URL on failure preserves core's disk-cache and error handling. */
export function specLoader(url: string, transform: (doc: any) => object) {
  let cached: { doc: object; at: number } | undefined;
  let pending: Promise<object | string> | undefined;
  return (): Promise<object | string> => {
    if (cached && Date.now() - cached.at < 24 * 3600_000) return Promise.resolve(cached.doc);
    if (!pending) pending = (async () => {
      try {
        const response = await fetch(url, {
          headers: { accept: 'application/json', 'user-agent': 'switchboard' },
          signal: AbortSignal.timeout(60_000),
        });
        if (!response.ok) return url;
        const source = await response.json();
        if (!source || typeof source.paths !== 'object' || !source.paths) return url;
        const doc = transform(source);
        cached = { doc, at: Date.now() };
        return doc;
      } catch { return url; }
    })().finally(() => { pending = undefined; });
    return pending;
  };
}

/** Resolve local references only, with bounded traversal for recursive schemas. */
function resolve(doc: any, node: any): any {
  const seen = new Set();
  while (node?.$ref) {
    if (!node.$ref.startsWith('#/') || seen.has(node)) return undefined;
    seen.add(node);
    node = node.$ref.slice(2).split('/').reduce((value: any, key: string) =>
      value?.[decodeURIComponent(key).replace(/~1/g, '/').replace(/~0/g, '~')], doc);
  }
  return node;
}

function paginated(doc: any, schema: any, seen = new Set<any>()): boolean {
  const node = resolve(doc, schema);
  if (!node || seen.has(node)) return false;
  const next = new Set(seen).add(node);
  return !!(node.properties?.values || node.properties?.next) ||
    ['allOf', 'oneOf', 'anyOf'].some(key => node[key]?.some((part: any) => paginated(doc, part, next)));
}

// Only known collection routes; detail, source-file and action routes are excluded.
const COLLECTION = /^(?:\/2\.0)?(?:\/repositories\/\{[^/]+\}|\/repositories\/\{[^/]+\}\/\{[^/]+\}\/(?:pullrequests|pipelines|issues|commits|downloads|forks|watchers|hooks)|\/repositories\/\{[^/]+\}\/\{[^/]+\}\/refs\/(?:branches|tags)|\/workspaces)\/?$/;

export function withBitbucketPaging(source: any): object {
  const doc = structuredClone(source);
  for (const [path, raw] of Object.entries<any>(doc.paths)) {
    const item = resolve(doc, raw);
    const op = item?.get;
    if (!op) continue;
    const isPage = Object.entries<any>(op.responses ?? {}).some(([status, rawResponse]) => {
      if (!/^2/.test(status)) return false;
      const response = resolve(doc, rawResponse);
      return paginated(doc, response?.schema) || Object.values<any>(response?.content ?? {})
        .some(media => paginated(doc, media.schema));
    });
    if (!isPage && !COLLECTION.test(path)) continue;
    const parameters = [...(item.parameters ?? []), ...(op.parameters ?? [])].map(param => resolve(doc, param));
    for (const name of ['pagelen', 'page']) {
      if (parameters.some(param => param?.in === 'query' && param.name === name)) continue;
      const schema = { type: 'integer', ...(name === 'pagelen' ? { minimum: 10, maximum: 100 } : {}) };
      (op.parameters ??= []).push({
        name, in: 'query', required: false,
        description: name === 'pagelen' ? 'Number of results per page (10–100).' : 'Page number.',
        ...(doc.swagger ? schema : { schema }),
      });
    }
  }
  return doc;
}
