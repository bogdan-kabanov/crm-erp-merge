const BASE = 'https://test.ooobs.ru/api/v3';
const TOKEN = process.env.OOOBS_TOKEN || 'ooobs-task-2026';

async function fetchAll(src) {
  const out = [];
  let total = 1;
  for (let p = 1; p <= total; p++) {
    const r = await fetch(`${BASE}/${src}?page=${p}`, { headers: { 'X-Auth-Token': TOKEN } });
    if (!r.ok) throw new Error(`${src} page ${p}: ${r.status}`);
    const j = await r.json();
    total = j.total_pages;
    out.push(...j.items);
  }
  return out;
}

function normPhone(v) {
  if (v == null) return null;
  let d = String(v).replace(/\D/g, '');
  if (d.length === 11 && (d[0] === '8' || d[0] === '7')) d = d.slice(1);
  else if (d.length !== 10) return null;
  return '+7' + d;
}
const normEmail = (v) => {
  const e = String(v ?? '').trim().toLowerCase();
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e) ? e : null;
};

function build(crm, erp) {
  const recs = [];
  let dropped = 0;
  const add = (src, name, phones, emails, amount, ts) => {
    const ph = [...new Set(phones.map(normPhone).filter(Boolean))];
    const em = [...new Set(emails.map(normEmail).filter(Boolean))];
    if (!ph.length && !em.length) { dropped++; return; }
    recs.push({ src, name, ph, em, amount: Number(amount) || 0, ts: Date.parse(ts) || 0 });
  };
  for (const c of crm) {
    if (c.status === 'spam') { dropped++; continue; }
    add('crm', c.name, [c.phone], [c.email], c.amount, c.updated_at);
  }
  for (const c of erp) {
    add('erp', c.full_name, c.contacts?.phones || [], c.contacts?.emails || [], c.balance, c.changed);
  }

  const parent = recs.map((_, i) => i);
  const find = (x) => (parent[x] === x ? x : (parent[x] = find(parent[x])));
  const holders = new Map();
  recs.forEach((r, i) => {
    for (const k of [...r.ph, ...r.em]) {
      if (!holders.has(k)) holders.set(k, []);
      holders.get(k).push(i);
    }
  });
  const link = (ids) => ids.forEach((i) => (parent[find(i)] = find(ids[0])));
  // pass 1: contacts held by <=2 records are never service contacts
  for (const ids of holders.values()) if (ids.length <= 2) link(ids);
  // pass 2: a contact tying 3+ distinct clients is a shared/service one
  const shared = new Set();
  for (const [k, ids] of holders) {
    if (ids.length <= 2) continue;
    if (new Set(ids.map(find)).size >= 3) shared.add(k);
    else link(ids);
  }

  const groups = new Map();
  recs.forEach((r, i) => {
    const g = find(i);
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(r);
  });

  let clients = [...groups.values()].map((g) => {
    const latest = g.reduce((a, b) => (b.ts > a.ts ? b : a));
    const uniq = (f) => [...new Set(g.flatMap(f))].filter((k) => !shared.has(k)).sort();
    return {
      name: latest.name,
      phones: uniq((r) => r.ph),
      emails: uniq((r) => r.em),
      amount: g.reduce((s, r) => s + r.amount, 0),
      sources: [...new Set(g.map((r) => r.src))].sort(),
    };
  });
  const merged = recs.length - clients.length;
  clients = clients.filter((c) => c.amount >= 200).sort((a, b) => a.name.localeCompare(b.name));

  return {
    clients,
    stats: {
      crm_fetched: crm.length,
      erp_fetched: erp.length,
      records_dropped: dropped,
      duplicates_merged: merged,
      unique_clients: clients.length,
    },
    _shared: [...shared].sort(),
  };
}

async function run() {
  const [crm, erp] = await Promise.all([fetchAll('crm'), fetchAll('erp')]);
  return build(crm, erp);
}
module.exports = { run };
