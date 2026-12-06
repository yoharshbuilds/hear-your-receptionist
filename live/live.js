'use strict';
/* Ava live receptionist: Sarvam-powered call (chat + Bulbul TTS + Saaras STT),
   live text thread and live booking card. Reuses extract(), Receptionist,
   nextSlots() and SAMPLES from ../receptionist.js. Wrapped in an IIFE so its
   names don't clash with that file's globals. */
(() => {
  const q = s => document.querySelector(s);
  const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const now = () => new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const dur = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  const API = () => window.API_BASE || '';
  const LANG_NAME = { 'en-IN': 'English', 'hi-IN': 'Hindi', 'bn-IN': 'Bengali', 'gu-IN': 'Gujarati', 'kn-IN': 'Kannada', 'ml-IN': 'Malayalam', 'mr-IN': 'Marathi', 'od-IN': 'Odia', 'pa-IN': 'Punjabi', 'ta-IN': 'Tamil', 'te-IN': 'Telugu' };
  const TECH = ['Sam', 'Jordan', 'Alex', 'Riley', 'Casey', 'Morgan'];
  const EMPTY = { service: null, priority: null, name: null, address: null, address_confirmed: false, slot: null, notes: null };

  const st = {
    biz: null, sarvam: false, history: [], booking: { ...EMPTY }, lang: 'en-IN',
    phone: '', ref: '', tech: '', start: 0, tick: null, active: false, busy: false,
    booked: false, awaitingDay: false, slots: [], fallback: null, outcome: null,
  };

  // ---------------------------------------------------------------- build
  async function build(source) {
    q('#error').hidden = true;
    const steps = q('#steps'); steps.hidden = false;
    [...steps.children].forEach(li => li.className = '');
    const mark = (i, c) => steps.children[i].className = c;
    try {
      mark(0, 'doing');
      const raw = source.text ?? await readWebsite(source.url);
      mark(0, 'done'); mark(1, 'doing'); await wait(300);
      st.biz = extract(raw, source.url || '');
      mark(1, 'done'); mark(2, 'doing'); await wait(300);
      renderProfile();
      mark(2, 'done'); mark(3, 'done');
      q('#studio').hidden = false;
      q('#studio').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (e) {
      steps.hidden = true;
      q('#error').hidden = false;
      q('#error').textContent = `Couldn't read that website (${e.message}). Some sites block readers; try another or use a sample.`;
    }
  }

  function renderProfile() {
    const b = st.biz;
    document.querySelectorAll('.bizname').forEach(el => el.textContent = b.name);
    document.querySelectorAll('.bizphone').forEach(el => el.textContent = b.phone || '');
    q('#heroBiz').textContent = b.name;
    const chips = [
      ...b.services.slice(0, 5).map(s => `<span class="chip">${h(s.name)}</span>`),
      ...b.area.slice(0, 4).map(a => `<span class="chip">📍 ${h(a)}</span>`),
      b.is247 ? '<span class="chip k">24/7</span>' : b.hours ? `<span class="chip">${h(b.hours)}</span>` : '',
      ...b.extras.slice(0, 2).map(x => `<span class="chip k">${h(x)}</span>`),
    ];
    q('#profile').innerHTML = chips.join('');
    q('#phone').placeholder = { US: '+1 602 555 0100', GB: '+44 7700 900123', AE: '+971 50 123 4567' }[b.country] || '+91 98765 43210';
    resetSession();
  }

  // ---------------------------------------------------------------- slots + prompt
  function makeSlots() {
    const all = [...nextSlots(true, st.biz), ...nextSlots(false, st.biz)];
    return [...new Set(all)];
  }

  function systemPrompt() {
    const b = st.biz, agent = q('#agentName').value.trim() || 'Ava';
    const market = { US: 'the United States', GB: 'the United Kingdom', AE: 'the UAE' }[b.country];
    const emergencyNo = { US: '911', GB: '999 (gas: 0800 111 999)', AE: '999' }[b.country];
    return `You are ${agent}, the phone receptionist for ${b.name}, a home-services company in ${market}. You are on a live phone call.

BUSINESS FACTS (use only these; never invent others):
- Services: ${b.services.map(s => s.name).join(', ') || 'general home repairs'}
- Trades: ${b.trades.map(t => TRADE_LABEL[t]).join(', ') || 'home services'}
- Service area: ${b.area.join(', ') || 'local area (not listed)'}
- Hours: ${b.is247 ? '24/7 including emergencies' : b.hours || 'not listed'}${b.emergency && !b.is247 ? ', emergencies handled' : ''}
- Phone: ${b.phone || 'not listed'}
- Plan: ${b.membership || 'none listed'}
- Extras: ${b.extras.join(', ') || 'none'}

AVAILABLE SLOTS (offer at most two; the "today" slot only for emergencies): ${st.slots.map(s => `"${s}"`).join(', ')}

HOW TO RUN THE CALL
- Goal: book the job quickly and kindly. Collect, one question at a time: the problem, the caller's name, the full address (read it back and get a yes), then a slot from the list.
- Speak like a warm, efficient human receptionist. Each "say" is 1–2 short sentences (under 35 words), spoken style, no lists, no emojis, no markdown.
- LANGUAGE: each caller message starts with [lang xx-IN]. Reply in that language (if they mix Hindi and English, reply in the same mix in Latin script or Devanagari as they did). Set reply_language to the language you used. Keep booking fields in English.
- Emergencies (flooding, burst pipe, no heat or no cooling in extreme weather, sparks): set priority "Emergency" and offer the today slot first.
- If they smell gas or burning: tell them to leave the building now and call ${emergencyNo} from outside, then end the call with outcome "safety".
- If asked whether you are an AI, say yes, you're the company's AI assistant and can transfer them to a person any time.
- If they ask for a human: say you'll transfer them, end with outcome "transferred".
- Never quote prices. Say the technician gives an upfront price before any work starts.
- If the job is outside the listed trades, say politely that ${b.name} doesn't do that and mention what you do.
- After the slot is chosen, confirm it, say they'll get a text confirmation, and ask if there's anything else. If they say no, thank them by name and end with outcome "booked".

OUTPUT: reply with ONLY a JSON object, no other text:
{"say": string, "reply_language": string, "booking": {"service": string|null, "priority": "Emergency"|"Standard"|null, "name": string|null, "address": string|null, "address_confirmed": boolean, "slot": string|null, "notes": string|null}, "end": boolean, "outcome": "booked"|"transferred"|"safety"|"not_booked"|null}
"booking" always carries every field captured so far. "service" must be one of the listed services when possible. "slot" must be copied exactly from AVAILABLE SLOTS.`;
  }

  function parseModel(text) {
    const m = String(text || '').match(/\{[\s\S]*\}/);
    if (!m) throw new Error('No JSON in model reply');
    const o = JSON.parse(m[0]);
    if (typeof o.say !== 'string' || !o.say.trim()) throw new Error('Empty reply');
    o.booking = { ...EMPTY, ...st.booking, ...(o.booking || {}) };
    return o;
  }

  // ---------------------------------------------------------------- Sarvam I/O
  async function post(path, body) {
    const r = await fetch(API() + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
    return j;
  }

  let audioEl = null;
  async function speak(text, lang) {
    if (audioEl) { audioEl.pause(); audioEl = null; }
    if (st.sarvam) {
      try {
        const { audio, mime } = await post('/api/tts', { text, language: lang, speaker: q('#speaker').value });
        if (audio) {
          audioEl = new Audio(`data:${mime};base64,${audio}`);
          await new Promise(res => { audioEl.onended = audioEl.onerror = res; audioEl.play().catch(res); });
          return;
        }
      } catch (e) { console.warn('TTS failed, using browser voice', e); }
    }
    if (!window.speechSynthesis) return;
    await new Promise(res => {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = lang === 'en-IN' ? 'en-IN' : lang;
      u.onend = u.onerror = res;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    });
  }

  // Recording: tap to start, tap to stop and send.
  let recorder = null, chunks = [], recTimer = null;
  async function toggleMic() {
    if (recorder && recorder.state === 'recording') { recorder.stop(); return; }
    if (st.busy || !st.active) return;
    if (!st.sarvam) return fallbackListen();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find(t => window.MediaRecorder?.isTypeSupported?.(t)) || '';
      recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      chunks = [];
      recorder.ondataavailable = e => e.data.size && chunks.push(e.data);
      recorder.onstop = async () => {
        clearTimeout(recTimer);
        stream.getTracks().forEach(t => t.stop());
        setMic('idle');
        const blob = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 1500) return;
        const thinking = bubble('caller', 'Transcribing…', true);
        try {
          const b64 = await blobToB64(blob);
          const { transcript, language } = await post('/api/stt', { audio: b64, mime: blob.type });
          thinking.remove();
          if (!transcript.trim()) { q('#micHint').textContent = "Didn't catch that. Try again, or type."; return; }
          if (language && LANG_NAME[language]) st.lang = language;
          callerSays(transcript.trim(), true);
        } catch (e) {
          thinking.remove();
          q('#micHint').textContent = `Couldn't transcribe (${e.message}). You can type instead.`;
        }
      };
      recorder.start();
      setMic('rec');
      recTimer = setTimeout(() => recorder?.state === 'recording' && recorder.stop(), 25000);
    } catch (e) {
      q('#micHint').textContent = 'Microphone blocked. Allow it in the browser, or type instead.';
    }
  }
  const blobToB64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });
  function setMic(s) {
    const m = q('#mic');
    m.classList.toggle('rec', s === 'rec');
    q('#micHint').textContent = s === 'rec' ? 'Listening… tap again to send' : 'Tap to talk, tap again to send';
  }

  // Browser speech recognition when Sarvam is off
  function fallbackListen() {
    const SRc = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SRc) { q('#micHint').textContent = 'Voice input needs Chrome, Edge or Safari here. Type instead.'; return; }
    const r = new SRc(); r.lang = 'en-US';
    r.onresult = e => callerSays(e.results[0][0].transcript, false);
    r.onend = () => setMic('idle');
    r.start(); setMic('rec');
  }

  // ---------------------------------------------------------------- call flow
  function bubble(who, text, temp = false, meta = '') {
    const d = document.createElement('div');
    d.className = `bubble ${who}${temp ? ' thinking' : ''}`;
    d.innerHTML = h(text) + (meta ? `<small>${h(meta)}</small>` : '');
    q('#transcript').appendChild(d);
    q('#transcript').scrollTop = q('#transcript').scrollHeight;
    return d;
  }

  function resetSession() {
    if (audioEl) audioEl.pause();
    clearInterval(st.tick);
    Object.assign(st, { history: [], booking: { ...EMPTY }, lang: 'en-IN', ref: '', start: 0, active: false, busy: false, booked: false, awaitingDay: false, fallback: null, outcome: null });
    q('#transcript').innerHTML = '';
    q('#thread').innerHTML = '<p class="empty muted">Texts from the business show up here during the call.</p>';
    q('#timeline').innerHTML = '';
    q('#talk').hidden = true; q('#incoming').hidden = true;
    q('#callDevice').classList.remove('ringing');
    q('#callState').textContent = 'Ready when you are';
    q('#timer').textContent = '';
    q('#callMe').disabled = false;
    for (const k of ['ref', 'service', 'priority', 'name', 'address', 'slot', 'language']) setField(k, '—', true);
    setStatus('Waiting');
  }

  function setField(k, v, pending = false, cls = '') {
    const dd = q(`#bk [data-k="${k}"] dd`);
    if (!dd || dd.textContent === v) return;
    dd.textContent = v;
    dd.className = pending ? 'pending' : `flash ${cls}`;
  }
  const setStatus = (t, c = '') => { const s = q('#bkStatus'); s.textContent = t; s.className = 'bk-status ' + c; };
  function timeline(text, kind = '') {
    const li = document.createElement('li');
    li.className = kind;
    li.innerHTML = `<time>${now()} · ${st.start ? dur(Date.now() - st.start) : '—'}</time><span>${h(text)}</span>`;
    q('#timeline').appendChild(li);
    q('#timeline').scrollTop = q('#timeline').scrollHeight;
  }

  async function text(msg, from = 'biz') {
    const th = q('#thread');
    th.querySelector('.empty')?.remove();
    if (from === 'biz') {
      const t = document.createElement('div');
      t.className = 'sms typing'; t.innerHTML = '<span><i></i><i></i><i></i></span>';
      th.appendChild(t); th.scrollTop = th.scrollHeight;
      await wait(800); t.remove();
    }
    const d = document.createElement('div');
    d.className = 'sms ' + from;
    d.innerHTML = `<span>${h(msg)}</span><small>${now()}${from === 'me' ? ' ✓✓' : ''}</small>`;
    th.appendChild(d); th.scrollTop = th.scrollHeight;
    if (from === 'biz') timeline(`Text: “${msg.length > 46 ? msg.slice(0, 46) + '…' : msg}”`, 'tl-sms');
  }

  async function callMe() {
    const raw = q('#phone').value.trim();
    if (raw.replace(/\D/g, '').length < 7) { q('#phone').focus(); q('#phone').placeholder = 'Enter your number first'; return; }
    resetSession();
    st.phone = raw; st.ref = 'BK-' + Math.floor(1000 + Math.random() * 9000);
    st.tech = TECH[Math.floor(Math.random() * TECH.length)];
    st.slots = makeSlots();
    q('#callMe').disabled = true;
    q('#smsTo').textContent = 'to ' + raw;
    setField('ref', st.ref);
    setStatus('New lead');
    const t0 = Date.now();
    timeline(`Lead from ${raw}`, 'lead');
    await text(`Hi! This is ${q('#agentName').value || 'Ava'} from ${st.biz.name}. Calling you right now from ${st.biz.phone || 'our main line'}. If you miss it, just reply here.`);
    timeline(`Calling back · ${((Date.now() - t0) / 1000).toFixed(1)}s after the request`, 'lead');
    q('#callState').textContent = `Incoming call from ${st.biz.phone || st.biz.name}`;
    q('#callDevice').classList.add('ringing');
    q('#incoming').hidden = false;
  }

  async function accept() {
    q('#incoming').hidden = true;
    q('#callDevice').classList.remove('ringing');
    q('#talk').hidden = false;
    st.active = true; st.start = Date.now();
    st.tick = setInterval(() => q('#timer').textContent = dur(Date.now() - st.start), 500);
    q('#callState').textContent = 'On call';
    setStatus('On call', 'live');
    timeline('Call connected');
    if (!st.sarvam) st.fallback = new Receptionist(st.biz, q('#agentName').value.trim() || 'Ava');
    const greet = `Thanks for calling ${st.biz.name}, this is ${q('#agentName').value.trim() || 'Ava'}. Is this an emergency, or how can I help you today?`;
    st.history = [{ role: 'system', content: systemPrompt() }, { role: 'assistant', content: JSON.stringify({ say: greet, reply_language: 'en-IN', booking: EMPTY, end: false, outcome: null }) }];
    await agentTurn(greet, 'en-IN');
  }

  async function decline() {
    q('#incoming').hidden = true;
    q('#callDevice').classList.remove('ringing');
    q('#callState').textContent = 'Missed call';
    timeline('Call not answered');
    setStatus('Missed · following up by text');
    await text(`Sorry we missed you! What's going on? Reply here and I'll get you booked, or call us on ${st.biz.phone || 'our main line'}.`);
    q('#callMe').disabled = false;
  }

  async function agentTurn(say, lang) {
    bubble('agent', say, false, lang !== 'en-IN' ? LANG_NAME[lang] || lang : '');
    q('#callState').textContent = 'Speaking…';
    q('#mic').disabled = true;
    await speak(say, lang);
    q('#mic').disabled = false;
    if (st.active) q('#callState').textContent = 'On call · your turn';
  }

  async function callerSays(said, fromVoice) {
    if (!st.active || st.busy || !said.trim()) return;
    st.busy = true;
    bubble('caller', said, false, fromVoice && st.lang !== 'en-IN' ? `heard in ${LANG_NAME[st.lang]}` : '');
    const thinking = bubble('agent', '…', true);
    let reply;
    try {
      if (st.sarvam) {
        st.history.push({ role: 'user', content: `[lang ${st.lang}] ${said}` });
        const { content } = await post('/api/chat', { messages: st.history.slice(0, 1).concat(st.history.slice(-24)) });
        reply = parseModel(content);
        st.history.push({ role: 'assistant', content: JSON.stringify(reply) });
      } else {
        reply = ruleTurn(said);
      }
    } catch (e) {
      console.warn('Sarvam chat failed, switching to scripted mode', e);
      if (!st.fallback) { st.fallback = new Receptionist(st.biz, q('#agentName').value.trim() || 'Ava'); syncFallback(); }
      reply = ruleTurn(said);
    }
    thinking.remove();
    const speaking = agentTurn(reply.say, reply.reply_language || st.lang);
    applyBooking(reply.booking);
    if (reply.reply_language) setField('language', LANG_NAME[reply.reply_language] || reply.reply_language);
    await speaking;
    st.busy = false;
    if (reply.end) endCall(reply.outcome);
  }

  // Scripted fallback (English rules from ../receptionist.js), mapped to the same shape.
  function syncFallback() {
    const f = st.fallback, b = st.booking;
    if (b.service) { f.data.issue = b.service; f.state = 'name'; }
    if (b.name) { f.data.name = b.name; f.state = 'address'; }
  }
  function ruleTurn(said) {
    const f = st.fallback || (st.fallback = new Receptionist(st.biz, q('#agentName').value.trim() || 'Ava'));
    const out = f.handle(said);
    const d = f.data;
    return {
      say: out.say, reply_language: 'en-IN',
      booking: {
        service: d.issue ? f.service() : null,
        priority: d.issue ? (d.urgent ? 'Emergency' : 'Standard') : null,
        name: d.name || null, address: d.address || null,
        address_confirmed: !!d.slots, slot: d.slot || null, notes: null,
      },
      end: !!out.end,
      outcome: out.tag === 'Booked' ? 'booked' : out.tag === 'Transferred to a human' ? 'transferred' : out.tag === 'Gas safety script' ? 'safety' : out.end ? 'not_booked' : null,
    };
  }

  // Diff the booking and fire card updates + texts for anything new.
  function applyBooking(nb) {
    const ob = st.booking;
    st.booking = { ...ob, ...nb };
    const b = st.booking;
    if (b.service && b.service !== ob.service) {
      setField('service', b.service);
      setField('priority', b.priority || 'Standard', false, b.priority === 'Emergency' ? 'urgent' : '');
      timeline(`Issue: ${b.service}${b.priority === 'Emergency' ? ' (emergency)' : ''}`);
      text(`Got it: ${b.service}${b.priority === 'Emergency' ? '. Marked as an EMERGENCY, so you go to the front of the queue' : ''}. Your ref is ${st.ref}.`);
    } else if (b.priority && b.priority !== ob.priority) {
      setField('priority', b.priority, false, b.priority === 'Emergency' ? 'urgent' : '');
    }
    if (b.name && b.name !== ob.name) { setField('name', b.name); timeline(`Caller: ${b.name}`); }
    if (b.address && b.address !== ob.address) setField('address', b.address + (b.address_confirmed ? ' ✓' : ''));
    if (b.address_confirmed && !ob.address_confirmed && b.address) {
      setField('address', b.address + ' ✓');
      timeline('Address confirmed');
      text(`Address on file: ${b.address}. Pick a time on the call and I'll text you the booking.`);
    }
    if (b.slot && b.slot !== ob.slot) {
      st.booked = true;
      setField('slot', b.slot);
      setStatus('Booked', 'done');
      timeline(`Booked: ${b.slot}`, 'lead');
      text(`Booked: ${b.service || 'your visit'} with ${st.biz.name}, ${b.slot}${b.address ? `, at ${b.address}` : ''}. Reply C to confirm or R to reschedule.`);
    }
  }

  async function endCall(outcome) {
    if (!st.active) return;
    st.active = false;
    clearInterval(st.tick);
    if (recorder?.state === 'recording') recorder.stop();
    const length = dur(Date.now() - st.start);
    q('#talk').hidden = true;
    q('#callState').textContent = `Call ended · ${length}`;
    q('#callMe').disabled = false;
    timeline(`Call ended · ${length}`);
    const b = st.booking, first = (b.name || '').split(' ')[0];
    if (st.booked) {
      setStatus('Booked', 'done');
      await text(`Call summary (${length}): ${b.service || 'visit'}, ${(b.priority || 'standard').toLowerCase()} priority, ${b.slot}. Ref ${st.ref}. Thanks${first ? ', ' + first : ''}!`);
      await wait(2200);
      await text(`${st.tech} is your technician (4.9★, licensed and insured). They'll text you when they're on the way.`);
      timeline(`Technician assigned: ${st.tech}`, 'lead');
    } else if (outcome === 'transferred') {
      setStatus('Transferred');
      await text(`Connecting you with our team now. Everything you told us is saved under ref ${st.ref}, so you won't need to repeat yourself.`);
    } else if (outcome !== 'safety') {
      setStatus('Not booked · follow-up');
      await text(`Thanks for calling${first ? ', ' + first : ''}. We didn't get a time booked. Reply with a day that suits you and I'll lock it in.`);
    }
  }

  async function smsReply(e) {
    e.preventDefault();
    const v = q('#smsInput').value.trim(); if (!v) return;
    q('#smsInput').value = '';
    await text(v, 'me');
    timeline(`Customer texted: “${v}”`, 'tl-sms');
    if (/^stop$/i.test(v)) return text(`You're unsubscribed and won't get more texts.`);
    if (/^c(onfirm)?$/i.test(v) && st.booked) { setStatus('Confirmed by customer', 'done'); timeline('Customer confirmed', 'lead'); return text(`Confirmed. See you then! We'll send a reminder the evening before.`); }
    if (/^r(eschedule)?$/i.test(v) && st.booked) { st.awaitingDay = true; return text(`No problem. What day and time works better?`); }
    if (st.awaitingDay) { st.awaitingDay = false; setField('slot', `${v} (moved by text)`); setStatus('Rescheduled', 'done'); timeline(`Rescheduled: ${v}`, 'lead'); return text(`Done, you're moved to ${v}. Reply C to confirm.`); }
    return text(`Thanks, I've added that to your booking notes for the technician.`);
  }

  // ---------------------------------------------------------------- init
  async function init() {
    q('#samples').innerHTML = SAMPLES.map(s => `<button type="button" data-id="${s.id}">${h(s.label)}</button>`).join('');
    q('#samples').addEventListener('click', e => {
      const b = e.target.closest('[data-id]'); if (!b) return;
      build({ text: SAMPLES.find(s => s.id === b.dataset.id).text, url: '' });
    });
    q('#buildForm').addEventListener('submit', e => {
      e.preventDefault();
      let url = q('#url').value.trim(); if (!url) return;
      if (!/^https?:\/\//i.test(url)) url = 'https://' + url;
      build({ url });
    });
    q('#callMe').addEventListener('click', callMe);
    q('#accept').addEventListener('click', accept);
    q('#decline').addEventListener('click', decline);
    q('#hang').addEventListener('click', () => endCall('not_booked'));
    q('#mic').addEventListener('click', toggleMic);
    q('#typeForm').addEventListener('submit', e => { e.preventDefault(); const v = q('#typeInput').value; q('#typeInput').value = ''; callerSays(v, false); });
    q('#smsForm').addEventListener('submit', smsReply);
    try {
      const r = await fetch(API() + '/api/status');
      st.sarvam = r.ok && (await r.json()).sarvam;
    } catch { st.sarvam = false; }
    const eng = q('#engine');
    eng.textContent = st.sarvam ? '● Sarvam AI connected' : '● Scripted mode (Sarvam server not running)';
    eng.classList.toggle('on', st.sarvam);
  }
  init();
  window.__ava = { st, build, callMe, accept, callerSays, smsReply };
})();
