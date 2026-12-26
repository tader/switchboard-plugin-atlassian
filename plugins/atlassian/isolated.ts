import { withJiraAgile } from './openapi.ts';

// Switchboard owns the credential, the approved destination and all HTTP requests.
export default function handle(_: unknown, args: any) {
  if (args.action === 'describe') return { name: 'Atlassian' };
  if (args.action === 'reference' && args.service === 'jira') {
    const { paths } = withJiraAgile(args.doc) as any;
    const additions: Record<string, object> = {};
    for (const [path, item] of Object.entries<any>(paths)) {
      const added = Object.entries(item).filter(([method]) => !args.doc.paths[path]?.[method]);
      if (added.length) additions[path] = Object.fromEntries(added);
    }
    return { add: { openapi: '3.0.0', info: { title: 'Jira Agile', version: '1' }, paths: additions } };
  }
  if (args.action !== 'account') throw Error('Unsupported request');
  const [user, identity] = args.profiles;
  if (args.method === 'oauth') {
    const input = String(args.site ?? '').trim().replace(/\/+$/, '');
    const wanted = !input || /^https:\/\//.test(input) ? input : 'https://' + input + (input.includes('.') ? '' : '.atlassian.net');
    const site = wanted ? user.find((r: any) => r.url.replace(/\/+$/, '') === wanted) : user[0];
    if (!site || !site.id) throw Error('No authorized site');
    const name = new URL(site.url).host.replace(/\.atlassian\.net$/, '');
    return { cloudId: site.id, site: site.url, account: { id: (identity?.account_id ?? 'user') + '@' + site.id,
      label: (identity?.email ?? identity?.name ?? 'Atlassian account') + ' (' + name + ')', avatarUrl: identity?.picture } };
  }
  const who = user.emailAddress ?? user.email ?? user.displayName ?? user.name ?? user.username ?? 'Account';
  const host = new URL(args.origin).host;
  return { account: { id: (user.accountId ?? user.key ?? user.name ?? who) + '@' + host,
    label: who + ' (' + host + ')', avatarUrl: user.avatarUrls?.['48x48'] } };
}
