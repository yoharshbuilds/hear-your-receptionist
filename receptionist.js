'use strict';
/* =========================================================================
   Hear Your Own Receptionist
   1. Read a home-service website (via the free r.jina.ai reader, no API key).
   2. Extract name, phone, trades, services, service area, hours, extras.
   3. Run a rule-based phone receptionist you can talk to (browser voice).
   ========================================================================= */

// ---------------------------------------------------------------- extraction
const SERVICES = [
  ['AC repair', /\b(a\/?c|air[- ]condition\w*)\b[^.\n]{0,30}\b(repair|servic\w*|not cooling)/gi, 'hvac'],
  ['AC installation', /\b(a\/?c|air[- ]condition\w*|cooling)\b[^.\n]{0,20}\b(install\w*|replac\w*)/gi, 'hvac'],
  ['Furnace repair', /\bfurnace/gi, 'hvac'],
  ['Heat pumps', /\bheat pumps?/gi, 'hvac'],
  ['Boiler repair & servicing', /\bboilers?\b/gi, 'hvac'],
  ['Central heating & radiators', /\b(central heating|radiators?)\b/gi, 'hvac'],
  ['Duct cleaning', /\bducts?\b/gi, 'hvac'],
  ['Indoor air quality', /\b(indoor air quality|air purif\w*)/gi, 'hvac'],
  ['Chiller & FCU maintenance', /\b(chiller|fcu|fan coil)/gi, 'hvac'],
  ['Thermostats', /\bthermostats?/gi, 'hvac'],
  ['Drain cleaning', /\bdrains?\b/gi, 'plumbing'],
  ['Water heaters', /\b(water heaters?|tankless)\b/gi, 'plumbing'],
  ['Leak repair', /\bleak\w*/gi, 'plumbing'],
  ['Sewer lines', /\bsewer/gi, 'plumbing'],
  ['Repiping', /\brepip\w*/gi, 'plumbing'],
  ['Water softeners & filtration', /\b(softeners?|filtration)\b/gi, 'plumbing'],
  ['Toilets & faucets', /\b(toilets?|faucets?|taps?)\b/gi, 'plumbing'],
  ['Gas lines', /\bgas lines?\b/gi, 'plumbing'],
  ['Electrical repair', /\b(electrical (repair|work|services?)|electricians?)\b/gi, 'electrical'],
  ['Panel upgrades', /\b(electrical )?panel (upgrade|replace)\w*/gi, 'electrical'],
  ['EV chargers', /\b(ev charg\w*|electric vehicle)/gi, 'electrical'],
  ['Generators', /\bgenerators?\b/gi, 'electrical'],
  ['Roofing', /\broof\w*/gi, 'roofing'],
  ['Garage doors', /\bgarage doors?\b/gi, 'garage'],
  ['Pest control', /\b(pest|termite|rodent)s?\b/gi, 'pest'],
  ['Cleaning', /\b(house cleaning|deep clean\w*|maid service)/gi, 'cleaning'],
  ['Handyman', /\bhandyman\b/gi, 'handyman'],
];
const TRADE_LABEL = { hvac: 'Heating & cooling', plumbing: 'Plumbing', electrical: 'Electrical', roofing: 'Roofing', garage: 'Garage doors', pest: 'Pest control', cleaning: 'Cleaning', handyman: 'Handyman' };

const US_STATES = 'AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY';
const UK_PLACES = ['London', 'Manchester', 'Birmingham', 'Leeds', 'Liverpool', 'Bristol', 'Sheffield', 'Glasgow', 'Edinburgh', 'Cardiff', 'Nottingham', 'Leicester', 'Camden', 'Islington', 'Hackney', 'Westminster', 'Lambeth', 'Southwark', 'Wandsworth', 'Croydon', 'Barnet', 'Ealing', 'Surrey', 'Kent', 'Essex'];
const UAE_PLACES = ['Dubai Marina', 'JLT', 'JBR', 'Downtown Dubai', 'Business Bay', 'Jumeirah', 'Al Barsha', 'Arabian Ranches', 'Mirdif', 'Dubai Hills', 'Palm Jumeirah', 'Deira', 'Bur Dubai', 'Al Quoz', 'Sharjah', 'Abu Dhabi', 'Ajman', 'Dubai'];

