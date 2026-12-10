const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, '');
if (!key || !base) throw new Error('Missing Supabase server configuration');
const headers = { apikey: key, 'content-type': 'application/json' };
if (!key.startsWith('sb_secret_')) headers.authorization = `Bearer ${key}`;
async function api(path, options = {}) {
  const response = await fetch(`${base}/rest/v1/${path}`, { ...options, headers: { ...headers, ...options.headers } });
  if (!response.ok) throw new Error(`Database request failed (${response.status}): ${(await response.text()).slice(0, 300)}`);
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}
const fields = 'id,member_number,name,title,rank,crypti_rank,lifetime_points,available_points,bayo_coins,gate_keys,links,created_at,updated_at';
const rows = await api(`members?select=${fields}&member_number=eq.33363&deleted_at=is.null`);
if (rows.length !== 1 || rows[0].name.toLowerCase() !== 'theclockworkoracle') throw new Error('Expected exactly TheClockworkOracle #33363; no changes made');
const member = rows[0];
const roles = await api(`member_roles?select=role&member_id=eq.${member.id}`);
const posts = await api(`posts?select=id,category&author_member_id=eq.${member.id}&deleted_at=is.null`);
console.log(JSON.stringify({ member: member.member_number, name: member.name, title: member.title, rank: member.rank, cryptiRank: member.crypti_rank, lifetimePoints: member.lifetime_points, availablePoints: member.available_points, coins: member.bayo_coins, tokens: member.links?._bayoTokens ?? 0, gateKeys: member.gate_keys, roles: roles.map(row => row.role), realPostCount: posts.length, createdAt: member.created_at }, null, 2));
if (process.argv.includes('--apply')) {
  if (member.links?._clockworkOracleGrant) {
    console.log('Already provisioned; no repeat balance grant.');
  } else {
    const now = new Date().toISOString();
    // Benchmark: 1,250 gate tokens + 50 wallet tokens = 650,000 points;
    // 500 wallet coins = 50,000 points; 100,000 points remain available.
    // The graduation milestone's 50 tokens pay the 50-token graduation cost.
    // IMPOSSIBLE is a separate authorized badge, not fabricated earned trillions.
    const patch = {
      rank: 'graduation', crypti_rank: 'oracle', graduation_milestone_at: now,
      lifetime_points: 800000, available_points: 100000, bayo_coins: 500,
      gate_keys: [...new Set([...(member.gate_keys ?? []), 'crypti-plus', 'instant-rank-promotion', 'instant-rank-promotion-ii', 'oracle-badge', 'impossible-badge'])],
      links: {
        ...member.links, _bayoTokens: 50, _lifetimeBayoTokens: 1350,
        _clockworkOracleGrant: { at: now, kind: 'owner-authorized-provisioning',
          benchmarkPoints: 800000, gateTokenCost: 1250, graduationTokens: 50,
          previous: { rank: member.rank, cryptiRank: member.crypti_rank,
            points: member.lifetime_points, available: member.available_points,
            coins: member.bayo_coins, tokens: member.links?._bayoTokens ?? 0,
            lifetimeTokens: member.links?._lifetimeBayoTokens ?? 0, gateKeys: member.gate_keys },
          note: 'Provisioning balances and badges; no activity or authorship fabricated.' },
      }, updated_at: now,
    };
    const changed = await api(`members?id=eq.${member.id}&updated_at=eq.${encodeURIComponent(member.updated_at)}&select=id`, {
      method: 'PATCH', headers: { Prefer: 'return=representation' }, body: JSON.stringify(patch),
    });
    if (changed.length !== 1) throw new Error('Account changed during review. Reinspect before applying.');
  }
  await api('member_roles?on_conflict=member_id,role', {
    method: 'POST', headers: { Prefer: 'resolution=ignore-duplicates,return=minimal' },
    body: JSON.stringify({ member_id: member.id, role: 'admin' }),
  });
  console.log('Provisioned author rank, IMPOSSIBLE badge and full admin powers. No content created.');
}
