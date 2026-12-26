import { withBitbucketPaging } from './openapi.ts';

export default function handle(_: unknown, args: any) {
  if (args.action === 'describe') return { name: 'Bitbucket' };
  if (args.action === 'reference') {
    const { paths } = withBitbucketPaging(args.doc) as any;
    const append = [];
    for (const [path, item] of Object.entries<any>(paths)) {
      const params = item.get?.parameters?.slice(args.doc.paths[path].get?.parameters?.length ?? 0);
      if (params?.length) append.push({ path, parameters: params.map((p: any) => p.schema ? p : { ...p, schema: p }) });
    }
    return { append };
  }
  if (args.action !== 'account') throw Error('Unsupported request');
  const [user] = args.profiles;
  if (args.method === 'pat') {
    if (!Array.isArray(user?.values)) throw Error('Missing authenticated inbox');
    return { account: { label: (args.label || 'Bitbucket account') + ' (' + new URL(args.origin).host + ')' } };
  }
  if (!user?.uuid) throw Error('Missing account identity');
  return { account: { id: user.uuid, label: user.display_name ?? user.nickname ?? user.uuid, avatarUrl: user.links?.avatar?.href } };
}