function cleanMarkdown(md) {
  return md
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[*_`>#]+/g, ' ')
    .replace(/[ \t]+/g, ' ');
}

function topCounts(arr, n) {
  const m = new Map();
  for (const x of arr) m.set(x, (m.get(x) || 0) + 1);
  return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(e => e[0]);
}

function guessName(title, text, url) {
  const parts = (title || '').split(/\s[|–—:·-]\s|\s\|\s?/).map(s => s.trim()).filter(Boolean);
  const generic = /^(best|top|#1|home|welcome|the best|affordable|emergency|24\/7|call|(ac|a\/c|hvac|boiler|furnace|plumbing|drain|roof|electrical)\s+(repair|service|installation|maintenance)s?\b|plumbers?\b|electricians?\b)/i;
  const places = [...UK_PLACES, ...UAE_PLACES, 'Phoenix', 'Dallas', 'Houston', 'Austin', 'Atlanta', 'Las Vegas', 'Denver', 'Chicago'];
  const trimPlace = p => {
    let out = p.replace(new RegExp(`\\s+(${US_STATES})$`), '');
    for (const pl of places) out = out.replace(new RegExp(`\\s+${pl}$`, 'i'), '');
    return out.trim();
  };
  let host = '';
  try { host = new URL(url).hostname.replace(/^www\./, '').split('.')[0].toLowerCase(); } catch { }
  const compact = p => p.toLowerCase().replace(/[^a-z0-9]/g, '');
  const byDomain = host && parts.find(p => compact(p).length >= 4 && (host.includes(compact(p)) || compact(p).includes(host)));
  if (byDomain) return trimPlace(byDomain);
  const cand = parts.filter(p => !generic.test(p) && !/\b(in|near)\s+[A-Z]/.test(p) && p.split(' ').length <= 7).map(trimPlace).filter(Boolean);
  if (cand.length) return cand[0];
  try {
    const host = new URL(url).hostname.replace(/^www\./, '').split('.')[0];
    return host.replace(/[-_]/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  } catch { return parts[0] || 'Your Company'; }
}

function extract(raw, url = '') {
  const titleM = raw.match(/^Title:\s*(.+)$/m);
  const title = titleM ? titleM[1].trim() : '';
  const body = raw.split(/^Markdown Content:\s*$/m).pop();
  const text = cleanMarkdown(body);
  const all = title + '\n' + text;

  // country
  const isUK = /\+44|\b0\d{2,4} ?\d{3,4} ?\d{3,4}\b|gas safe|£|\bltd\b|postcode/i.test(all) && !/\+971/.test(all);
  const isAE = /\+971|\bdubai\b|\babu dhabi\b|\bsharjah\b|\bAED\b|\bAMC\b/i.test(all);
  const country = isAE ? 'AE' : isUK ? 'GB' : 'US';

  // phone
  const phoneRe = country === 'US' ? /\(?\b\d{3}\)?[\s.-]\d{3}[\s.-]\d{4}\b/g
    : country === 'GB' ? /(?:\+44\s?\(?0?\)?\s?|\b0)\d{2,4}\s?\d{3,4}\s?\d{3,4}\b/g
    : /(?:\+971|00971|\b0)\s?\d{1,2}\s?\d{3}\s?\d{4}\b|\b800\s?\d{3,6}\b/g;
  const phone = topCounts((all.match(phoneRe) || []).map(p => p.trim()), 1)[0] || '';

  // services
  const scored = SERVICES.map(([name, re, trade]) => ({ name, trade, n: (all.match(re) || []).length }))
    .filter(s => s.n > 0).sort((a, b) => b.n - a.n);
  const services = scored.slice(0, 9);
  const tradeScore = {};
  for (const s of scored) tradeScore[s.trade] = (tradeScore[s.trade] || 0) + s.n;
  const trades = Object.entries(tradeScore).sort((a, b) => b[1] - a[1]).map(e => e[0]);

  // service area
  let area = [];
  if (country === 'US') {
    const re = new RegExp(`\\b([A-Z][a-z]+(?: [A-Z][a-z]+)?),? (?:${US_STATES})\\b`, 'g');
    area = topCounts([...all.matchAll(re)].map(m => m[1]), 8);
    const serving = all.match(/serv(?:ing|e|ice area)[^.\n]{0,20}?((?:[A-Z][a-z]+(?: [A-Z][a-z]+)?(?:,| and| &)?\s*){2,})/);
    if (serving) {
      const list = serving[1].split(/,| and | & /).map(s => s.trim()).filter(s => /^[A-Z][a-z]+( [A-Z][a-z]+)?$/.test(s));
      area = [...new Set([...list, ...area])];
    }
  } else {
    const places = country === 'GB' ? UK_PLACES : UAE_PLACES;
    area = places.filter(p => new RegExp(`\\b${p}\\b`).test(all));
    if (country === 'AE' && area.length > 1) area = area.filter(a => a !== 'Dubai');
  }
  area = area.filter(a => !/^(Call|Our|We|The|Proudly|Ask|Join|Serving)$/.test(a) && !/^(Repair|Service|Services|Plumber|Plumbing|Heating|Cooling|AC|HVAC|Emergency|Electrician|Roofing)\b/.test(a)).slice(0, 8);

  // hours
  const is247 = /24\s?\/\s?7|24 hours a day|24-hour|24 hour/i.test(all);
  const hoursM = all.match(/\b(Mon(?:day)?|Open 7 days)[^\n]{0,60}?\d{1,2}(?::\d\d)?\s?(?:am|a\.m\.)\s?(?:-|–|to)\s?\d{1,2}(?::\d\d)?\s?(?:pm|p\.m\.)/i);
  const hours = hoursM ? hoursM[0].replace(/\s+/g, ' ').trim() : '';
  const emergency = is247 || /emergency/i.test(all);

  // extras
  const extras = [];
  const since = all.match(/\bsince (19|20)\d\d\b/i); if (since) extras.push(since[0].replace(/^s/, 'S'));
  const years = all.match(/\b(\d{1,3})\+? years\b/i); if (!since && years) extras.push(`${years[1]} years in business`);
  const rating = all.match(/\b([45]\.\d)\b(?: stars?| on| out of 5|\s?★)/i);
  let reviews = all.match(/\b(\d[\d,]*)\+? (?:[\w-]+ )?reviews\b/i);
  if (reviews && Number(reviews[1].replace(/,/g, '')) > 50000) reviews = null;
  if (rating || reviews) extras.push([rating && `${rating[1]}★`, reviews && `${reviews[1]} reviews`].filter(Boolean).join(' · '));
  if (/family[- ]owned/i.test(all)) extras.push('Family owned');
  if (/free (estimate|quote)s?/i.test(all)) extras.push('Free estimates');
  if (/financing/i.test(all)) extras.push('Financing');
  if (/gas safe/i.test(all)) extras.push('Gas Safe registered');
  if (/whatsapp/i.test(all)) extras.push('WhatsApp');
  const plan = all.match(/\b([A-Z][\w']+(?: [A-Z][\w']+){0,3}) (?:maintenance (?:plan|agreement)|club|protection plan|cover)\b/)
    || all.match(/\b(maintenance (?:plan|agreement|contract)|annual maintenance contracts?|AMC|boiler cover|membership)\b/i);
  const membership = plan ? plan[0].replace(/\s+/g, ' ') : '';

  return {
    name: guessName(title, text, url), phone, country, services, trades,
    area, is247, hours, emergency, extras, membership, url, chars: text.length,
  };
}

async function readWebsite(url) {
  const res = await fetch('https://r.jina.ai/' + url, { headers: { Accept: 'text/plain' } });
  if (!res.ok) throw new Error('Reader returned ' + res.status);
  const txt = await res.text();
  if (txt.length < 200) throw new Error('Not enough text on that page');
  return txt;
}

// ---------------------------------------------------------------- dialogue
const LOCALE = { US: 'en-US', GB: 'en-GB', AE: 'en-GB' };
const EMERGENCY_NO = { US: '911', GB: '999, or the National Gas Emergency line on 0800 111 999', AE: '999' };

const EMERG = [
  ['gas', /(smell(s|ing)? (of )?gas|gas (smell|leak)|carbon monoxide|co alarm)/i],
  ['water', /(flood\w*|burst|water everywhere|pouring|gushing|sewage|backing up|overflow\w*)/i],
  ['noheat', /(no (heat|heating|hot water)|(heat|heating|furnace|boiler)\b.{0,15}\b(not|isn'?t|stopped|broke|dead|out|won'?t))/i],
  ['nocool', /(no (ac|a\/c|air ?con|cooling|cold air)|(ac|a\/c|air ?con\w*)\b.{0,15}\b(not|isn'?t|stopped|broke|dead|won'?t)|not cooling|blowing (warm|hot))/i],
  ['electric', /(spark\w*|burning smell|smoke|shock\w*|power (is )?out)/i],
];
const ISSUE_TRADE = { water: 'plumbing', noheat: 'hvac', nocool: 'hvac', electric: 'electrical' };
const ISSUE_WORDS = [
  ['roofing', /(roof|shingle)/i], ['garage', /garage/i], ['pest', /(pest|termite|mice|rat|roach|bug)/i],
  ['plumbing', /(leak|drip|drain|clog|toilet|faucet|tap|pipe|water heater|sewer|plumb)/i],
  ['hvac', /(ac\b|a\/c|air ?con|cool|heat|furnace|boiler|radiator|thermostat|duct|hvac|tune.?up|servic)/i],
  ['electrical', /(electric|outlet|socket|breaker|panel|light|wiring|charger|generator)/i],
  ['cleaning', /clean/i], ['handyman', /(handyman|fix|mount|assemble)/i],
];

function nextSlots(urgent, biz) {
  const now = new Date();
  const fmtDay = d => d.toLocaleDateString(LOCALE[biz.country], { weekday: 'long' });
  const tomorrow = new Date(now); tomorrow.setDate(now.getDate() + 1);
  if (urgent && (biz.is247 || biz.emergency)) {
    const h = now.getHours();
    const start = new Date(now); start.setMinutes(0); start.setHours(h + 1);
    const end = new Date(start); end.setHours(start.getHours() + 2);
    const t = d => d.toLocaleTimeString('en-US', { hour: 'numeric', hour12: true }).toLowerCase();
    return [`today between ${t(start)} and ${t(end)}`, `${fmtDay(tomorrow)} first thing, 8 to 10`];
  }
  const after = new Date(now); after.setDate(now.getDate() + 2);
  return [`${fmtDay(tomorrow)} between 8 and 10 in the morning`, `${fmtDay(after)} between 1 and 3 in the afternoon`];
}

class Receptionist {
  constructor(biz, agentName) {
    this.biz = biz; this.agent = agentName;
    this.state = 'issue'; this.data = {};
  }
  greeting() {
    const b = this.biz;
    return `Thanks for calling ${b.name}, this is ${this.agent}. Is this an emergency, or how can I help you today?`;
  }
  offered(trade) { return !this.biz.trades.length || this.biz.trades.includes(trade); }
  tradesSentence() {
    const list = this.biz.services.slice(0, 4).map(s => s.name.toLowerCase());
    return list.length ? list.join(', ') : 'home repairs';
  }
  // Questions callers ask at any point
  global(t) {
    const b = this.biz;
    if (/(human|real person|representative|manager|speak to (someone|a person)|operator)/i.test(t))
      return { say: `Of course. I'll transfer you to the team now. In a live setup, this is where the call goes to a person, with a summary of everything you've told me.`, end: true, tag: 'Transferred to a human' };
    if (/(are you (a |an )?(robot|ai|bot|real)|is this (a |an )?(robot|ai|bot))/i.test(t))
      return { say: `Good question. I'm an AI assistant for ${b.name}. I can book a visit for you, or put you through to the team at any time.` };
    if (/(how much|price|cost|charge|fee|quote|expensive)/i.test(t))
      return { say: `It depends on what the technician finds. They'll give you an upfront price before any work starts${b.extras.includes('Free estimates') ? ', and estimates on replacements are free' : ''}${b.extras.includes('Financing') ? '. We also offer financing' : ''}.` };
    if (/(hours|open|close|what time)/i.test(t))
      return { say: b.is247 ? `We answer 24/7, including emergencies.` : b.hours ? `Our hours are ${b.hours}${b.emergency ? ', and we handle emergencies too' : ''}.` : `I can book you in right now.` };
    if (/(do you (cover|service|serve|come to)|service area|which areas)/i.test(t))
      return { say: b.area.length ? `We cover ${b.area.slice(0, 5).join(', ')}${b.area.length > 5 ? ' and nearby areas' : ''}.` : `We cover the local area. Tell me your address and I'll check.` };
    if (/(member|plan|club|cover|amc|contract)/i.test(t) && b.membership)
      return { say: `Yes, we offer the ${b.membership}. Members get priority scheduling. I can note that you're interested.` };
    return null;
  }
  handle(text) {
    const t = text.trim(); const b = this.biz; const d = this.data;
    if (!t) return { say: `Sorry, I didn't catch that. Could you say it again?` };

    {
      const gas = EMERG[0][1].test(t);
      if (gas) return { say: `Please leave the property now and don't switch anything on or off. Call ${EMERGENCY_NO[b.country]} from outside. Once you're safe, call us back and we'll send someone to check your appliances.`, end: true, tag: 'Gas safety script' };
    }
    const g = this.global(t);
    if (g) return g;

    switch (this.state) {
      case 'issue': {
        let kind = null;
        for (const [k, re] of EMERG.slice(1)) if (re.test(t)) { kind = k; break; }
        let trade = kind ? ISSUE_TRADE[kind] : null;
        if (!trade) for (const [tr, re] of ISSUE_WORDS) if (re.test(t)) { trade = tr; break; }
        if (trade && !this.offered(trade))
          return { say: `I'm sorry, we don't do ${TRADE_LABEL[trade].toLowerCase()}. We specialise in ${this.tradesSentence()}. Is there anything like that I can help with?` };
        d.kind = kind; d.issue = t; d.urgent = !!kind || /(urgent|emergency|asap|right now|today)/i.test(t); d.trade = trade;
        this.state = 'name';
        const empathy = kind === 'water' ? `Okay, let's stop that water. If you can, turn off the main water valve. ` :
          kind === 'noheat' ? `Oh no, being without heat is no fun. ` :
          kind === 'nocool' ? `Ugh, no cooling is the worst, especially ${b.country === 'AE' ? 'in this heat' : 'when it\'s hot'}. ` :
          kind === 'electric' ? `Please stay away from that outlet or panel. Safety first. ` : `Got it, I can help with that. `;
        return { say: `${empathy}${d.urgent ? 'I\'ll treat this as urgent. ' : ''}Can I get your name?` };
      }
      case 'name': {
        const m = t.match(/(?:my name is|this is|i am|i'm|it's|its)\s+([a-z][a-z'-]+(?:\s[a-z][a-z'-]+)?)/i);
        let name = m ? m[1] : t.replace(/[^a-z' -]/gi, '').trim().split(/\s+/).slice(0, 2).join(' ');
        name = name.replace(/\b\w/g, c => c.toUpperCase());
        d.name = name || 'there';
        this.state = 'address';
        return { say: `Thanks, ${d.name.split(' ')[0]}. What's the address for the visit?` };
      }
      case 'address': {
        d.address = t.replace(/^(it'?s|the address is|address is)\s+/i, '');
        this.state = 'confirmAddress';
        return { say: `Let me read that back: ${d.address}. Is that right?` };
      }
      case 'confirmAddress': {
        if (/^(no|nope|wrong|not)/i.test(t)) { this.state = 'address'; return { say: `Sorry about that. Could you give me the address again?` }; }
        const inArea = b.area.find(a => new RegExp(a, 'i').test(d.address));
        d.inArea = inArea || '';
        d.slots = nextSlots(d.urgent, b);
        this.state = 'slot';
        return { say: `${inArea ? `Great, ${inArea} is in our service area. ` : ''}I have ${d.slots[0]}, or ${d.slots[1]}. Which works better?` };
      }
      case 'slot': {
        const second = /(second|later|afternoon|other|2nd|\b1\b|tomorrow)/i.test(t) && !/(first|earlier|morning|today|sooner)/i.test(t);
        d.slot = second ? d.slots[1] : d.slots[0];
        this.state = 'anything';
        return {
          say: `You're all set for ${d.slot}. The technician will call when they're on the way, and you'll get a text confirmation${b.phone ? ` from ${b.phone}` : ''}. Is there anything else I can help with?`,
          booked: true,
        };
      }
      case 'anything': {
        if (/(no|nope|that's (all|it)|thank|bye|nothing)/i.test(t))
          return { say: `Thanks for calling ${b.name}, ${d.name.split(' ')[0]}. Have a great day!`, end: true, tag: 'Booked' };
        return { say: `I've added that as a note for the technician. Anything else?` };
      }
    }
    return { say: `Sorry, could you say that another way?` };
  }
  service() {
    const d = this.data, b = this.biz;
    const byKind = { nocool: /^AC repair/, noheat: b.country === 'GB' ? /^Boiler/ : /^(Furnace|Heat pumps|Boiler)/, water: /^(Leak|Water heaters)/, electric: /^Electrical/ };
    if (d.kind === 'water') { const m = b.services.find(x => /^Leak/.test(x.name)) || b.services.find(x => /^(Water heaters|Drain)/.test(x.name)); if (m) return m.name; }
    else if (d.kind && byKind[d.kind]) { const m = b.services.find(x => byKind[d.kind].test(x.name)); if (m) return m.name; }
    const words = (d.issue || '').toLowerCase();
    const hit = b.services.find(x => x.name.toLowerCase().split(/[ &/]+/).some(w => w.length > 3 && words.includes(w.replace(/s$/, ''))));
    if (hit) return hit.name;
    const sameTrade = b.services.find(x => x.trade === d.trade);
    if (sameTrade) return sameTrade.name;
    return d.trade ? TRADE_LABEL[d.trade] : 'Home service visit';
  }
  record() {
    const d = this.data, b = this.biz;
    return {
      action: 'crm.createJob',
      business: b.name,
      customer: d.name, address: d.address,
      service: this.service(),
      trade: d.trade ? TRADE_LABEL[d.trade] : 'General',
      priority: d.urgent ? 'Emergency' : 'Standard',
      slot: d.slot,
      callerSaid: d.issue,
      source: 'AI receptionist (demo)',
    };
  }
}

// ---------------------------------------------------------------- voice
const W = typeof window !== 'undefined' ? window : {};
const synth = W.speechSynthesis;
const SR = W.SpeechRecognition || W.webkitSpeechRecognition;
const app = { biz: null, call: null, voiceOn: true, micOn: !!SR };
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let voices = [];
function loadVoices() { voices = synth ? synth.getVoices() : []; populateVoices(); }
if (synth) { loadVoices(); synth.onvoiceschanged = loadVoices; }

function populateVoices() {
  const sel = document.querySelector('#voice');
  if (!sel || !app.biz) return;
  const lang = LOCALE[app.biz.country];
  const prefix = lang.slice(0, 2);
  const list = voices.filter(v => v.lang && v.lang.startsWith(prefix))
    .sort((a, b) => (b.lang === lang) - (a.lang === lang) || (/(natural|premium|enhanced|google)/i.test(b.name)) - (/(natural|premium|enhanced|google)/i.test(a.name)));
  sel.innerHTML = list.length
    ? list.map(v => `<option value="${esc(v.name)}">${esc(v.name)} (${v.lang})</option>`).join('')
    : '<option value="">Browser default</option>';
}

function speak(text) {
  return new Promise(resolve => {
    if (!synth || !app.voiceOn) return resolve();
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const name = document.querySelector('#voice')?.value;
    const v = voices.find(x => x.name === name);
    if (v) u.voice = v;
    u.lang = LOCALE[app.biz.country]; u.rate = 1.02;
    u.onend = u.onerror = () => resolve();
    synth.speak(u);
  });
}

let rec = null;
function listen() {
  if (!SR || !app.micOn || !app.call) return;
  rec = new SR();
  rec.lang = LOCALE[app.biz.country];
  rec.interimResults = true; rec.maxAlternatives = 1;
  const live = document.querySelector('#interim');
  rec.onresult = e => {
    const r = e.results[e.results.length - 1];
    live.textContent = r[0].transcript;
    if (r.isFinal) { live.textContent = ''; userSays(r[0].transcript); }
  };
  rec.onerror = () => { setMic('idle'); };
  rec.onend = () => setMic('idle');
  try { rec.start(); setMic('listening'); } catch { /* already started */ }
}
function setMic(s) {
  const b = document.querySelector('#micState');
  if (b) b.textContent = s === 'listening' ? 'Listening…' : SR && app.micOn ? 'Mic ready' : 'Type to reply';
  b?.classList.toggle('on', s === 'listening');
}

// ---------------------------------------------------------------- UI
const sleep = ms => new Promise(r => setTimeout(r, ms));
const TECHS = ['Sam', 'Jordan', 'Alex', 'Riley', 'Casey', 'Morgan'];
const clock = () => new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const mmss = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

async function build(source) {
  $('#result').hidden = true;
  $('#error').hidden = true;
  const steps = $('#steps'); steps.hidden = false;
  const mark = (i, state) => steps.children[i].className = state;
  [...steps.children].forEach(li => li.className = '');
  try {
    mark(0, 'doing');
    const raw = source.text ?? await readWebsite(source.url);
    mark(0, 'done'); mark(1, 'doing'); await sleep(350);
    const biz = extract(raw, source.url || '');
    mark(1, 'done'); mark(2, 'doing'); await sleep(350);
    app.biz = biz;
    renderProfile();
    mark(2, 'done'); mark(3, 'done');
    $('#result').hidden = false;
    $('#result').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (e) {
    steps.hidden = true;
    $('#error').hidden = false;
    $('#error').innerHTML = `Couldn't read that website (${esc(e.message)}). Some sites block readers. Try another URL, paste the site's text below, or use a sample.`;
  }
}

function renderProfile() {
  const b = app.biz;
  $('#bizName').value = b.name;
  $('#agentName').value = $('#agentName').value || 'Ava';
  const row = (k, v) => v ? `<div class="kv"><span>${k}</span><div>${v}</div></div>` : '';
  const chips = arr => arr.map(x => `<span class="chip">${esc(x)}</span>`).join('');
  $('#learned').innerHTML =
    row('Phone', esc(b.phone)) +
    row('Trades', chips(b.trades.map(t => TRADE_LABEL[t]))) +
    row('Services', chips(b.services.map(s => s.name))) +
    row('Service area', b.area.length ? chips(b.area) : '<span class="muted">Not listed on the page</span>') +
    row('Hours', esc(b.is247 ? '24/7' + (b.hours ? ' · ' + b.hours : '') : b.hours || 'Not listed') + (b.emergency && !b.is247 ? ' · emergencies' : '')) +
    row('Plan', esc(b.membership)) +
    row('Proof', chips(b.extras)) +
    row('Market', { US: 'United States', GB: 'United Kingdom', AE: 'UAE' }[b.country]);
  $('#phone').placeholder = { US: '+1 602 555 0100', GB: '+44 7700 900123', AE: '+971 50 123 4567' }[b.country];
  updateGreeting();
  populateVoices();
  resetCall();
}

function updateGreeting() {
  if (!app.biz) return;
  app.biz.name = $('#bizName').value.trim() || app.biz.name;
  const r = new Receptionist(app.biz, $('#agentName').value.trim() || 'Ava');
  $('#greeting').textContent = `“${r.greeting()}”`;
  document.querySelectorAll('.bizname').forEach(el => el.textContent = app.biz.name);
  document.querySelectorAll('.bizphone').forEach(el => el.textContent = app.biz.phone || 'Business line');
}

// ---------- live session state
// ---------- WhatsApp relay (optional; see /api)
const API = () => (window.API_BASE || '');
app.wa = { enabled: false, number: '', joinCode: '' };
async function loadWhatsAppConfig() {
  try {
    const r = await fetch(API() + '/api/config');
    if (!r.ok) return;
    const c = await r.json();
    app.wa = { enabled: !!c.enabled, number: c.whatsappNumber || '', joinCode: c.joinCode || '' };
    if (app.wa.enabled) $('#demoNote').textContent = 'The call runs in this browser. The texts go to your real WhatsApp once you connect it, or stay on this page if you skip.';
  } catch { /* static hosting without the API: page-only mode */ }
}
const e164 = raw => { const d = raw.replace(/[^\d+]/g, ''); return /^\+\d{8,15}$/.test(d) ? d : null; };
async function pushWhatsApp(text) {
  try {
    const r = await fetch(API() + '/api/notify', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ to: session.e164, text: `*${app.biz.name}*\n${text}` }) });
    return r.ok;
  } catch { return false; }
}
async function pollInbox() {
  if (!session.wa || !session.e164 || Date.now() - session.since > 30 * 60e3) return;
  try {
    const r = await fetch(`${API()}/api/inbox?from=${encodeURIComponent(session.e164)}&since=${session.since}`);
    if (r.ok) {
      const { messages } = await r.json();
      for (const m of messages) {
        if (session.seen.has(m.sid)) continue;
        session.seen.add(m.sid);
        if (/^join\s/i.test(m.body)) { session.joined = true; continue; }
        session.joined = true;
        if (session.inSession) customerText(m.body, true);
      }
    }
  } catch { }
  session.poll = setTimeout(pollInbox, 2500);
}

const session = { phone: '', ref: '', tech: '', start: 0, timer: null, booked: false, confirmed: false, awaitingDay: false, closed: false };

function formatPhone(raw) {
  const d = raw.replace(/[^\d+]/g, '');
  return d.startsWith('+') ? d.replace(/^(\+\d{1,3})(\d{2,3})(\d{3})(\d+)$/, '$1 $2 $3 $4') : d.replace(/^(\d{3})(\d{3})(\d+)$/, '($1) $2-$3');
}

// ---------- SMS thread
async function sms(text, { from = 'biz', typing = 900 } = {}) {
  const thread = $('#smsThread');
  if (from === 'biz' && typing) {
    const t = document.createElement('div');
    t.className = 'sms biz typing'; t.innerHTML = '<span><i></i><i></i><i></i></span>';
    thread.appendChild(t); thread.scrollTop = thread.scrollHeight;
    await sleep(typing);
    t.remove();
  }
  const div = document.createElement('div');
  div.className = 'sms ' + from;
  const via = from === 'me' && arguments[1]?.viaWA ? ' · from WhatsApp' : from === 'me' ? ' · Read' : '';
  div.innerHTML = `<span>${esc(text)}</span><small>${clock()}${via}</small>`;
  if (from === 'biz' && session.wa) {
    const note = div.querySelector('small');
    note.textContent += ' · sending to WhatsApp…';
    pushWhatsApp(text).then(ok => { note.textContent = `${clock()} · ${ok ? 'Delivered to WhatsApp ✓' : 'WhatsApp not delivered'}`; if (!ok) note.classList.add('fail'); });
  }
  thread.appendChild(div);
  thread.scrollTop = thread.scrollHeight;
  if (from === 'biz') {
    $('#smsBadge').hidden = false;
    timeline(`Text sent: “${text.length > 48 ? text.slice(0, 48) + '…' : text}”`, 'sms');
  }
}

// ---------- booking card + timeline
function field(id, value, state = 'filled') {
  const el = $(`#bk-${id}`);
  if (!el) return;
  el.textContent = value;
  el.parentElement.className = 'bk-row ' + state;
}
function setStatus(text, cls) { const s = $('#bkStatus'); s.textContent = text; s.className = 'bk-status ' + (cls || ''); }
function timeline(text, kind = 'call') {
  const li = document.createElement('li');
  li.className = kind;
  const t = session.start ? mmss(Date.now() - session.start) : '—';
  li.innerHTML = `<time>${clock()} <b>${t}</b></time><span>${esc(text)}</span>`;
  $('#timeline').appendChild(li);
  li.scrollIntoView({ block: 'nearest' });
}

// ---------- call transcript
function bubble(who, text) {
  const div = document.createElement('div');
  div.className = 'msg ' + who;
  div.innerHTML = `<span>${esc(text)}</span>`;
  $('#transcript').appendChild(div);
  $('#transcript').scrollTop = $('#transcript').scrollHeight;
}

function resetCall() {
  app.call = null;
  if (synth) synth.cancel();
  try { rec?.abort(); } catch { }
  clearInterval(session.timer);
  clearTimeout(session.poll);
  Object.assign(session, { phone: '', e164: null, ref: '', tech: '', start: 0, timer: null, booked: false, confirmed: false, awaitingDay: false, closed: false, wa: false, joined: false, inSession: false, seen: new Set(), since: 0, poll: null });
  $('#waStep').hidden = true;
  $('#live').hidden = true;
  $('#phoneForm').hidden = false;
  $('#callAgain').hidden = true;
}

async function agentSays(text) {
  bubble('agent', text);
  $('#callState').textContent = 'Speaking…';
  await speak(text);
  if (app.call) { $('#callState').textContent = 'On call'; listen(); }
}

// Step 1: visitor enters their number. Speed to lead: text + call within seconds.
async function requestCallback(e) {
  e.preventDefault();
  const raw = $('#phone').value.trim();
  if (raw.replace(/\D/g, '').length < 7) { $('#phoneErr').textContent = 'Enter a full phone number.'; $('#phoneErr').hidden = false; return; }
  $('#phoneErr').hidden = true;
  updateGreeting();
  session.e164 = e164(raw);
  if (app.wa.enabled && !session.wa && !session.skipWA) {
    if (!session.e164) { $('#phoneErr').textContent = 'For WhatsApp, include your country code, e.g. +1 or +44.'; $('#phoneErr').hidden = false; return; }
    return connectWhatsApp();
  }
  session.skipWA = false;
  const b = app.biz, agent = $('#agentName').value.trim() || 'Ava';
  session.phone = formatPhone(raw);
  session.ref = 'BK-' + Math.floor(1000 + Math.random() * 9000);
  session.tech = TECHS[Math.floor(Math.random() * TECHS.length)];
  session.requested = Date.now();

  $('#phoneForm').hidden = true;
  $('#live').hidden = false;
  $('#smsThread').innerHTML = `<div class="sms-day">Today ${clock()}</div>`;
  $('#smsTo').textContent = session.phone;
  $('#transcript').innerHTML = '';
  $('#timeline').innerHTML = '';
  $('#smsBadge').hidden = true;
  $('#callScreen').className = 'call-screen incoming';
  $('#callState').textContent = 'Incoming call…';
  $('#callTimer').textContent = '';
  for (const k of ['service', 'priority', 'name', 'address', 'slot']) field(k, 'Waiting for the call…', 'pending');
  field('phone', session.phone);
  field('ref', session.ref);
  setStatus('Lead received', '');
  $('#live').scrollIntoView({ behavior: 'smooth', block: 'start' });

  session.inSession = true;
  timeline(`New lead: ${session.phone} asked for a call${session.wa ? ' · WhatsApp connected' : ''}`, 'lead');
  await sms(`Hi! This is ${agent} from ${b.name}. Thanks for reaching out. I'm calling you right now from ${b.phone || 'our main line'}. If you miss it, just reply here.`, { typing: 700 });
  const secs = ((Date.now() - session.requested) / 1000).toFixed(1);
  timeline(`Calling ${session.phone} · ${secs}s after the request`, 'call');
  try { navigator.vibrate?.([300, 200, 300]); } catch { }
}

// Step 2: visitor answers the incoming call
async function acceptCall() {
  const agent = $('#agentName').value.trim() || 'Ava';
  app.call = new Receptionist(app.biz, agent);
  $('#callScreen').className = 'call-screen active';
  session.start = Date.now();
  clearInterval(session.timer);
  session.timer = setInterval(() => { $('#callTimer').textContent = mmss(Date.now() - session.start); }, 500);
  $('#reply').disabled = false; $('#sendBtn').disabled = false;
  setStatus('On call', 'live');
  timeline('Call connected', 'call');
  await agentSays(app.call.greeting());
  $('#reply').focus();
}

async function declineCall() {
  $('#callScreen').className = 'call-screen ended';
  $('#callState').textContent = 'Missed call';
  setStatus('Missed call · follow-up by text', '');
  timeline('Call not answered', 'call');
  await sms(`Sorry we missed you! What's going on? Reply here with the problem and I'll get you booked, or call us back at ${app.biz.phone || 'our main line'}.`);
  $('#callAgain').hidden = false;
}

async function endCall(tag) {
  const r = app.call;
  app.call = null;
  try { rec?.abort(); } catch { }
  clearInterval(session.timer);
  const dur = session.start ? mmss(Date.now() - session.start) : '0:00';
  $('#callScreen').className = 'call-screen ended';
  $('#callState').textContent = `Call ended · ${dur}`;
  $('#reply').disabled = true; $('#sendBtn').disabled = true;
  setMic('idle');
  timeline(`Call ended (${tag || 'hung up'}) · ${dur}`, 'call');
  $('#callAgain').hidden = false;
  if (!r) return;
  const d = r.data, first = (d.name || '').split(' ')[0];
  if (session.booked) {
    setStatus('Booked', 'done');
    await sms(`Call summary (${dur}): ${r.service()}, ${d.urgent ? 'emergency' : 'standard'} priority, ${d.slot}. Ref ${session.ref}. Thanks${first ? ', ' + first : ''}!`);
    await sleep(2500);
    if (session.closed) return;
    await sms(`${session.tech} is your technician (4.9★, licensed and insured). They'll text you when they're on the way.`);
    timeline(`Technician assigned: ${session.tech}`, 'lead');
  } else if (tag === 'Transferred to a human') {
    setStatus('Transferred to team', '');
    await sms(`Connecting you with our team now. Your details are saved under ref ${session.ref}, so you won't need to repeat yourself.`);
  } else if (tag !== 'Gas safety script') {
    setStatus('Not booked · follow-up by text', '');
    await sms(`Thanks for talking with us${first ? ', ' + first : ''}. We didn't get a time booked. Reply here with a day that works and I'll lock it in.`);
  }
}

// Step 3: each caller turn updates the call, the card and the texts
async function userSays(text) {
  if (!app.call || !text.trim()) return;
  try { rec?.abort(); } catch { }
  bubble('caller', text);
  const r = app.call;
  const before = r.state;
  const out = r.handle(text);
  const d = r.data, b = app.biz;
  const speaking = agentSays(out.say);

  if (before === 'issue' && r.state === 'name') {
    field('service', r.service());
    field('priority', d.urgent ? 'Emergency' : 'Standard', d.urgent ? 'filled urgent' : 'filled');
    timeline(`Issue identified: ${r.service()}${d.urgent ? ' (emergency)' : ''}`, 'call');
    sms(`Got it: ${r.service().toLowerCase()}${d.urgent ? '. Marked as an EMERGENCY, so you go to the front of the queue' : ''}. Your ref is ${session.ref}.`);
  }
  if (before === 'name' && r.state === 'address') {
    field('name', d.name);
    timeline(`Caller name: ${d.name}`, 'call');
  }
  if (before === 'address' && r.state === 'confirmAddress') field('address', d.address, 'filled unconfirmed');
  if (before === 'confirmAddress' && r.state === 'slot') {
    field('address', d.address + (d.inArea ? `  ✓ ${d.inArea}` : ''));
    timeline(`Address confirmed${d.inArea ? ' · in service area' : ''}`, 'call');
    sms(`Address on file: ${d.address}${d.inArea ? ` (in our ${d.inArea} service area)` : ''}. Pick a time on the call and I'll text you the booking.`);
  }
  if (out.booked) {
    session.booked = true;
    field('slot', d.slot);
    setStatus('Booked · awaiting confirmation', 'done');
    timeline(`Booked: ${d.slot}`, 'lead');
    sms(`Booked: ${r.service()} with ${b.name}, ${d.slot}, at ${d.address}. Reply C to confirm or R to reschedule.`);
    $('#record').hidden = false;
    $('#recordJson').textContent = JSON.stringify({ ...r.record(), phone: session.phone, ref: session.ref }, null, 2);
  }
  await speaking;
  if (out.end) endCall(out.tag);
}

// Visitor replies by text
async function smsReply(e) {
  e.preventDefault();
  const v = $('#smsInput').value.trim(); if (!v) return;
  $('#smsInput').value = '';
  customerText(v, false);
}

async function customerText(v, viaWA) {
  await sms(v, { from: 'me', viaWA });
  timeline(`Customer ${viaWA ? 'replied on WhatsApp' : 'texted'}: “${v}”`, 'sms-in');
  if (/^stop$/i.test(v)) { session.closed = true; return sms(`You're unsubscribed and won't get more texts from ${app.biz.name}.`); }
  if (/^c(onfirm)?$/i.test(v) && session.booked) {
    session.confirmed = true; setStatus('Confirmed by customer', 'done');
    timeline('Customer confirmed by text', 'lead');
    return sms(`Confirmed. See you then! We'll text a reminder the evening before.`);
  }
  if (/^r(eschedule)?$/i.test(v) && session.booked) { session.awaitingDay = true; return sms(`No problem. What day and time works better?`); }
  if (session.awaitingDay) {
    session.awaitingDay = false;
    field('slot', v + ' (moved by text)');
    setStatus('Rescheduled by text', 'done');
    timeline(`Rescheduled to “${v}”`, 'lead');
    return sms(`Done. I've moved you to ${v}. Reply C to confirm.`);
  }
  return sms(`Thanks, I've added that to your booking notes so the technician sees it.`);
}

async function connectWhatsApp() {
  const raw = $('#phone').value.trim();
  session.phone = formatPhone(raw);
  session.since = Date.now() - 60e3;
  session.seen = new Set();
  const digits = app.wa.number.replace(/\D/g, '');
  const link = `https://wa.me/${digits}?text=${encodeURIComponent('join ' + app.wa.joinCode)}`;
  $('#waLink').href = link;
  $('#waCode').textContent = 'join ' + app.wa.joinCode;
  $('#waNumber').textContent = app.wa.number;
  $('#waState').textContent = 'Waiting for your WhatsApp message…';
  $('#phoneForm').hidden = true;
  $('#waStep').hidden = false;
  session.waiting = true;
  clearTimeout(session.poll);
  session.wa = true;
  pollInbox();
  // When the join message arrives, start the call automatically.
  const check = setInterval(() => {
    if (!session.waiting) return clearInterval(check);
    if (session.joined) { clearInterval(check); waReady(); }
  }, 500);
}
function waReady() {
  if (!session.waiting) return;
  session.waiting = false;
  $('#waState').textContent = 'WhatsApp connected ✓';
  setTimeout(() => { $('#waStep').hidden = true; }, 1200);
  requestCallback({ preventDefault() { } });
}
function skipWhatsApp() {
  session.waiting = false;
  session.wa = false;
  session.skipWA = true;
  clearTimeout(session.poll);
  $('#waStep').hidden = true;
  requestCallback({ preventDefault() { } });
}

function init() {
  loadWhatsAppConfig();
  $('#samples').innerHTML = SAMPLES.map(s => `<button type="button" class="sample" data-id="${s.id}">${esc(s.label)}</button>`).join('');
  $('#samples').addEventListener('click', e => {
    const b = e.target.closest('[data-id]'); if (!b) return;
    const s = SAMPLES.find(x => x.id === b.dataset.id);
    $('#url').value = '';
    build({ text: s.text, url: '' });
  });
  $('#urlForm').addEventListener('submit', e => {
    e.preventDefault();
    let url = $('#url').value.trim(); if (!url) return;
    if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
    build({ url });
  });
  $('#pasteBtn').addEventListener('click', () => {
    const t = $('#pasteText').value.trim(); if (t.length < 50) return;
    build({ text: t, url: '' });
  });
  $('#bizName').addEventListener('input', updateGreeting);
  $('#agentName').addEventListener('input', updateGreeting);
  $('#phoneForm').addEventListener('submit', requestCallback);
  $('#acceptBtn').addEventListener('click', acceptCall);
  $('#declineBtn').addEventListener('click', declineCall);
  $('#hangBtn').addEventListener('click', () => endCall('You hung up'));
  $('#callAgain').addEventListener('click', () => { resetCall(); $('#phone').focus(); });
  $('#replyForm').addEventListener('submit', e => {
    e.preventDefault();
    const v = $('#reply').value; $('#reply').value = '';
    userSays(v);
  });
  $('#smsForm').addEventListener('submit', smsReply);
  $('#waJoined').addEventListener('click', () => { session.joined = true; waReady(); });
  $('#waSkip').addEventListener('click', skipWhatsApp);
  $('#voiceOn').addEventListener('change', e => { app.voiceOn = e.target.checked; if (!app.voiceOn && synth) synth.cancel(); });
  const mic = $('#micOn');
  if (!SR) { mic.checked = false; mic.disabled = true; mic.parentElement.title = 'Speech recognition needs Chrome, Edge or Safari'; }
  mic.addEventListener('change', e => { app.micOn = e.target.checked; if (!app.micOn) try { rec?.abort(); } catch { } setMic('idle'); });
}

if (typeof document !== 'undefined' && document.querySelector('#urlForm')) init();
if (typeof module !== 'undefined') module.exports = { extract, Receptionist };
