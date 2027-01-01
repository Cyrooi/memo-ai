// Memo Ai v111 fresh open: a nice rotating heading phrase and one
// general-knowledge card every time the app is opened fresh. Fully
// on-device and offline; the pick is stable for this open and avoids
// repeating the last open's phrase/fact.
(function (global) {
  'use strict';

  const HEADINGS = [
    '{greet}{name} — let’s make something brilliant.',
    '{greet}{name}. What shall we discover today?',
    'A fresh start{name}. Ask me anything.',
    '{greet}{name} — small question, big answer?',
    'Ready when you are{name}. Let’s begin.',
    '{greet}{name}. Your ideas, beautifully done.',
    'Hello{name} — think it, ask it, build it.',
    '{greet}{name}. One tap closer to done.',
    'Welcome back{name}. What’s on your mind?',
    '{greet}{name} — let’s turn today into progress.',
    'A new moment{name}, a new possibility.',
    '{greet}{name}. Curious about anything?',
    'Let’s make it simple{name}, and make it great.',
    '{greet}{name} — your pocket genius is awake.',
    'Fresh page{name}. Where shall we go?',
    '{greet}{name}. Ask, plan, create, relax.',
    'Good to see you{name}. Let’s do wonders.',
    '{greet}{name} — knowledge is waiting.'
  ];

  // Short, checked general-knowledge facts. Question first, answer on tap.
  const FACTS = [
    { category: 'Space', question: 'Which planet has the longest day?', answer: 'Venus — one full spin takes about 243 Earth days, longer than its year.' },
    { category: 'Geography', question: 'Which is the largest hot desert on Earth?', answer: 'The Sahara in North Africa, covering about 9.2 million square kilometres.' },
    { category: 'Science', question: 'What gas do plants absorb for photosynthesis?', answer: 'Carbon dioxide. Plants use it with sunlight and water to make food and release oxygen.' },
    { category: 'India', question: 'Which Indian state has the longest coastline?', answer: 'Gujarat, with a coastline of roughly 1,600 kilometres.' },
    { category: 'Human body', question: 'Which is the largest organ of the human body?', answer: 'The skin — it protects the body and helps control temperature.' },
    { category: 'History', question: 'In which year did humans first land on the Moon?', answer: '1969, when Apollo 11 astronauts Neil Armstrong and Buzz Aldrin landed on 20 July.' },
    { category: 'Animals', question: 'Which mammal is known to lay eggs?', answer: 'The platypus (and echidnas). They are monotremes — egg-laying mammals.' },
    { category: 'Geography', question: 'Which river is generally considered the longest in the world?', answer: 'The Nile, at about 6,650 kilometres, though measurements of the Amazon are debated.' },
    { category: 'Science', question: 'At what temperature are Celsius and Fahrenheit equal?', answer: 'At −40 degrees — −40°C is exactly −40°F.' },
    { category: 'Technology', question: 'What does “WWW” stand for?', answer: 'World Wide Web, invented by Tim Berners-Lee at CERN in 1989.' },
    { category: 'Space', question: 'What is the closest star to Earth?', answer: 'The Sun. The next closest star system is Alpha Centauri, about 4.37 light-years away.' },
    { category: 'India', question: 'Which is India’s largest state by area?', answer: 'Rajasthan, covering about 342,000 square kilometres.' },
    { category: 'Geography', question: 'Which country has the most natural lakes?', answer: 'Canada — it holds a very large share of the world’s lakes.' },
    { category: 'Science', question: 'Which metal is liquid at room temperature?', answer: 'Mercury. Bromine is also liquid at room temperature, but it is not a metal.' },
    { category: 'Animals', question: 'How many hearts does an octopus have?', answer: 'Three — two pump blood to the gills and one pumps it to the body.' },
    { category: 'History', question: 'Which ancient civilisation built the pyramids of Giza?', answer: 'The ancient Egyptians, more than 4,500 years ago.' },
    { category: 'Human body', question: 'Which bone is the longest in the human body?', answer: 'The femur, or thigh bone.' },
    { category: 'Geography', question: 'What is the smallest country in the world?', answer: 'Vatican City, at about 0.49 square kilometres.' },
    { category: 'Science', question: 'What force keeps planets in orbit around the Sun?', answer: 'Gravity — the Sun’s mass pulls the planets toward it as they move.' },
    { category: 'Technology', question: 'Who is often called the first computer programmer?', answer: 'Ada Lovelace, for her work on Charles Babbage’s Analytical Engine in the 1840s.' },
    { category: 'Space', question: 'Which planet is known as the Red Planet?', answer: 'Mars, coloured by iron oxide — rust — on its surface.' },
    { category: 'India', question: 'Which is the highest mountain peak in India?', answer: 'Kangchenjunga, at 8,586 metres, on the India–Nepal border.' },
    { category: 'Animals', question: 'Which bird can fly backwards?', answer: 'The hummingbird, thanks to wings that rotate at the shoulder.' },
    { category: 'Geography', question: 'Which ocean is the largest?', answer: 'The Pacific Ocean, covering more area than all Earth’s land combined.' },
    { category: 'Science', question: 'What is H₂O more commonly called?', answer: 'Water — two hydrogen atoms joined to one oxygen atom.' },
    { category: 'History', question: 'When did India become independent?', answer: '15 August 1947, ending British colonial rule.' },
    { category: 'Human body', question: 'How many bones are in an adult human body?', answer: '206 bones. Babies are born with more, and some fuse as they grow.' },
    { category: 'Geography', question: 'Which is the longest river in India?', answer: 'The Ganga, flowing about 2,525 kilometres.' },
    { category: 'Space', question: 'What galaxy is our solar system part of?', answer: 'The Milky Way galaxy.' },
    { category: 'Technology', question: 'What year was the first iPhone released?', answer: '2007, when Apple launched the first iPhone.' },
    { category: 'Science', question: 'Which part of the atom has a negative charge?', answer: 'The electron, which moves around the atom’s nucleus.' },
    { category: 'Animals', question: 'What is a group of lions called?', answer: 'A pride — usually several females, their cubs and a few males.' },
    { category: 'Geography', question: 'Mount Everest sits on the border of Nepal and which other region?', answer: 'Tibet, in China.' },
    { category: 'India', question: 'Which city is known as the Pink City of India?', answer: 'Jaipur, the capital of Rajasthan, known for its pink-painted old city.' },
    { category: 'Science', question: 'Which vitamin does sunlight help the body produce?', answer: 'Vitamin D, which helps keep bones and muscles healthy.' },
    { category: 'History', question: 'Who painted the Mona Lisa?', answer: 'Leonardo da Vinci, in the early 1500s.' },
    { category: 'Space', question: 'Which planet has the most prominent ring system?', answer: 'Saturn, whose rings are mostly water ice and rock.' },
    { category: 'Geography', question: 'Which is the largest island in the world?', answer: 'Greenland, between the Arctic and Atlantic oceans.' },
    { category: 'Human body', question: 'Which blood cells carry oxygen?', answer: 'Red blood cells, using the protein haemoglobin.' },
    { category: 'Technology', question: 'What does “AI” stand for?', answer: 'Artificial intelligence — computer systems that can learn, reason and create.' }
  ];

  const STORE_KEY = 'memo-ai:fresh-open:v1';
  let sessionPick = null;

  function greetingForHour(hour) {
    const h = Number(hour);
    if (!Number.isFinite(h)) return 'Hello';
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  }

  function pickIndex(length, last, random) {
    if (length <= 1) return 0;
    const r = typeof random === 'function' ? random() : Math.random();
    let idx = Math.floor(Math.abs(r) * length) % length;
    if (idx === last) idx = (idx + 1) % length;
    return idx;
  }

  function readLast(storage) {
    try {
      const raw = storage && storage.getItem(STORE_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch { return {}; }
  }

  function saveLast(storage, pick) {
    try { if (storage) storage.setItem(STORE_KEY, JSON.stringify(pick)); } catch { /* private mode: still works for this open */ }
  }

  // One pick per fresh open. Repeated renders in the same open return the
  // same heading/fact; the next open rotates and avoids an instant repeat.
  function freshPick(options) {
    if (sessionPick && !(options && options.forceNew)) return sessionPick;
    const opts = options || {};
    const storage = opts.storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    const last = readLast(storage);
    const headingIndex = pickIndex(HEADINGS.length, Number(last.headingIndex), opts.random);
    const factIndex = pickIndex(FACTS.length, Number(last.factIndex), opts.random);
    sessionPick = { headingIndex, factIndex, revealed: false };
    saveLast(storage, { headingIndex, factIndex });
    return sessionPick;
  }

  function heading(options) {
    const opts = options || {};
    const pick = freshPick(opts);
    const name = String(opts.name || '').trim().slice(0, 24);
    const greet = greetingForHour(opts.hour == null ? new Date().getHours() : opts.hour);
    return HEADINGS[pick.headingIndex]
      .replace('{greet}', greet)
      .replace('{name}', name ? `, ${name}` : '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function fact(options) {
    const pick = freshPick(options || {});
    return { ...FACTS[pick.factIndex], index: pick.factIndex, revealed: !!pick.revealed };
  }

  function nextFact(options) {
    const opts = options || {};
    const pick = freshPick(opts);
    const storage = opts.storage || (typeof localStorage !== 'undefined' ? localStorage : null);
    pick.factIndex = pickIndex(FACTS.length, pick.factIndex, opts.random);
    pick.revealed = false;
    saveLast(storage, { headingIndex: pick.headingIndex, factIndex: pick.factIndex });
    return fact(opts);
  }

  function revealFact() {
    const pick = freshPick();
    pick.revealed = true;
    return fact();
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function cardHtml(options) {
    const f = fact(options || {});
    return `<div class="fresh-gk-card" data-fresh-gk>
      <div class="fresh-gk-top"><span class="fresh-gk-label">✨ General knowledge</span><span class="fresh-gk-cat">${escapeHtml(f.category)}</span></div>
      <p class="fresh-gk-q">${escapeHtml(f.question)}</p>
      ${f.revealed ? `<p class="fresh-gk-a">${escapeHtml(f.answer)}</p>` : ''}
      <div class="fresh-gk-actions">
        ${f.revealed ? '' : '<button class="fresh-gk-btn" type="button" data-fresh-action="reveal">Reveal answer</button>'}
        <button class="fresh-gk-btn fresh-gk-next" type="button" data-fresh-action="next">Another one</button>
      </div>
    </div>`;
  }

  function command(text) {
    const s = String(text || '').trim().toLowerCase();
    return /^(gk|general knowledge|did you know|knowledge card|fresh fact)$/.test(s) ? 'card' : '';
  }

  function cardText(options) {
    const f = fact(options || {});
    return `✨ **General knowledge · ${f.category}**\n\n**${f.question}**\n\n${f.answer}\n\nSay \`general knowledge\` anytime for another.`;
  }

  // Card buttons work wherever the card is rendered; one delegated listener.
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('click', (event) => {
      const btn = event.target && event.target.closest ? event.target.closest('[data-fresh-action]') : null;
      if (!btn) return;
      const card = btn.closest('[data-fresh-gk]');
      if (!card) return;
      if (btn.dataset.freshAction === 'reveal') revealFact();
      else if (btn.dataset.freshAction === 'next') nextFact();
      else return;
      card.outerHTML = cardHtml();
    });
  }

  const api = { HEADINGS, FACTS, greetingForHour, pickIndex, freshPick, heading, fact, nextFact, revealFact, cardHtml, command, cardText, escapeHtml };
  global.MemoFresh = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
