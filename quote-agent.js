/* SoundDepo Quote Agent: free, on-device language parser.
 * Turns what a mixer says or types into calculator field changes and commands.
 * No network, no AI service: plain pattern matching tuned to how location audio jobs get described.
 *
 *   QuoteAgent.parse("3 day doc in Atlanta, need a boom op and 4 IFBs", { now: new Date() })
 *   -> { set: { shootDays: 3, yourCity: 'atlanta', qtyBoomOp: 1, qtyIFB: 4, ... },
 *        inc: {}, actions: [], said: [...human readable changes], notes: [...] }
 */
(function (root) {
  'use strict';

  const NUM_WORDS = { zero:0, no:0, none:0, a:1, an:1, one:1, single:1, two:2, couple:2, pair:2, three:3, four:4, five:5, six:6, seven:7,
    eight:8, nine:9, ten:10, eleven:11, twelve:12, thirteen:13, fourteen:14, fifteen:15, sixteen:16, seventeen:17,
    eighteen:18, nineteen:19, twenty:20, thirty:30, forty:40, fifty:50, hundred:100 };

  const MARKET_ALIASES = [
    ['los-angeles',   /\b(los angeles|l\.a\.|la|hollywood|burbank)\b/],
    ['new-york',      /\b(new york( city)?|nyc|ny|manhattan|brooklyn|queens)\b/],
    ['atlanta',       /\b(atlanta|atl)\b/],
    ['chicago',       /\b(chicago|chi[- ]?town|chi)\b/],
    ['new-orleans',   /\b(new orleans|nola)\b/],
    ['san-francisco', /\b(san francisco|sf|bay area|oakland|san jose)\b/],
    ['austin',        /\baustin\b/],
    ['dallas',        /\b(dallas|dfw|fort worth)\b/],
    ['miami',         /\bmiami\b/],
    ['seattle',       /\bseattle\b/],
    ['nashville',     /\bnashville\b/],
    ['boston',        /\bboston\b/],
    ['philadelphia',  /\b(philadelphia|philly)\b/],
    ['denver',        /\bdenver\b/],
    ['hawaii',        /\b(hawaii|honolulu|maui|oahu)\b/],
    ['bangkok',       /\b(bangkok|thailand|bkk)\b/],
  ];

  // Gear: [qty field id, rate field id, singular label, plural label, pattern]
  // Order matters: more specific patterns first (slate before timecode box).
  const GEAR = [
    ['qtyBoomOp',      'rateBoomOp',      'boom op',        'boom ops',        /\b(boom[\s-]*op(erator)?s?|boom (person|people|guys?)|boomers?)\b/],
    ['qtyUtility',     'rateUtility',     'utility / A2',   'utilities / A2s', /\b(utility|utilities|a-?2s?|sound assistants?|second assistants? sound)\b/],
    ['qtyIFB',         'rateIFB',         'IFB headset',    'IFB headsets',    /\b(i\.?f\.?b\.?s?|ifbs?|comteks?|com[\s-]?teks?|eye f bs?)\b/],
    ['qtyHop',         'rateHop',         'camera hop',     'camera hops',     /\b((audio |camera )?hops?|scratch( tracks?)?|camera feeds?)\b/],
    ['qtySlate',       'rateSlate',       'TC slate',       'TC slates',       /\b((tc|timecode|time code|smart) slates?|slates?)\b/],
    ['qtyTCBox',       'rateTCBox',       'timecode box',   'timecode boxes',  /\b((timecode|time code|tc) (box(es)?|units?)|timecode|time code|tentacles?|sync box(es)?)\b/],
    ['qtyPlant',       'ratePlant',       'plant mic',      'plant mics',      /\b(plant( mics?)?|plants)\b/],
    ['qtyRecorder',    'rateRecorder',    'extra recorder', 'extra recorders', /\b((extra|second|backup|another|additional) (recorder|mixer)s?|recorders)\b/],
    ['qtyWireless',    'rateWireless',    'extra wireless channel', 'extra wireless channels', /\b((extra |additional )?wireless( channels?| mics?)?|channels?)\b/],
    ['qtyExpendables', 'rateExpendables', 'expendables',    'expendables',     /\b(expendables?|batteries)\b/],
  ];
  const LAV = /\b(lavs?|lavaliers?|lavalier mics?|wires?|wireless lavs?)\b/;

  const MONTHS = ['january','february','march','april','may','june','july','august','september','october','november','december'];
  const DAYS_OF_WEEK = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];

  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const titleCase = s => s.replace(/\s+/g, ' ').trim().replace(/\b([a-z])/g, (m, c) => c.toUpperCase());
  const clean = s => s.replace(/^[\s,:;-]+|[\s,.;:!?-]+$/g, '').replace(/\s+/g, ' ').trim();

  // Lowercase + number words to digits ("four ifbs" -> "4 ifbs"), keeping words like "a" when they aren't counts.
  function normalize(text) {
    let t = ' ' + text.toLowerCase().replace(/[’']/g, "'").replace(/(\d),(\d{3})/g, '$1$2') + ' ';
    t = t.replace(/\btwenty[\s-](one|two|three|four|five)\b/g, (m, u) => String(20 + NUM_WORDS[u]));
    t = t.replace(/\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\b/g, w => String(NUM_WORDS[w]));
    t = t.replace(/\b(a )?couple( of)?\b/g, '2').replace(/\ba pair of\b/g, '2');
    t = t.replace(/\$\s*(\d)/g, '$$$1');
    return t;
  }

  // How many of an item, from the words around it: "4 ifbs", "ifb x4", "no a2", "another boom op", "one more ifb"
  function quantityFor(t, m) {
    const before = t.slice(Math.max(0, m.index - 40), m.index);
    const after = t.slice(m.index + m[0].length, m.index + m[0].length + 20);
    const lastClause = before.split(/,|\band\b|\bplus\b|\bwith\b|\balso\b|\.|;/).pop();
    if (/\b(no|without|remove|drop|lose|cut|kill|zero|nix|take (off|out)|get rid of|don't need|dont need|scratch the)\b[^0-9]*$/.test(lastClause)) return { set: 0 };
    let n = lastClause.match(/(?:^|\s)(\d{1,2})\s*(?:x\s*)?(?:(?:extra|more|additional|total)\s+)?$/);
    if (/\b(another|one more|1 more|an extra|add an?)\s*$/.test(lastClause) && !n) return { inc: 1 };
    const more = lastClause.match(/(?:^|\s)(\d{1,2})\s+more\s*$/) || lastClause.match(/\badd\s+(\d{1,2})\s*(?:more\s*)?$/);
    if (more) return { inc: parseInt(more[1], 10) };
    if (/\b(1 less|one less|minus 1|minus one)\s*$/.test(lastClause)) return { inc: -1 };
    if (n) return { set: parseInt(n[1], 10) };
    const x = after.match(/^\s*(?:x|×|times)\s*(\d{1,2})\b/);
    if (x) return { set: parseInt(x[1], 10) };
    if (/\b(a|an|1)\s*$/.test(lastClause) || /^s?\b/.test(after)) return { set: 1 };
    return { set: 1 };
  }

  // "$800 a day", "at 800", "for 750" right after the item -> its rate
  function rateFor(t, m) {
    const after = t.slice(m.index + m[0].length, m.index + m[0].length + 30);
    const r = after.match(/^\s*(?:at|for|@|is|are|=)?\s*\$\s*(\d{2,5})|^\s*(?:at|for|@)\s+\$?(\d{2,5})|^\s*\$?(\d{2,5})\s*(?:a|\/|per)\s*day/);
    if (r) return parseInt(r[1] || r[2] || r[3], 10);
    return null;
  }

  function parseDate(t, now) {
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (/\btoday\b/.test(t)) return iso(today);
    if (/\btomorrow\b/.test(t)) { const d = new Date(today); d.setDate(d.getDate() + 1); return iso(d); }
    const dow = t.match(/\b(this|next|on)?\s*(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/);
    if (dow) {
      const target = DAYS_OF_WEEK.indexOf(dow[2]);
      const d = new Date(today);
      let diff = (target - d.getDay() + 7) % 7;
      if (diff === 0) diff = 7;
      if (dow[1] === 'next' && diff < 7) diff += 0; // "next friday" = the coming friday
      d.setDate(d.getDate() + diff);
      return iso(d);
    }
    const mon = new RegExp('\\b(' + MONTHS.map(m => m.slice(0, 3) + '(?:' + m.slice(3) + ')?').join('|') + ')\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s*(\\d{4}))?\\b').exec(t);
    if (mon) {
      const mi = MONTHS.findIndex(m => m.startsWith(mon[1].slice(0, 3)));
      let y = mon[3] ? parseInt(mon[3], 10) : today.getFullYear();
      let d = new Date(y, mi, parseInt(mon[2], 10));
      if (!mon[3] && d < today) d = new Date(y + 1, mi, parseInt(mon[2], 10));
      return iso(d);
    }
    const num = t.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
    if (num) {
      let y = num[3] ? parseInt(num[3], 10) : today.getFullYear();
      if (y < 100) y += 2000;
      let d = new Date(y, parseInt(num[1], 10) - 1, parseInt(num[2], 10));
      if (!num[3] && d < today) d = new Date(y + 1, d.getMonth(), d.getDate());
      return iso(d);
    }
    const nth = t.match(/\b(?:on )?the (\d{1,2})(?:st|nd|rd|th)\b/);
    if (nth) {
      let d = new Date(today.getFullYear(), today.getMonth(), parseInt(nth[1], 10));
      if (d < today) d = new Date(today.getFullYear(), today.getMonth() + 1, parseInt(nth[1], 10));
      return iso(d);
    }
    return null;
  }

  // Words that can't be a client or project name on their own
  const STOP_NAME = /^(the|a|an|my|our|this|that|it|me|us|him|her|them|\d+|days?|today|tomorrow|next|labor|kit|rate)$/i;

  function parse(text, ctx) {
    ctx = ctx || {};
    const now = ctx.now || new Date();
    const out = { set: {}, inc: {}, actions: [], said: [], notes: [] };
    if (!text || !text.trim()) return out;
    let raw = text.trim();

    // ── Spoken email: "john at northlight dot com" -> john@northlight.com ──
    raw = raw.replace(/\b([a-z0-9._-]+)\s+at\s+([a-z0-9-]+(?:\s+dot\s+[a-z0-9-]+)*)\s+dot\s+(com|net|org|co|io|tv|us|biz|film|media|studio)\b/gi,
      (m, u, d, tld) => `${u}@${d.replace(/\s+dot\s+/gi, '.')}.${tld}`.replace(/\s+/g, ''));
    const email = raw.match(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i);
    if (email) { out.set.clientEmail = email[0].toLowerCase(); out.said.push(`client email ${email[0].toLowerCase()}`); raw = raw.replace(email[0], ' '); }

    const t = normalize(raw);

    // ── Commands ──
    if (/\b(undo|take that back|go back|never ?mind|revert)\b/.test(t)) out.actions.push('undo');
    if (/\b(start over|new quote|start fresh|reset|clear (it|everything|all|the form))\b/.test(t)) out.actions.push('reset');
    if (/\b(help|what can you do|how does this work|examples?)\b/.test(t)) out.actions.push('help');
    const wantsSend = /\b(send|email|mail|shoot)\b.*\b(it|quote|this|over|them|him|her|out|pdf)\b|\bsend\b\s*$|^\s*(send|email)\s+(it|the quote)/.test(t)
      || /\b(send|email) (it|the quote|this) to\b/.test(t) || /^\s*send\b/.test(t);
    if (wantsSend) out.actions.push('send');
    else if (/\b(pdf|print|preview)\b/.test(t)) out.actions.push('pdf');
    if (/\b(what'?s the total|how much|total\??$|what does it come to|whats it come to|price check)\b/.test(t)) out.actions.push('total');

    // ── Days ──
    const dm = t.match(/\b(\d{1,3})\s*-?\s*(?:days?|day shoot)\b/) || t.match(/\b(?:days?)\s*(?:is|are|=|:)?\s*(\d{1,3})\b/);
    if (dm) { const d = Math.max(1, parseInt(dm[1], 10)); out.set.shootDays = d; out.said.push(`${d} day${d > 1 ? 's' : ''}`); }
    else if (/\b(a|1|single|one)\s*-?\s*day(er)?\b|\bday shoot\b/.test(t) && !/\bper day|a day\b(?!\s*shoot)/.test(t)) {
      if (/\b(single|1|one)\s*-?\s*day\b|\ba day shoot\b/.test(t)) { out.set.shootDays = 1; out.said.push('1 day'); }
    }
    if (/\b(12s|12 hour|12-hour|twelves)\b/.test(t)) out.notes.push('Rates are per 10-hour day. On 12s, hours 11 to 12 bill at 1.5× per your overtime terms.');

    // ── Market / city ──
    for (const [id, re] of MARKET_ALIASES) {
      const mm = t.match(re);
      if (mm) {
        if (id === 'los-angeles' && mm[0] === 'la' && !/\b(in|to|out of|from|at)\s+la\b|^\s*la\b/.test(t)) continue;
        if (id === 'new-york' && mm[0] === 'ny' && !/\b(in|to|out of|from|at)\s+ny\b/.test(t)) continue;
        if (id === 'chicago' && mm[0] === 'chi' && !/\b(in|to|out of|from|at)\s+chi\b/.test(t)) continue;
        out.set.yourCity = id; out.said.push(`${id.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase())} market`);
        break;
      }
    }

    // ── Labor / kit / day rate ──
    const labor = t.match(/\b(?:labor|labour)\s*(?:rate)?\s*(?:is|at|of|=|to)?\s*\$?(\d{2,5})\b/) || t.match(/\$?(\d{2,5})\s*(?:for|on)?\s*(?:the\s*)?(?:labor|labour)\b/);
    if (labor) { out.set.rateLabor = parseInt(labor[1], 10); out.said.push(`labor $${labor[1]}`); }
    const kit = t.match(/\bkit\s*(?:rate|rental|fee)?\s*(?:is|at|of|=|to)?\s*\$?(\d{2,5})\b/) || t.match(/\$?(\d{2,5})\s*(?:for|on)?\s*(?:the\s*)?kit\b/);
    if (kit) { out.set.rateKit = parseInt(kit[1], 10); out.said.push(`kit $${kit[1]}`); }
    const dayRate = t.match(/\bday rate\s*(?:is|at|of|=|to)?\s*\$?(\d{3,5})\b/);
    if (dayRate && !labor) { out.dayRate = parseInt(dayRate[1], 10); }

    // ── Gear ──
    const taken = [];
    for (const [qid, rid, one, many, re] of GEAR) {
      const g = new RegExp(re.source, 'g');
      let m;
      while ((m = g.exec(t))) {
        if (taken.some(([a, b]) => m.index < b && m.index + m[0].length > a)) continue;
        // "boom" alone is the included boom mic, "mixer" alone is the person: patterns above already avoid those
        if (qid === 'qtyWireless' && /\bwireless lavs?\b/.test(t.slice(m.index, m.index + 16))) continue;
        taken.push([m.index, m.index + m[0].length]);
        const q = quantityFor(t, m);
        const rate = rateFor(t, m);
        if (rate !== null && rate > 25) {
          out.set[rid] = rate; out.said.push(`${one} at $${rate}/day`);
          // a price was given; only change quantity if a count was also given or none is set yet
          if (q.set !== undefined && q.set !== 1) { out.set[qid] = Math.min(25, q.set); }
          else if (!(qid in out.set)) out.ensure = Object.assign(out.ensure || {}, { [qid]: 1 });
        } else if (q.inc !== undefined) {
          out.inc[qid] = (out.inc[qid] || 0) + q.inc;
          out.said.push(`${q.inc > 0 ? '+' : ''}${q.inc} ${Math.abs(q.inc) === 1 ? one : many}`);
        } else {
          const n = Math.min(25, q.set);
          out.set[qid] = n;
          out.said.push(n === 0 ? `no ${many}` : `${n} ${n === 1 ? one : many}`);
        }
        break;
      }
    }
    // Lavs: base kit includes 2; anything above becomes extra wireless channels
    const lm = new RegExp(LAV.source, 'g').exec(t);
    if (lm && !('qtyWireless' in out.set) && !('qtyWireless' in out.inc)) {
      const q = quantityFor(t, lm);
      if (q.inc !== undefined) { out.inc.qtyWireless = (out.inc.qtyWireless || 0) + q.inc; out.said.push(`+${q.inc} lav${q.inc > 1 ? 's' : ''}`); }
      else if (q.set !== undefined && q.set > 0) {
        const extra = Math.max(0, q.set - 2);
        out.set.qtyWireless = extra;
        out.said.push(`${q.set} lavs${extra ? ` (${extra} extra wireless channel${extra > 1 ? 's' : ''})` : ' (included)'}`);
      } else if (q.set === 0) { out.set.qtyWireless = 0; out.said.push('no extra lavs'); }
    }

    // ── Travel ──
    const miles = t.match(/\b(\d{1,4})\s*(?:miles?|mi)\b/);
    if (miles) { out.set.transMiles = parseInt(miles[1], 10); out.said.push(`${miles[1]} miles`); }
    const park = t.match(/\$?(\d{1,4})\s*(?:for|in|of)?\s*parking\b/) || t.match(/\bparking\s*(?:is|of|at|=)?\s*\$?(\d{1,4})\b/);
    if (park) { out.set.rateParking = parseInt(park[1], 10); out.said.push(`$${park[1]} parking`); }
    const ride = t.match(/\$?(\d{1,4})\s*(?:for|in|of)?\s*(?:rideshare|uber|lyft|ride share)\b/) || t.match(/\b(?:rideshare|uber|lyft|ride share)\s*(?:is|of|at|=)?\s*\$?(\d{1,4})\b/);
    if (ride) { out.set.rateRideshare = parseInt(ride[1], 10); out.said.push(`$${ride[1]} rideshare`); }

    // ── Date ──
    const date = parseDate(t, now);
    if (date) { out.set.shootDate = date; out.said.push(`shooting ${date}`); }

    // ── Names (from the original casing) ──
    const end = '(?=\\s*(?:,|\\.|;|!|\\?|$|\\band\\b|\\bon\\b|\\bin\\b|\\bat\\b|\\bfor\\b|\\bwith\\b|\\bneeds?\\b|\\bshooting\\b|\\bstarting\\b|\\bemail\\b|\\b\\d))';
    const grab = re => { const m = raw.match(re); return m ? clean(m[1]) : null; };
    let client = grab(new RegExp('\\b(?:client|production company|prod co|company)\\s*(?:is|=|:|name is)?\\s+([^,.;]+?)' + end, 'i'));
    if (!client) {
      // "for Northlight Films" (capitalized, not a number/day/market)
      const m = raw.match(/\bfor\s+((?:[A-Z][\w&'.-]*\s?){1,4})/);
      if (m && !/^(The )?(Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|May|June|July|August|September|October|November|December|Today|Tomorrow)\b/.test(m[1])) client = clean(m[1]);
    }
    if (client && !STOP_NAME.test(client) && client.length <= 60) { out.set.clientName = client; out.said.push(`client ${client}`); }
    let project = grab(new RegExp('\\b(?:project|production|show|job|spot)\\s*(?:is|=|:|name is|called|named|titled)\\s+([^,.;]+?)' + end, 'i'))
               || grab(new RegExp('\\b(?:called|named|titled)\\s+["“]?([^,.;"”]+?)["”]?' + end, 'i'));
    if (project && !STOP_NAME.test(project) && project.length <= 80) { out.set.projectName = project; out.said.push(`project ${project}`); }
    const loc = grab(new RegExp('\\b(?:location|address|shooting at|shoot at|set is at|we\'?re at)\\s*(?:is|=|:)?\\s+([^,;]+?)(?=\\s*(?:,|;|$|\\band\\b|\\bon\\b|\\bfor\\b|\\bwith\\b))', 'i'));
    if (loc && loc.length <= 80) { out.set.shootLocation = loc; out.said.push(`location ${loc}`); }

    // ── Notes ──
    const note = raw.match(/\b(?:add (?:a )?note|note)\s*[:,-]?\s+(.+)$/i);
    if (note) { out.set.quoteNotes = clean(note[1]); out.said.push('note added'); }

    return out;
  }

  // Anything recognized at all?
  function understood(r) {
    return Object.keys(r.set).length + Object.keys(r.inc).length + r.actions.length + (r.dayRate ? 1 : 0) + Object.keys(r.ensure || {}).length > 0;
  }

  const QuoteAgent = { parse, understood, normalize, MARKET_ALIASES, GEAR };
  root.QuoteAgent = QuoteAgent;
  if (typeof module !== 'undefined' && module.exports) module.exports = QuoteAgent;
})(typeof globalThis !== 'undefined' ? globalThis : this);
