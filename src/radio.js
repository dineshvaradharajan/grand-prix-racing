// Team radio: a queue of short exchanges between the race engineer and the driver, shown in a broadcast-style
// panel with a radio click, and read out by the browser's speech voice when that option is on.
// say(key, lines, { prio, cool }) — lines = [['ENG' | 'DRV', text], ...]; the same key is not repeated within `cool` seconds.
export function makeRadio({ $, getCtx, muted, voiceOn }) {
  const box = $('radio'), who = $('rWho'), txt = $('rText'), chip = $('rChip');
  let queue = [], cur = null, lineI = 0, lineT = 0, lineDur = 0, speaking = false, team = null, driver = null, hideT = 0;
  const last = new Map(), FRESH = { 1: 7, 2: 16 };             // seconds a waiting message stays worth saying, by prio (3: always)
  let now = 0;

  function setCar(t, d) { team = t; driver = d; chip.style.background = t.chip; }
  function clear() {
    queue = []; cur = null; last.clear(); box.classList.add('hidden'); box.classList.remove('talk');
    if (window.speechSynthesis) speechSynthesis.cancel();
  }
  function say(key, lines, { prio = 1, cool = 20 } = {}) {
    if (!team) return;
    if (last.has(key) && now - last.get(key) < cool) return;
    last.set(key, now);
    // drop stale low-priority chatter if something more important is waiting
    if (prio >= 3) queue = queue.filter(q => q.prio >= 2);
    queue.push({ key, lines, prio, at: now });
    queue.sort((a, b) => b.prio - a.prio || a.at - b.at);
    if (queue.length > 4) queue.length = 4;
    // something urgent (damage, safety car, the finish) cuts into routine chatter
    if (cur && prio >= 3 && cur.prio < 3) { cur = null; if (window.speechSynthesis) speechSynthesis.cancel(); }
  }
  function click() {
    const a = getCtx(); if (!a || muted()) return;
    const n = a.sampleRate * 0.09, buf = a.createBuffer(1, n, a.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
    const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 0.8; g.gain.value = 0.12;
    s.buffer = buf; s.connect(f).connect(g).connect(a.destination); s.start();
  }
  function startLine() {
    const [w, text] = cur.lines[lineI];
    who.textContent = w === 'DRV' ? `CAR ${driver.num ?? team.num} · ${driver.first} ${driver.last}`.toUpperCase() : 'RACE ENGINEER';
    box.classList.toggle('drv', w === 'DRV');
    txt.textContent = `“${text}”`;
    box.classList.remove('hidden'); box.classList.add('talk');
    lineT = 0; lineDur = 1.6 + text.length * 0.055; speaking = false;
    click();
    if (voiceOn() && !muted() && window.speechSynthesis) {
      try {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(text.replace(/\bP(\d+)/g, 'P $1').replace(/\bBOX\b/gi, 'box'));
        u.rate = w === 'DRV' ? 1.12 : 1.05; u.pitch = w === 'DRV' ? 1.1 : 0.85; u.volume = 0.9;
        const en = speechSynthesis.getVoices().filter(v => /^en/i.test(v.lang));
        if (en.length) u.voice = en[(w === 'DRV' ? 1 : 0) % en.length];
        u.onend = () => { speaking = false; lineT = Math.max(lineT, lineDur - 0.4); };
        u.onerror = () => { speaking = false; };
        speaking = true; speechSynthesis.speak(u);
      } catch (e) { speaking = false; }
    }
  }
  function update(dt, paused) {
    now += dt;
    if (paused) return;
    if (!cur) {
      if (hideT > 0 && (hideT -= dt) <= 0) box.classList.add('hidden');
      queue = queue.filter(q => !(now - q.at > FRESH[q.prio]));       // old news is dropped
      if (!queue.length) return;
      cur = queue.shift(); lineI = 0; startLine(); return;
    }
    lineT += dt;
    if (lineT < lineDur) return;
    if (speaking) { if (lineT < lineDur + 3) return; speechSynthesis.cancel(); speaking = false; }
    click();
    const waiting = queue[0]?.prio > cur.prio;                         // something that matters more: skip the rest of the chat
    if (!waiting && ++lineI < cur.lines.length) { startLine(); return; }
    cur = null; box.classList.remove('talk'); hideT = 0.6; if (waiting) update(0, false);
  }
  return { say, update, clear, setCar, get busy() { return !!cur; } };
}
