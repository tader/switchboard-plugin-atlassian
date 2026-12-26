import fs from 'node:fs/promises';
import path from 'node:path';

// Bind every test service to a synthetic transport before exercising the proxy.
export async function registerProfiles(load, dataDir, plugins) {
  const { isolatedPackage, saveDecision, approve } = await load('server/plugins/sandbox/approval.ts');
  const { profiles, profileServices } = await load('server/plugins/sandbox/host-profile.ts');
  const { localDispatch } = await load('server/plugins/sandbox/instance.ts');
  const { hostFields } = await load('server/plugins/sandbox/host-api.ts');
  const entries = [];
  for (const id of ['atlassian','bitbucket']) {
    const dir = path.join(dataDir, 'plugins', id);
    const manifest = JSON.parse(await fs.readFile(path.join(dir, 'plugin.json')));
    saveDecision(id, approve(isolatedPackage(dir,manifest), 'fixture', ['internet'], []));
  }
  await plugins.start();
  for (const id of ['atlassian','bitbucket']) {
    const plugin = plugins.get(id);
    const fields = hostFields(plugin);
    await plugins.saveSettings(id, { [fields[0].key]:'fixture-client', [fields[1].key]:'fixture-secret' });
    const pkg = isolatedPackage(plugin.dir, plugin.manifest);
    const bindings = profiles(pkg,'fixture-client');
    const transport = async (_grants, url, _signal, method, body, _cookie, _values, _stream, _upload, _check, headers) =>
      globalThis.fetch(url,{ method,body,headers });
    const services = await profileServices(pkg,new AbortController().signal,'fixture-client','fixture-secret',transport);
    for(const entry of services) localDispatch.set(plugins.service(entry.service.id), entry.dispatch);
    entries.push(...bindings);
  }
  return (service, method, values) => {
    const policy = entries.find(({ profile }) => profile.id===method && profile.service===service);
    return { id:policy.id, values:policy.bind(values) };
  };
}
