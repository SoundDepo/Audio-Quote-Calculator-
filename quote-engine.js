/* SoundDepo Quote Engine
 * The single source of truth for quote math. Pure functions, no DOM.
 * Used by the web calculator / iOS app (window.QuoteEngine) and anything else
 * that needs to build a quote (future agent, Siri intents, MCP, Edge Functions).
 *
 *   QuoteEngine.calcQuote({ market: 'atlanta', days: 3, qtyBoomOp: 1, lavs: 6 })
 *   -> { inputs, lines, dayRate, grandTotal, perDay, transTotal, gear, market }
 */
(function (root) {
  'use strict';

  // ── Market data ──
  const MARKETS = [
    {
      id: 'los-angeles', name: 'Los Angeles, CA', tier: 1, tierLabel: 'Major Market',
      floor: 1200, std: 1600, top: 2500,
      laborFloor: 750, laborStd: 950, kitFloor: 450, kitStd: 650,
      union: 'IATSE Local 695. Union scale $2,200 to $3,000+ per day (labor + kit)',
      notes: 'Largest production market in the US. Streaming, studio, and commercial money is real. Community surveys place $1,600 per day as a solid working rate. Non union commercial labor is commonly reported at $1,100 to $1,200. Indie productions typically operate on tighter budgets.',
      tips: ['Non union commercial labor commonly reported at $1,100 to $1,200. Narrative and doc typically starts at $950', 'Kit rental is reported as a separate line item on union and studio work in this market', 'Boom op is typically a separate hire and billed separately on scripted productions', 'Experienced mixers in this market report getting OT terms confirmed in writing before call time']
    },
    {
      id: 'new-york', name: 'New York City, NY', tier: 1, tierLabel: 'Major Market',
      floor: 1250, std: 1600, top: 2400,
      laborFloor: 750, laborStd: 950, kitFloor: 500, kitStd: 650,
      union: 'IATSE Local 52. Union scale $2,000 to $2,800+ per day (labor + kit)',
      notes: 'One of the highest rate markets in the country. Non union commercial labor is commonly reported at $900 to $950 per 10hr. Non union commercial work pushes $1,150 per 10hr. Timecode is typically billed as a separate line item in this market.',
      tips: ['Non union commercial labor commonly reported starting at $1,150. Job type affects rate', 'Timecode boxes and slates are typically billed as separate line items in this market', 'Kit rental is reported as a separate line item on union and studio jobs', 'Out of town productions in this market are reported to have strong budgets']
    },
    {
      id: 'atlanta', name: 'Atlanta, GA', tier: 2, tierLabel: 'Growth Market',
      floor: 900, std: 1200, top: 1800,
      laborFloor: 550, laborStd: 750, kitFloor: 350, kitStd: 450,
      union: 'IATSE Local 479. active on major studio and streaming productions',
      notes: 'Georgia tax incentives bring major studio production. Marvel, Netflix, HBO. Productions with a GA tax credit typically have full budgets. Community surveys reflect this in the reported rates for studio and streaming work.',
      tips: ['Studio and streaming productions in ATL are reported to carry budgets comparable to LA', 'GA tax credit productions have met budget thresholds to qualify. Rates reflect that', 'Reality TV is a significant part of this market. Experienced mixers confirm rates upfront', 'Local knowledge of ATL locations and logistics is a factor experienced mixers report pricing in']
    },
    {
      id: 'chicago', name: 'Chicago, IL', tier: 2, tierLabel: 'Established Market',
      floor: 1100, std: 1500, top: 1900,
      laborFloor: 650, laborStd: 900, kitFloor: 450, kitStd: 600,
      union: 'IATSE Local 476',
      notes: 'Strong commercial and narrative market with an established rate culture. Community surveys report $900 labor / $600 kit as the standard for established mixers in this market.',
      tips: ['$900/$600 is the community reported standard for established Chicago mixers', 'Commercial jobs in this market are reported to support $1,000+ labor on spots', 'Timecode is typically billed as a separate line item in this market', 'Streaming productions shooting in IL are reported to pay at or near LA rates']
    },
    {
      id: 'new-orleans', name: 'New Orleans, LA', tier: 2, tierLabel: 'Incentive Market',
      floor: 850, std: 1100, top: 1600,
      laborFloor: 525, laborStd: 675, kitFloor: 325, kitStd: 425,
      union: 'IATSE Local 478',
      notes: 'Louisiana tax incentives drive major studio production year-round. Local knowledge of permits, locations, contacts, and climate conditions is a distinct advantage that experienced mixers report factoring into their rates.',
      tips: ['Productions that flew a producer from LA are reported to carry budgets comparable to LA', 'Local NOLA location and logistics knowledge is a differentiator experienced mixers report pricing in', 'Heat, humidity, and location access are real operational factors in this market', 'Local crew expertise is reported as a meaningful advantage over out of town crews']
    },
    {
      id: 'san-francisco', name: 'San Francisco / Bay Area', tier: 2, tierLabel: 'Tech Market',
      floor: 1100, std: 1500, top: 2200,
      laborFloor: 675, laborStd: 925, kitFloor: 425, kitStd: 575,
      union: 'IATSE Local 16',
      notes: 'One of the highest costs of living in the country. Tech company video budgets are typically a small fraction of their operating budgets. Community surveys in this market reflect rates comparable to LA.',
      tips: ['Tech clients in this market are reported to have strong production budgets', 'Startup funding rounds typically include budget for professional video production', 'SF cost of living is among the highest in the country. Community surveys reflect rates comparable to LA', 'Corporate and branded content is the dominant work type and is reported to pay well']
    },
    {
      id: 'austin', name: 'Austin, TX', tier: 2, tierLabel: 'Growing Market',
      floor: 850, std: 1100, top: 1600,
      laborFloor: 525, laborStd: 675, kitFloor: 325, kitStd: 425,
      union: 'Mostly non union. Some IATSE work on larger productions',
      notes: 'Austin\'s cost of living has risen significantly. SXSW, F1, and tech brands bring strong production budgets. Music industry work typically operates on tighter budgets. Community surveys reflect the difference by job type.',
      tips: ['SXSW and F1 season sees peak demand. Community surveys show higher rates during this period', 'Tech and branded content clients in Austin are reported to have strong production budgets', 'Music industry work is reported to carry tighter budgets than commercial or tech work in this market', 'Austin cost of living increases are reflected in community reported rates over recent years']
    },
    {
      id: 'dallas', name: 'Dallas / Fort Worth, TX', tier: 3, tierLabel: 'Regional Market',
      floor: 1350, std: 1650, top: 2000,
      laborFloor: 800, laborStd: 1050, kitFloor: 550, kitStd: 600,
      union: 'Mostly non union market',
      notes: 'Strong corporate and commercial market. DFW is home to some of the largest corporate HQs in the country with real video production budgets. Itemized audio quotes are less common here. Presenting one clearly communicates professional value.',
      tips: ['Corporate HQ clients in this market are reported to have real production budgets', 'An itemized quote showing labor + kit clearly communicates what professional audio services include', 'Commercial work is reported to pay better than corporate event video in this market', 'Out of town studio productions typically reflect their home market rates']
    },
    {
      id: 'miami', name: 'Miami / South Florida', tier: 3, tierLabel: 'Regional Market',
      floor: 850, std: 1100, top: 1600,
      laborFloor: 525, laborStd: 675, kitFloor: 325, kitStd: 425,
      union: 'IATSE Local 500',
      notes: 'Miami is a gateway market for Latin American and international productions. These productions often carry solid budgets and are accustomed to professional rates. Music video work typically operates at lower budgets. Community surveys reflect the difference.',
      tips: ['International productions coming through Miami are reported to carry strong budgets', 'Spanish-language production is a significant and growing part of this market', 'Music video work is reported to carry tighter budgets than commercial or narrative work here', 'Reality TV is a significant work type in Miami. Experienced mixers report confirming rates upfront']
    },
    {
      id: 'seattle', name: 'Seattle, WA', tier: 3, tierLabel: 'Regional Market',
      floor: 950, std: 1250, top: 1800,
      laborFloor: 575, laborStd: 775, kitFloor: 375, kitStd: 475,
      union: 'IATSE Local 488',
      notes: 'Seattle has a high cost of living and a strong tech economy. Amazon, Microsoft, and outdoor brands are the primary clients. Streaming productions, especially Amazon, are reported to pay at or above LA rates.',
      tips: ['Amazon and streaming productions in this market are reported to pay LA scale', 'Tech clients in Seattle are reported to have strong production budgets', 'Outdoor and adventure work involves real logistical challenges. Experienced mixers report pricing these in', 'Community surveys in this market reflect rates above what indie productions typically offer']
    },
    {
      id: 'nashville', name: 'Nashville, TN', tier: 3, tierLabel: 'Regional Market',
      floor: 900, std: 1400, top: 1800,
      laborFloor: 800, laborStd: 850, kitFloor: 500, kitStd: 550,
      union: 'Mostly non union market',
      notes: 'Nashville is growing fast and community surveys reflect that growth. Music industry work typically carries tighter budgets. Branded content, corporate, and TV production are reported to pay better and are a growing part of the market.',
      tips: ['Music industry work is reported to carry tighter budgets than branded or corporate work here', 'Branded content and corporate clients in Nashville are reported to pay significantly better', 'Nashville\'s growth has increased demand for experienced professional crew', 'Community surveys show branded and TV work paying well above music industry rates in this market']
    },
    {
      id: 'boston', name: 'Boston, MA', tier: 3, tierLabel: 'Regional Market',
      floor: 950, std: 1250, top: 1800,
      laborFloor: 575, laborStd: 775, kitFloor: 375, kitStd: 475,
      union: 'IATSE Local 481',
      notes: 'Boston has a strong academic, medical, and commercial production ecosystem. Pharma and biotech clients are reported to have substantial video budgets. New England productions frequently draw from the Boston crew base.',
      tips: ['Pharma and biotech clients are reported to have strong budgets and high production standards', 'Academic work is reported to carry more modest budgets than pharma or commercial work', 'New England weather is genuinely unpredictable. Experienced mixers report kill fees as standard', 'Boston serves as a regional crew hub. Local availability is a reported factor in rate discussions']
    },
    {
      id: 'philadelphia', name: 'Philadelphia, PA', tier: 3, tierLabel: 'Regional Market',
      floor: 850, std: 1100, top: 1600,
      laborFloor: 525, laborStd: 675, kitFloor: 325, kitStd: 425,
      union: 'IATSE Local 52 (covers NY, NJ, CT, and eastern PA)',
      notes: 'Productions choose Philly over NYC primarily to save on location costs. Community surveys reflect that crew rates remain consistent with the broader regional market. Pharma and medical clients are a strong and financially strong segment here.',
      tips: ['Productions saving on Philly location costs are reported to carry full crew budgets', 'Location cost savings are reported as separate from crew rate expectations in this market', 'Pharma and medical production is a strong and reliable work segment in Philadelphia', 'Proximity to NYC is reflected in community reported rates for this market']
    },
    {
      id: 'denver', name: 'Denver / Colorado', tier: 3, tierLabel: 'Regional Market',
      floor: 800, std: 1050, top: 1500,
      laborFloor: 500, laborStd: 650, kitFloor: 300, kitStd: 400,
      union: 'Mostly non union market',
      notes: 'Outdoor brands, ski industry, adventure sports, and a growing tech scene. Colorado productions often involve remote locations and challenging conditions. Community surveys reflect these operational factors in reported rates.',
      tips: ['Outdoor and adventure brands are reported to pay well for on location expertise', 'Altitude, terrain, extreme weather, and remote access are operational factors experienced mixers report pricing in', 'Denver\'s tech scene is growing. Corporate and branded content is reported to pay well', 'Travel time to mountain locations is typically factored into rates by experienced mixers in this market']
    },
    {
      id: 'hawaii', name: 'Hawaii', tier: 2, tierLabel: 'Premium Location Market',
      floor: 1200, std: 1600, top: 2400,
      laborFloor: 750, laborStd: 950, kitFloor: 450, kitStd: 650,
      union: 'IATSE Local 665',
      notes: 'Productions shooting in Hawaii typically carry strong budgets. Local knowledge of locations, permits, vendors, and logistics is a distinct advantage. Community surveys reflect this in Hawaii\'s reported rates.',
      tips: ['A location premium is commonly reported by experienced mixers working in Hawaii', 'Gear transport costs from the mainland are a real factor. Experienced mixers report this is reflected in rates', 'Local permits access, vendor relationships, and climate knowledge are reported differentiators in this market', 'Community surveys for Hawaii reflect budgets consistent with a premium location market']
    },
    {
      id: 'bangkok', name: 'Bangkok, Thailand', tier: 4, tierLabel: 'International Market',
      floor: 260, std: 320, top: 400,
      laborFloor: 160, laborStd: 200, kitFloor: 100, kitStd: 120,
      union: 'No IATSE. Local crew hired through Thai production service companies',
      notes: 'Early data from a single source: a Bangkok production services company reports about $1,600 per week for a sound mixer, versus about $8,500 per week in the USA (Dec 2026). That works out to roughly $320 per day over a 5 day week. Rates shown in USD. More reports from this market are needed.',
      tips: ['Reported local rate is about $1,600 per week, roughly $320 per day', 'Foreign productions usually book local crew through a Thai production service company', 'US mixers flown in typically keep their home market rate plus travel', 'Heat, humidity, and monsoon season are real operational factors for gear']
    },
  ];

  const MARKET_TIERS = [
    { label: 'Tier 1. Major Markets', ids: ['los-angeles','new-york'] },
    { label: 'Tier 2. Growth & Specialty Markets', ids: ['atlanta','san-francisco','new-orleans','austin','hawaii'] },
    { label: 'Tier 3. Regional Markets', ids: ['chicago','seattle','miami','boston','dallas','philadelphia','nashville','denver'] },
    { label: 'International', ids: ['bangkok'] },
  ];

  // ── Default rates (user's saved rates override these) ──
  const RATE_DEFS = { rateLabor:900, rateKit:650, rateRecorder:250, rateWireless:85, rateHop:100, rateIFB:35, rateTCBox:50, rateSlate:75, ratePlant:75, rateBoomOp:750, rateUtility:700, rateExpendables:50, rateParking:0, rateRideshare:0 };
  const MILEAGE_RATE = 0.725; // $/mile

  // Per-day add-ons: [qty key, rate key, line name, optional sub]
  const ADDONS = [
    ['qtyRecorder',    'rateRecorder',    'Recorder/Mixer'],
    ['qtyWireless',    'rateWireless',    'Wireless Channel'],
    ['qtyTCBox',       'rateTCBox',       'Timecode Box'],
    ['qtyHop',         'rateHop',         'Audio Hop / Scratch Track', 'IFB hop TX to camera'],
    ['qtyIFB',         'rateIFB',         'IFB Headset. Video Village'],
    ['qtySlate',       'rateSlate',       'TC Slate'],
    ['qtyPlant',       'ratePlant',       'Plant Mic (Stand)'],
    ['qtyBoomOp',      'rateBoomOp',      'Boom Operator'],
    ['qtyUtility',     'rateUtility',     'Utility / A2'],
    ['qtyExpendables', 'rateExpendables', 'Expendables'],
  ];

  const int   = (x, min) => Math.max(min, parseInt(x, 10) || 0);
  const num   = x => parseFloat(x) || 0;
  const round2 = n => Math.round(n * 100) / 100;

  function marketById(id) {
    if (!id) return null;
    const k = String(id).toLowerCase();
    return MARKETS.find(m => m.id === k || m.name.toLowerCase() === k || m.name.toLowerCase().startsWith(k)) || null;
  }

  // Fill defaults + clamp. Accepts partial input; returns a complete, safe input object.
  // `market` (or `yourCity`) may be a market id or name.
  function normalize(raw) {
    raw = raw || {};
    const v = Object.assign({}, raw);
    const mk = marketById(raw.market || raw.yourCity);
    v.yourCity  = mk ? mk.id : (raw.yourCity || '');
    v.days      = Math.max(1, int(raw.days, 1));
    v.recorders = Math.max(1, int(raw.recorders, 1));
    v.booms     = raw.booms === undefined ? 1 : int(raw.booms, 0);
    v.lavs      = raw.lavs  === undefined ? 2 : int(raw.lavs, 0);
    // Labor/kit: explicit value > market standard (if a market was given and no rate) > default
    v.rateLabor = raw.rateLabor !== undefined && raw.rateLabor !== '' ? num(raw.rateLabor) : (mk ? mk.laborStd : RATE_DEFS.rateLabor);
    v.rateKit   = raw.rateKit   !== undefined && raw.rateKit   !== '' ? num(raw.rateKit)   : (mk ? mk.kitStd   : RATE_DEFS.rateKit);
    for (const k of Object.keys(RATE_DEFS)) {
      if (k === 'rateLabor' || k === 'rateKit') continue;
      const fallback = (k === 'rateParking' || k === 'rateRideshare') ? 0 : RATE_DEFS[k];
      v[k] = num(raw[k]) || fallback;
    }
    for (const [q] of ADDONS) v[q] = int(raw[q], 0);
    v.transMiles  = Math.max(0, num(raw.transMiles));
    v.customItems = (raw.customItems || [])
      .map(i => ({ name: String(i.name || '').trim(), amount: num(i.amount) }))
      .filter(i => i.name && i.amount > 0);
    return v;
  }

  function calcLines(v) {
    const lines = [];
    lines.push({ name: 'Sound Mixer. Labor (10hr day)', sub: 'Your expertise and time on set', qty: v.days, unitRate: v.rateLabor, total: v.rateLabor * v.days, kind: 'labor' });
    lines.push({ name: 'Sound Package. Kit Rental', sub: 'Recorder/Mixer · Wireless Boom · 2× Lav', qty: v.days, unitRate: v.rateKit, total: v.rateKit * v.days, kind: 'kit' });
    for (const [q, r, name, sub] of ADDONS) {
      if (v[q] > 0) {
        const line = { name: `${name} ×${v[q]}`, qty: v[q], days: v.days, unitRate: v[r], total: v[q] * v[r] * v.days, kind: 'extra', key: q };
        if (sub) line.sub = sub;
        lines.push(line);
      }
    }
    const transTotal = round2(v.transMiles * MILEAGE_RATE);
    if (transTotal > 0)      lines.push({ name: `Transportation (${v.transMiles} mi)`, qty: 1, days: 1, unitRate: transTotal, total: transTotal, kind: 'extra', key: 'transMiles' });
    if (v.rateParking > 0)   lines.push({ name: 'Parking', qty: 1, days: 1, unitRate: v.rateParking, total: v.rateParking, kind: 'extra', key: 'rateParking' });
    if (v.rateRideshare > 0) lines.push({ name: 'Rideshare', qty: 1, days: 1, unitRate: v.rateRideshare, total: v.rateRideshare, kind: 'extra', key: 'rateRideshare' });
    v.customItems.forEach(item => lines.push({ name: item.name, qty: 1, days: 1, unitRate: item.amount, total: item.amount, kind: 'extra', key: 'custom' }));
    const grandTotal = lines.reduce((s, l) => s + l.total, 0);
    return { lines, grandTotal, dayRate: v.rateLabor + v.rateKit, transTotal };
  }

  function buildGear(v, c) {
    const items = [];
    items.push({ label: `${v.recorders}× Recorder / Mixer`, extra: false });
    if (v.booms > 0)          items.push({ label: `${v.booms}× Wireless Boom Mic`, extra: v.booms > 1 });
    if (v.lavs > 0)           items.push({ label: `${v.lavs}× Wireless Lav (talent)`, extra: v.lavs > 2 });
    if (v.qtyHop > 0)         items.push({ label: `${v.qtyHop}× Audio Hop TX (scratch to cam)`, extra: true });
    if (v.qtyIFB > 0)         items.push({ label: `${v.qtyIFB}× IFB Headset (video village)`, extra: true });
    if (v.qtyPlant > 0)       items.push({ label: `${v.qtyPlant}× Plant Mic (Stand)`, extra: true });
    if (v.qtyBoomOp > 0)      items.push({ label: `${v.qtyBoomOp}× Boom Operator`, extra: true });
    if (v.qtyUtility > 0)     items.push({ label: `${v.qtyUtility}× Utility / A2`, extra: true });
    if (v.qtyExpendables > 0) items.push({ label: `${v.qtyExpendables}× Expendables`, extra: true });
    if (c.transTotal > 0)     items.push({ label: `Transportation (${v.transMiles} mi)`, extra: true });
    if (v.rateParking > 0)    items.push({ label: `Parking`, extra: true });
    if (v.rateRideshare > 0)  items.push({ label: `Rideshare`, extra: true });
    v.customItems.forEach(item => items.push({ label: item.name, extra: true }));
    return items;
  }

  // One call: partial inputs in, full quote out.
  function calcQuote(raw) {
    const inputs = normalize(raw);
    const c = calcLines(inputs);
    const market = marketById(inputs.yourCity);
    return Object.assign({ inputs, market, perDay: c.grandTotal / inputs.days, gear: buildGear(inputs, c) }, c);
  }

  // Where a day rate sits against a market's community data.
  function compareToMarket(dayRate, marketId) {
    const m = marketById(marketId);
    if (!m) return null;
    const band = dayRate < m.floor ? 'below-floor' : dayRate < m.std ? 'floor-to-standard' : dayRate <= m.top ? 'standard-to-top' : 'above-top';
    return { market: m.name, dayRate, floor: m.floor, standard: m.std, top: m.top, band, vsStandard: dayRate - m.std };
  }

  const fmt  = n => '$' + Number(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

  const QuoteEngine = { version: 1, MARKETS, MARKET_TIERS, RATE_DEFS, MILEAGE_RATE, ADDONS,
    marketById, normalize, calcLines, buildGear, calcQuote, compareToMarket, fmt };

  root.QuoteEngine = QuoteEngine;
  if (typeof module !== 'undefined' && module.exports) module.exports = QuoteEngine;
})(typeof globalThis !== 'undefined' ? globalThis : this);
