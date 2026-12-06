// Aim Coach agent, step 1: detect the signed-in player from the local Riot Client
// and pull their recent matches. No API keys: uses the Riot Client's own local session.
// Tokens are only kept in memory and never printed or saved.
const fs = require('fs');
const https = require('https');
const path = require('path');

const LOCKFILE = path.join(process.env.LOCALAPPDATA, 'Riot Games', 'Riot Client', 'Config', 'lockfile');

function local(port, pass, p) {
  return new Promise((resolve, reject) => {
    https.get({ host: '127.0.0.1', port, path: p, rejectUnauthorized: false,
      headers: { Authorization: 'Basic ' + Buffer.from('riot:' + pass).toString('base64') } }, res => {
      let d = ''; res.on('data', c => d += c);
      res.on('end', () => { try { resolve({ status: res.statusCode, body: JSON.parse(d || 'null') }) } catch { resolve({ status: res.statusCode, body: d }) } });
    }).on('error', reject);
  });
}

async function remote(url, headers) {
  const r = await fetch(url, { headers });
  if (!r.ok) throw new Error(`${r.status} from ${new URL(url).host}${new URL(url).pathname}`);
  return r.json();
}

const SHARD = { ap: 'ap', eu: 'eu', na: 'na', latam: 'na', br: 'na', kr: 'kr', pbe: 'pbe' };

async function main() {
  if (!fs.existsSync(LOCKFILE)) throw new Error('Riot Client is not running. Open it and sign in.');
  const [, , port, pass] = fs.readFileSync(LOCKFILE, 'utf8').split(':');

  const sess = await local(port, pass, '/chat/v1/session');
  if (sess.status !== 200 || !sess.body?.puuid) throw new Error('Riot Client is open but no one is signed in.');
  const { game_name, game_tag, puuid } = sess.body;

  const ent = await local(port, pass, '/entitlements/v1/token');
  if (ent.status !== 200) throw new Error('Could not read the Riot Client session.');

  let region = null;
  const ext = await local(port, pass, '/product-session/v1/external-sessions');
  if (ext.status === 200 && ext.body) {
    for (const s of Object.values(ext.body)) {
      const a = (s?.launchConfiguration?.arguments || []).find(x => x.startsWith('-ares-deployment='));
      if (a) region = a.split('=')[1];
    }
  }
  if (!region) {
    const rl = await local(port, pass, '/riotclient/region-locale');
    region = (rl.body?.region || 'ap').toLowerCase();
  }
  const shard = SHARD[region] || region;

  const ver = await remote('https://valorant-api.com/v1/version');
  const H = {
    Authorization: 'Bearer ' + ent.body.accessToken,
    'X-Riot-Entitlements-JWT': ent.body.token,
    'X-Riot-ClientVersion': ver.data.riotClientVersion,
    'X-Riot-ClientPlatform': Buffer.from(JSON.stringify({ platformType: 'PC', platformOS: 'Windows', platformOSVersion: '10.0.19042.1.256.64bit', platformChipset: 'Unknown' })).toString('base64'),
  };

  console.log(`Detected: ${game_name}#${game_tag}  (region ${region}, shard ${shard})`);

  const hist = await remote(`https://pd.${shard}.a.pvp.net/match-history/v1/history/${puuid}?startIndex=0&endIndex=5`, H);
  const agents = Object.fromEntries((await remote('https://valorant-api.com/v1/agents?isPlayableCharacter=true')).data.map(a => [a.uuid.toLowerCase(), a.displayName]));
  console.log(`Recent matches: ${hist.History.length}`);

  const out = [];
  for (const h of hist.History) {
    const m = await remote(`https://pd.${shard}.a.pvp.net/match-details/v1/matches/${h.MatchID}`, H);
    const me = m.players.find(p => p.subject === puuid);
    const names = Object.fromEntries(m.players.map(p => [p.subject, `${p.gameName || '?'}${p.subject === puuid ? ' (you)' : ''}`]));
    const agentOf = Object.fromEntries(m.players.map(p => [p.subject, agents[(p.characterId || '').toLowerCase()] || '?']));
    let head = 0, body = 0, legs = 0; const fights = [];
    for (const r of m.roundResults || []) {
      for (const ps of r.playerStats) {
        if (ps.subject === puuid) for (const d of ps.damage || []) { head += d.headshots; body += d.bodyshots; legs += d.legshots }
        for (const k of ps.kills || []) {
          if (k.killer === puuid || k.victim === puuid) fights.push({
            round: r.roundNum + 1, t: Math.round(k.timeSinceRoundStartMillis / 1000), gameMs: k.timeSinceGameStartMillis,
            result: k.killer === puuid ? 'KILL' : 'DEATH',
            vs: k.killer === puuid ? `${names[k.victim]} (${agentOf[k.victim]})` : `${names[k.killer]} (${agentOf[k.killer]})`,
            weapon: k.finishingDamage?.damageType, item: k.finishingDamage?.damageItem,
          });
        }
      }
    }
    fights.sort((a, b) => a.round - b.round || a.t - b.t);
    const map = (m.matchInfo.mapId || '').split('/').pop();
    const won = m.teams?.find(t => t.teamId === me.teamId)?.won;
    const hits = head + body + legs;
    const summary = { matchId: h.MatchID, gameStartMillis: m.matchInfo.gameStartMillis, date: new Date(m.matchInfo.gameStartMillis).toLocaleString(), mode: m.matchInfo.queueID || m.matchInfo.gameMode,
      map, agent: agentOf[puuid], result: won ? 'Win' : 'Loss', kills: me.stats.kills, deaths: me.stats.deaths, assists: me.stats.assists,
      rounds: m.roundResults?.length, headPct: hits ? +(head / hits * 100).toFixed(1) : 0, bodyPct: hits ? +(body / hits * 100).toFixed(1) : 0, legPct: hits ? +(legs / hits * 100).toFixed(1) : 0, hits, fights };
    out.push(summary);
    console.log(`\n${summary.date} | ${summary.mode} | ${map} | ${summary.agent} | ${summary.result} | ${summary.kills}/${summary.deaths}/${summary.assists} | head ${summary.headPct}% body ${summary.bodyPct}% legs ${summary.legPct}% (${hits} hits)`);
  }
  if (out[0]) {
    console.log(`\nFight timeline, latest match (${out[0].map}):`);
    for (const f of out[0].fights) console.log(`  R${String(f.round).padStart(2)} ${String(f.t).padStart(3)}s  ${f.result.padEnd(5)} vs ${f.vs}`);
  }
  fs.writeFileSync(path.join(__dirname, '..', 'data', 'matches.json'), JSON.stringify({ player: `${game_name}#${game_tag}`, region, matches: out }, null, 2));
  console.log('\nSaved to data/matches.json');
}

main().catch(e => { console.error('Error:', e.message); process.exit(1); });
