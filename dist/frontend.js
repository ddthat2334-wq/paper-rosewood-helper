/* Paper Rosewood 도우미 (루미버스 확장 프로그램, 화면 쪽 코드만 있음)
   - 입력한 글자 수와 별표(*) 단추, AI 답변 글자 수와 날짜
   - 새 응답을 만들기 전에 확인 창: 리롤 아이콘, 옆으로 밀기, 길게 누르기, + 메뉴의 재생성
   - 이어쓰기 전에 고르는 창: 마지막 답변 끝에 붙일지, 새 답변으로 이어 갈지
   - 토큰 영수증 확장의 화면에서 모델 이름을 짧게 보임(그 확장의 파일, 계산, 설정은 건드리지 않음)
   - 전체 턴수와 모델 이름을 테마에 정확하게 알려 줌
   - 위로 올려 읽는 동안 지난 메시지의 높이가 늦게 바뀌어도 읽던 자리를 지켜 줌
   - 익명 커뮤니티와 사이드 스토리 확장의 화면에 테마의 색과 글꼴이 닿게 하고, 본문 위에 뜨던 커뮤니티 단추를
     맨 윗줄의 작은 아이콘으로 옮김(그 확장들의 파일, 기능, 설정은 건드리지 않음)
   권한을 쓰지 않고, 아무것도 밖으로 보내지 않으며, 대화 글을 저장하지 않음 */

const FLAG = 'data-paper-ext';
const CARD = ':is([data-component="MinimalMessage"],[data-component="BubbleMessage"])';
const NEXT = '[data-component="SwipeControls"] button[class*="_next_"]';
const REGEN = '[data-composer-action="regen"] > button';
const CONT = '[data-composer-action="continue"] > button';
const SEND = '[data-component="InputArea"] [class*="_sendBtn_"]:not([class*="_sendBtnStop_"])';
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/* ---------- 글자 세기 ---------- */
// 그림 글자나 풀어 쓴 한글처럼 여러 부호가 한 글자를 이루는 글이 있을 때만 느린 방법을 씀
const COMPLEX = /[\u0300-\u036f\u1100-\u11ff\u200d\ufe00-\ufe0f\ud800-\udfff]/;
let segmenter;
export function countChars(text) {
  if (!text) return 0;
  if (!COMPLEX.test(text)) return text.length;
  try {
    segmenter ||= new Intl.Segmenter('ko', { granularity: 'grapheme' });
    let n = 0;
    for (const _ of segmenter.segment(text)) n++;
    return n;
  } catch {
    return [...text].length;
  }
}

/** 커서 자리의 별표가 아직 닫히지 않았는가. \* 는 글자 그대로의 별표라서 세지 않음.
    커서 앞의 별표가 홀수 개여도, 커서 뒤에 그 짝이 있으면 닫힌 것 */
export function starOpen(text, caret) {
  let before = 0;
  let total = 0;
  let next = -1; // 커서 뒤의 첫 별표
  for (let i = text.indexOf('*'); i !== -1; i = text.indexOf('*', i + 1)) {
    if (text[i - 1] === '\\') continue;
    total++;
    if (i < caret) before++;
    else if (next === -1) next = i;
  }
  if (before % 2 === 0) return false;
  if (next === -1) return true;
  if (total % 2 === 0) return false;
  // 짝 없는 별표가 하나 있음. 뒤의 별표가 새 서술을 여는 모양(앞은 빈칸, 뒤는 글자)이면 지금 자리가 열린 것
  return /\s/.test(text[next - 1]) && /\S/.test(text[next + 1] || '');
}

const two = (n) => String(n).padStart(2, '0');
export function shortDate(ms) {
  const d = new Date(ms);
  return `${MONTH[d.getMonth()]} ${d.getDate()}, ${two(d.getHours())}:${two(d.getMinutes())}`;
}
export function longDate(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일 ${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** 연결 이름 "제공처/모델"을 나눔. "/"가 없으면 이름 전체가 모델 */
export function splitName(name) {
  const text = (name || '').trim();
  const first = text.indexOf('/');
  if (first === -1) return { model: text, provider: '' };
  return { model: text.slice(text.lastIndexOf('/') + 1).trim(), provider: text.slice(0, first).trim() };
}

const WORDS = { gpt: 'GPT', chatgpt: 'ChatGPT', glm: 'GLM', oss: 'OSS', deepseek: 'DeepSeek', minimax: 'MiniMax', vl: 'VL', it: 'IT', ai: 'AI', hd: 'HD', moe: 'MoE' };
/** "openrouter · google/gemini-3.8-flash" → "Gemini 3.8 Flash". 읽을 수 없는 이름이면 받은 그대로 */
export function shortModel(name) {
  const text = (name || '').trim();
  const words = text.slice(text.lastIndexOf('/') + 1)
    .replace(/[-@](?:20\d\d-?[01]\d-?[0-3]\d)(?=$|[-:@])/, '') // 모델 이름 끝에 붙는 날짜
    .split(/[-_:@\s]+/).filter(Boolean);
  const out = [];
  for (let i = 0; i < words.length; i++) {
    let word = words[i];
    // claude-opus-4-6 처럼 줄표로 적은 판 번호는 4.6으로
    if (/^\d{1,2}$/.test(word) && /^\d{1,2}$/.test(words[i + 1] || '')) word += `.${words[++i]}`;
    else if (/^\d+(?:\.\d+)?[bkm]$/i.test(word)) word = word.toUpperCase();
    else word = WORDS[word.toLowerCase()] || word[0].toUpperCase() + word.slice(1);
    out.push(word);
  }
  return out.join(' ') || text;
}

const cssText = (s) => `"${s.replace(/["\\\n\r\f]/g, (c) => `\\${c.codePointAt(0).toString(16)} `)}"`;

const STYLE = `
/* 포켓 휴대폰 안의 글: 손가락으로 길게 눌러 고를 수 있게(루미버스가 떠 있는 창 전체에서 막아 둠). 단추, 홈 화면, 끌어 옮기는 곳은 그대로 */
@media (pointer:coarse){
.lumiphone-widget-root .lumiphone-app-view:not(.lp-launcher){-webkit-user-select:text;user-select:text}
.lumiphone-widget-root .lumiphone-app-view :is(button,summary,select,label,[role="button"],[role="tab"],[role="switch"],[role="slider"],.lp-avatar,.lp-nav-subtitle){-webkit-user-select:none;user-select:none}
}
.paper-ext-tools{display:inline-flex;align-items:center;white-space:nowrap}
.paper-ext-count{font-size:11px;color:var(--lumiverse-text-muted);margin-right:4px}
.paper-ext-star{display:grid;place-items:center;width:36px;height:36px;margin:0;padding:0;border:0;border-radius:10px;background:none;color:var(--lumiverse-text-muted);font-size:18px;line-height:1;cursor:pointer}
.paper-ext-star[aria-pressed="true"]{color:var(--lumiverse-primary);background:color-mix(in srgb,var(--lumiverse-primary) 16%,transparent)}
.paper-ext-town{position:absolute;z-index:3;left:calc(61px + var(--p-turn-x,34px));top:calc(var(--app-interactive-safe-top,env(safe-area-inset-top,0px)) + 3px);display:grid;place-items:center;width:40px;height:40px;margin:0;padding:0;border:0;border-radius:12px;background:none;color:var(--p-muted,var(--lumiverse-text-muted));opacity:.85;cursor:pointer;-webkit-tap-highlight-color:transparent}
.paper-ext-town svg{display:block;width:18px;height:18px}
.paper-ext-town:active{background:var(--p-blush-soft,transparent)}
.paper-ext-meta{display:inline-flex;align-items:center;gap:8px;font-size:11px;color:var(--lumiverse-text-muted)}
.paper-ext-meta button{margin:0;padding:6px 0;border:0;background:none;color:inherit;font:inherit;cursor:pointer}
dialog.paper-ext-ask{position:fixed;inset:0;width:100%;max-width:none;height:100%;max-height:none;margin:0;padding:0;border:0;background:transparent;overflow:hidden;outline:none;overscroll-behavior:contain;touch-action:none}
dialog.paper-ext-ask::backdrop{background:transparent}
dialog.paper-ext-ask[open]{display:grid;place-items:center;background:var(--p-scrim,rgba(0,0,0,.42));animation:paper-ext-in .16s}
@keyframes paper-ext-in{from{opacity:0}}
.paper-ext-ask-box{box-sizing:border-box;width:min(280px,calc(100vw - 40px));padding:20px 18px 18px;border:1px solid var(--p-ask-line,var(--lumiverse-border));border-radius:16px;background:var(--p-ask-bg,var(--lumiverse-bg-elevated,var(--lumiverse-bg)));color:var(--p-ink,var(--lumiverse-text));box-shadow:0 10px 30px rgba(48,43,41,.14);font-family:var(--p-ui,var(--lumiverse-font-family,inherit));text-align:center}
.paper-ext-ask-icon{display:grid;place-items:center;width:42px;height:42px;margin:0 auto 15px;border-radius:50%;background:var(--p-blush,color-mix(in srgb,var(--lumiverse-primary) 16%,transparent));color:var(--p-rose,var(--lumiverse-primary))}
.paper-ext-ask-icon svg{width:18px;height:18px}
.paper-ext-ask b{display:block;font-size:16.5px;line-height:22px;font-weight:700;letter-spacing:-.3px}
.paper-ext-ask p{margin:6px 0 17px;font-size:12.5px;line-height:18px;color:var(--p-muted-ui,var(--lumiverse-text-muted))}
.paper-ext-ask-row{display:flex;gap:10px}
.paper-ext-ask-row button{flex:1 1 0;height:42px;margin:0;padding:0;border:0;border-radius:12px;font:500 14.5px/20px var(--p-ui,var(--lumiverse-font-family,inherit));cursor:pointer;-webkit-tap-highlight-color:transparent}
.paper-ext-ask-row [data-no]{background:var(--p-ask-no,color-mix(in srgb,var(--lumiverse-text) 9%,transparent));color:var(--p-ink,var(--lumiverse-text))}
.paper-ext-ask-row [data-yes]{background:var(--p-ask-yes,var(--lumiverse-primary));color:#fff}
.paper-ext-ask-row button:active,.paper-ext-ask-pick button:active{filter:brightness(.94)}
.paper-ext-ask-pick{display:flex;flex-direction:column;gap:9px}
.paper-ext-ask-pick button{box-sizing:border-box;width:100%;min-height:62px;margin:0;padding:10px 15px 11px;border:0;border-radius:13px;background:var(--p-ask-no,color-mix(in srgb,var(--lumiverse-text) 9%,transparent));color:var(--p-ink,var(--lumiverse-text));font:500 14.5px/20px var(--p-ui,var(--lumiverse-font-family,inherit));text-align:left;cursor:pointer;-webkit-tap-highlight-color:transparent}
.paper-ext-ask-pick small{display:block;margin-top:2px;font-size:12px;line-height:17px;font-weight:400;color:var(--p-muted-ui,var(--lumiverse-text-muted))}
.paper-ext-ask-pick .paper-ext-first{background:var(--p-ask-yes,var(--lumiverse-primary));color:#fff}
.paper-ext-ask-pick .paper-ext-first small{color:rgba(255,255,255,.86)}
.paper-ext-ask-pick [data-no]{min-height:40px;margin-bottom:-8px;padding:0;background:none;color:var(--p-muted-ui,var(--lumiverse-text-muted));text-align:center}
.paper-ext-ask-title-only{margin-bottom:16px}
`;
const REROLL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8M21 3v5h-5M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16M8 16H3v5"/></svg>';
const ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 12h15M13 5.5l6.5 6.5-6.5 6.5"/></svg>';

export function setup(ctx) {
  const doc = document;
  const html = doc.documentElement;
  const offs = [];
  const flags = new Set();
  let stopped = false;

  const on = (target, type, fn, options) => {
    target.addEventListener(type, fn, options);
    offs.push(() => target.removeEventListener(type, fn, options));
  };
  const flag = (name) => {
    flags.add(name);
    html.setAttribute(FLAG, [...flags].join(' '));
  };
  const make = (tag, className, attrs) => {
    const el = ctx.dom.createElement(tag, attrs);
    el.className = className;
    return el;
  };
  offs.push(ctx.dom.addStyle(STYLE));

  const inputArea = () => doc.querySelector('[data-component="InputArea"]');
  const textarea = () => doc.querySelector('[data-component="InputArea"] textarea[name="chat-message"]');

  /* ---------- 입력 글자 수와 별표 ---------- */
  const composer = ctx.composer;
  if (composer) {
    const tools = make('span', 'paper-ext-tools');
    const count = make('span', 'paper-ext-count');
    const number = doc.createTextNode('');
    const star = make('button', 'paper-ext-star', { type: 'button', title: '별표 넣기', 'aria-label': '별표 넣기', 'aria-pressed': 'false' });
    star.innerHTML = '<span aria-hidden="true">*</span>';
    count.append(number);
    tools.append(count, star);
    const slot = ctx.ui.mount('chat_input_tools_right');
    slot.style.order = '99'; // 다른 확장의 단추보다 오른쪽, 보내기 바로 옆
    slot.append(tools);
    flag('star');

    let shownCount = '';
    let shownOpen = false;
    const paint = (text) => {
      const next = text ? `${countChars(text)}자` : '';
      if (next !== shownCount) number.data = shownCount = next;
      const ta = textarea();
      const caret = ta && ta.value === text ? ta.selectionStart : text.length;
      const open = starOpen(text, caret);
      if (open !== shownOpen) {
        shownOpen = open;
        star.setAttribute('aria-pressed', String(open));
      }
    };
    const repaint = () => paint(composer.getState().text);
    offs.push(composer.onChange((state) => paint(state.text)));
    on(doc, 'selectionchange', () => {
      const el = doc.activeElement;
      if (el instanceof HTMLTextAreaElement && el.name === 'chat-message' && el.value.includes('*')) repaint();
    });
    repaint();

    // 단추를 눌러도 입력칸의 초점과 자판이 그대로 있게 함
    on(star, 'mousedown', (e) => e.preventDefault());
    on(star, 'click', (e) => {
      e.preventDefault();
      if (!composer.getState().mounted) return;
      const ta = textarea();
      const picked = ta ? ta.value.slice(ta.selectionStart, ta.selectionEnd) : '';
      // 고른 글이 있으면 지우지 않고 양쪽을 별표로 감쌈
      composer.insertText(picked ? `*${picked}*` : '*');
      composer.focus();
      repaint();
    });
  }

  /* ---------- 턴수와 모델 이름 ---------- */
  const values = { '--paper-turns': '', '--paper-model': '', '--paper-provider': '', '--p-tools': '' };
  let valuesOn = null;
  const pushValues = () => {
    const ia = inputArea();
    if (!ia) return;
    const fresh = valuesOn !== ia;
    valuesOn = ia;
    for (const [name, value] of Object.entries(values)) {
      if (!fresh && ia.style.getPropertyValue(name) === value) continue;
      if (value) ia.style.setProperty(name, value);
      else ia.style.removeProperty(name);
    }
  };
  let turnKey = null;
  let gap = 0; // 가운데 메시지를 지운 채팅은 번호가 비므로, 마지막 번호와 실제 개수의 차이를 빼 줌
  const readTurns = () => {
    const latest = ctx.messages.getLatestMessageId();
    if (latest === turnKey) return;
    turnKey = latest;
    const last = latest ? ctx.messages.getRecent(1).at(-1) : null;
    const index = Number.isInteger(last?.index_in_chat) ? last.index_in_chat : ctx.messages.listMessageIds().length - 1;
    const show = () => { values['--paper-turns'] = cssText(`${Math.max(0, Math.ceil((index - gap) / 2))}턴`); };
    show();
    const { chatId } = ctx.getActiveChat();
    if (!latest || !chatId) return;
    ctx.chats.getMessages(chatId, { limit: 1, tail: true }).then((page) => {
      const newest = page?.data?.at(-1);
      if (stopped || turnKey !== latest || newest?.id !== latest || !Number.isInteger(page.total)) return;
      const next = Math.max(0, newest.index_in_chat + 1 - page.total);
      if (next === gap) return;
      gap = next;
      show();
      pushValues();
    }).catch(() => { /* 못 읽으면 번호로 셈 */ });
  };
  const readName = () => {
    const active = ctx.state.get('connections.active')?.activeProfileId;
    const profile = (ctx.state.get('connections.profiles') || []).find((p) => p.id === active);
    const { model, provider } = splitName(profile?.name);
    values['--paper-model'] = model ? cssText(model) : '';
    values['--paper-provider'] = provider ? cssText(provider) : '';
  };
  // 모델 이름이 길 때 비워 둘 오른쪽 자리: 별표, 글자 수(네 자리까지), 다른 확장의 단추
  const watched = new Set();
  const measure = () => {
    let width = composer ? 82 : 0;
    for (const el of watched) width += el.isConnected ? Math.ceil(el.offsetWidth) : 0;
    values['--p-tools'] = `${width}px`;
  };
  const sizes = new ResizeObserver(() => { measure(); pushValues(); });
  offs.push(() => sizes.disconnect());
  const readTools = () => {
    const slot = doc.querySelector('[data-component="InputArea"] [data-spindle-mount="chat_input_tools_right"]');
    if (!slot) return;
    for (const el of watched) if (el.parentElement !== slot) { sizes.unobserve(el); watched.delete(el); }
    for (const el of slot.children) if (!watched.has(el) && !el.querySelector('.paper-ext-tools')) { watched.add(el); sizes.observe(el); }
    if (!values['--p-tools']) measure();
  };

  /* ---------- 답변 아랫줄(글자 수, 날짜)과 리롤 자리 표시 ---------- */
  const numbers = (controls) => {
    const m = /(\d+)\s*\/\s*(\d+)/.exec(controls.textContent);
    return m ? { now: Number(m[1]), all: Number(m[2]) } : null;
  };
  /** 이 화살표를 누르면 있던 응답으로 넘어가는 게 아니라 새 응답이 만들어지는가 */
  const makesNew = (next) => {
    const card = next?.closest('[data-message-id]');
    if (!card || card.dataset.messageId !== ctx.messages.getLatestMessageId()) return false;
    const n = numbers(next.closest('[data-component="SwipeControls"]'));
    return !n || n.now >= n.all;
  };
  const isLatest = (next) => next?.closest('[data-message-id]')?.dataset.messageId === ctx.messages.getLatestMessageId();

  const dates = new Map();
  const readDates = () => {
    dates.clear();
    const total = ctx.messages.listMessageIds().length;
    for (const m of ctx.messages.getRecent(total)) {
      const at = m.swipe_dates?.[m.swipe_id] ?? m.send_date;
      if (typeof at === 'number' && at > 0) dates.set(m.id, { at: at < 1e12 ? at * 1000 : at, swipe: (m.swipe_id ?? 0) + 1 });
    }
  };
  const rows = new WeakMap(); // 메시지 → { el, len, date, at, long }
  const dirty = new WeakSet();
  // 이야기 본문만 셈: 문단, 인용, 목록, 제목. 상태창처럼 접히는 칸, 꾸민 상자, 표, 코드는 펼치든 접든 빼고,
  // 번역을 보는 동안 원문이 감춰져 있어도 원문 글자 수가 그대로 남게 화면에 보이는지는 따지지 않음
  const STORY = '[class*="_prose_"] > :is(p,ul,ol,blockquote,h1,h2,h3,h4,h5,h6)';
  const ASIDE = 'details,table,pre,style,script,button,[class^="ptx-"],[class*=" ptx-"]';
  const plain = (el) => {
    let from = el;
    if (el.querySelector(ASIDE)) {
      from = el.cloneNode(true);
      for (const x of from.querySelectorAll(ASIDE)) x.remove();
    }
    return from.textContent.replace(/[ \t]*\n\s*/g, '').replace(/ {2,}/g, ' ').trim();
  };
  const lengthOf = (card) => {
    const body = card.querySelector('[data-component="MessageContent"]');
    if (!body) return 0;
    const story = [...body.querySelectorAll(STORY)].filter((el) => !el.closest(ASIDE));
    // 글 전체를 상자 하나로 감싼 답변이면 문단을 따로 찾을 수 없으므로 접히는 칸과 표, 코드만 빼고 셈
    return (story.length ? story : [body]).reduce((sum, el) => sum + countChars(plain(el)), 0);
  };
  function createRow() {
    const el = make('div', 'paper-ext-meta');
    const len = make('span', 'paper-ext-len');
    const date = make('button', 'paper-ext-date', { type: 'button', title: '전체 날짜 보기' });
    el.append(len, date);
    const row = { el, len, date, at: 0, long: false, timer: 0 };
    date.addEventListener('click', (e) => {
      e.stopPropagation();
      clearTimeout(row.timer);
      row.long = !row.long;
      if (row.long) row.timer = setTimeout(() => { row.long = false; showDate(row); }, 4000);
      showDate(row);
    });
    return row;
  }
  const showDate = (row) => {
    const text = row.at ? (row.long ? longDate(row.at) : shortDate(row.at)) : '';
    if (row.date.textContent !== text) row.date.textContent = text;
  };

  function syncMessages() {
    const latest = ctx.messages.getLatestMessageId();
    const jobs = [];
    let datesRead = false;
    for (const card of doc.querySelectorAll(`${CARD}[data-message-id]`)) {
      if (card.dataset.part === 'user') continue;
      const id = card.dataset.messageId;
      const controls = card.querySelector('[data-component="SwipeControls"]');
      const n = controls && numbers(controls);
      if (controls) {
        const state = [id === latest && (!n || n.now >= n.all) ? 'gen' : 'nav', n && n.all <= 1 ? 'one' : 'many'].join(' ');
        if (controls.dataset.paperSwipe !== state) controls.dataset.paperSwipe = state;
      }
      const footer = card.querySelector('[data-spindle-mount="message_footer"]');
      if (!footer) continue;
      const busy = card.dataset.part === 'streaming';
      let known = dates.get(id);
      if (!busy && !datesRead && (!known || (n && known.swipe !== n.now))) {
        readDates();
        datesRead = true;
        known = dates.get(id);
      }
      let row = rows.get(card);
      const isNew = !row;
      if (isNew) rows.set(card, (row = createRow()));
      const recount = !busy && (isNew || dirty.has(card) || !row.len.textContent);
      if (recount) dirty.delete(card);
      jobs.push({ row, footer, busy, at: known?.at || 0, length: recount ? lengthOf(card) : null });
    }
    // 읽기를 모두 끝낸 뒤에 한꺼번에 적음
    for (const { row, footer, busy, at, length } of jobs) {
      if (length !== null) row.len.textContent = length ? `${length}자` : '';
      if (row.el.hidden !== busy) row.el.hidden = busy;
      row.at = at;
      showDate(row);
      if (row.el.parentElement !== footer) footer.prepend(row.el);
    }
  }

  /* ---------- 토큰 영수증 확장: 긴 모델 이름을 짧게 ---------- */
  // 원래 글은 그대로 두고 짧은 이름을 옆에 적어 두기만 함. 보이는 일은 테마가 맡음
  const BILL = '#mari-token-receipt,#lv-usage-panel';
  const nameRow = (el, name) => {
    const short = shortModel(name);
    if (el.dataset.paperModel !== short) el.dataset.paperModel = short;
  };
  function tidyBill() {
    const title = doc.querySelector('#mari-token-receipt .tr-title');
    if (title) {
      nameRow(title, title.textContent.split(' · ').at(-1));
      // 캐시 쓰기가 0이면 접힌 영수증에서는 그 줄을 비워 둠
      const written = title.parentElement.querySelectorAll('.tr-usage')[2];
      if (written) written.toggleAttribute('data-paper-zero', /^0(?!\d)/.test(written.querySelector('.tr-tokens')?.textContent.trim() || ''));
    }
    const panel = doc.getElementById('lv-usage-panel');
    if (!panel) return;
    const options = [...panel.querySelectorAll('select[data-hub="model"] option')];
    const seen = new Map();
    for (const o of options) seen.set(shortModel(o.value.split('::').at(-1)), (seen.get(shortModel(o.value.split('::').at(-1))) || 0) + 1);
    for (const o of options) {
      const [provider, ...rest] = o.value.split('::');
      if (!rest.length) continue;
      const short = shortModel(rest.join('::'));
      const label = seen.get(short) > 1 ? `${short} (${provider})` : short;
      if (o.getAttribute('label') !== label) o.setAttribute('label', label);
    }
    for (const p of panel.querySelectorAll('[data-hub="basis"] > p')) {
      const m = /^[^\s:]+::(\S+): /.exec(p.textContent);
      if (m) nameRow(p, m[1]);
    }
  }


  /* ---------- 따로 감싸인 확장 화면에 테마 입히기 ---------- */
  // 익명 커뮤니티와 사이드 스토리의 화면, 본문에 뜨는 포켓의 메시지와 전화 카드는 섀도 DOM에 들어 있어서 테마 CSS가 닿지 않음.
  // 테마 CSS에서 그 화면을 가리키는 규칙만 골라 그 안에 더해 줌. 확장이 만든 것은 고치지 않고, 테마를 끄면 원래 모습으로 돌아감
  const SHELLS = ['#acm-root-v2', '#st-sidestory-root', 'pocket-inline-ui'];
  const TOWN = 'data-paper-town';
  const themeStyle = () => doc.getElementById('lumiverse-user-css');
  // hosts: 화면을 담은 칸들. 포켓 카드는 한 채팅에 여러 장이고 스크롤할 때 생겼다 없어지므로 늘 최신인 목록을 씀
  const shells = new Map(SHELLS.map((name) => [name, { sheet: null, roots: new Set(), hosts: name[0] === '#' ? () => [doc.getElementById(name.slice(1))] : ((list) => () => list)(doc.getElementsByTagName(name)) }]));
  let themed = false;
  const pull = (rules, host) => {
    const name = new RegExp(`(?<![\\w-])${host}((?:\\[[^\\]]*\\])*)(?![\\w-])`, 'g');
    let out = '';
    for (const rule of rules) {
      if (rule.selectorText !== undefined) {
        if (rule.selectorText.includes(host)) out += rule.cssText.replace(name, (_, attr) => (attr ? `:host(${attr})` : ':host')) + '\n';
      } else if (rule.cssRules) {
        const inner = pull(rule.cssRules, host);
        if (inner) out += `${rule.cssText.slice(0, rule.cssText.indexOf('{') + 1)}${inner}}\n`;
      }
    }
    return out;
  };
  const readTheme = () => {
    let rules = [];
    try { rules = themeStyle()?.sheet?.cssRules || []; } catch { /* 읽을 수 없으면 입히지 않음 */ }
    themed = rules.length > 0 && getComputedStyle(html).getPropertyValue('--p-rose').trim() !== '';
    for (const [name, shell] of shells) {
      shell.sheet ||= new CSSStyleSheet();
      shell.sheet.replaceSync(`:host([${TOWN}]) .launcher{display:none !important;}\n${themed ? pull(rules, name) : ''}`);
    }
  };
  const dress = () => {
    for (const shell of shells.values()) {
      const now = new Set();
      for (const host of shell.hosts()) if (host?.shadowRoot) now.add(host.shadowRoot);
      for (const root of now) if (!root.adoptedStyleSheets.includes(shell.sheet)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, shell.sheet];
      shell.roots = now;
    }
  };
  const undress = () => {
    for (const shell of shells.values()) {
      for (const root of shell.roots) root.adoptedStyleSheets = root.adoptedStyleSheets.filter((x) => x !== shell.sheet);
      shell.roots = new Set();
    }
  };
  const themeWatch = new MutationObserver((records) => {
    const style = themeStyle();
    if (!records.some((r) => r.target === style || r.target.parentNode === style || [...r.addedNodes, ...r.removedNodes].some((n) => n.id === 'lumiverse-user-css'))) return;
    readTheme();
    schedule();
  });

  // 커뮤니티 아이콘: 누르면 확장이 만든 단추를 대신 눌러 줌. 확장 설정에서 "떠 있는 버튼 표시"를 끄면 이 아이콘도 숨김
  const town = make('button', 'paper-ext-town', { type: 'button', title: '커뮤니티 열기', 'aria-label': '커뮤니티 열기' });
  town.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/></svg>';
  const townHost = () => doc.getElementById('acm-root-v2');
  const launcher = () => townHost()?.shadowRoot?.querySelector('.launcher');
  on(town, 'click', () => launcher()?.click());
  let townSlot = null;
  const syncTown = () => {
    const host = townHost();
    const want = themed && !!launcher() && host.getAttribute('data-lv-launcher') !== 'off';
    if (want) {
      townSlot ||= ctx.ui.mount('chat_header_left');
      if (town.parentElement !== townSlot) townSlot.append(town);
    } else town.remove();
    // 채팅방이 아닌 화면에는 맨 윗줄이 없으므로, 거기서는 확장의 단추를 그대로 둠
    host?.toggleAttribute(TOWN, want && town.isConnected);
  };
  readTheme();
  themeWatch.observe(doc.head, { childList: true, subtree: true, characterData: true });
  offs.push(() => themeWatch.disconnect());

  let lastSync = 0;
  let waiting = false;
  function sync() {
    waiting = false;
    if (stopped) return;
    lastSync = performance.now();
    syncMessages();
    readTurns();
    readTools();
    tidyBill();
    dress();
    syncTown();
    pushValues();
  }
  const schedule = () => {
    if (waiting || stopped) return;
    // 답변이 흘러나오는 동안에는 바뀌는 일이 아주 잦으므로 0.12초에 한 번만
    if (performance.now() - lastSync > 120) return sync();
    waiting = true;
    setTimeout(sync, 120);
  };
  const ours = (node) => (node.nodeType === 1 ? node : node.parentElement)?.closest('.paper-ext-meta,.paper-ext-tools');
  const observer = new MutationObserver((records) => {
    let relevant = false;
    let bill = false;
    for (const record of records) {
      const el = record.target.nodeType === 1 ? record.target : record.target.parentElement;
      if (!el || ours(el)) continue;
      if (el.closest(BILL)) { bill = true; continue; }
      if (el.closest('[data-component="InputArea"]')) {
        // 글자를 칠 때마다 바뀌는 곳. 단추가 생기거나 없어질 때만 봄
        if (record.type === 'childList' && el.closest('[data-spindle-mount="chat_input_tools_right"]')) relevant = true;
        continue;
      }
      relevant = true;
      if (record.type === 'attributes') continue;
      // 본문이 바뀌었거나, 본문이 답변 틀보다 늦게 들어온 경우
      const card = el.closest(CARD);
      if (card && !el.closest('[data-spindle-mount],[data-component="SwipeControls"]')) dirty.add(card);
    }
    if (bill) tidyBill(); // 긴 이름이 잠깐 보이지 않게 바로
    if (relevant) schedule();
  });
  observer.observe(doc.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['data-part', 'data-message-id', 'disabled', 'data-lv-launcher'] });
  offs.push(() => observer.disconnect());

  /* ---------- 읽던 자리 지키기 ---------- */
  // 위로 올려 읽는 동안 화면 위쪽에 있는 메시지의 높이가 늦게 바뀌면(번역, 상태창, 그림), 앱은 그만큼 자리를 옮겨 주지 않아서
  // 읽던 글이 저절로 밀려남. 읽던 메시지의 자리가 바뀐 만큼만 스크롤을 옮겨, 보던 글이 그 자리에 있게 함
  const keepPlace = () => {
    const LIST = '[data-component="MessageList"]';
    if (/iP(hone|od|ad)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 0)) return; // 아이폰은 앱이 따로 다룸
    let mark = null; // 지금 읽는 메시지: { list, row, start, top }
    let byHand = false; // 손가락이나 휠로 움직이는 중인가(앱이 스스로 옮기는 때는 건드리지 않음)
    let upAt = 0; // 마지막으로 위로 움직인 때
    const startOf = (row) => Number.parseFloat(row.style.top);
    const remember = (list) => {
      const top = list.scrollTop;
      let row = null;
      let start = -1;
      for (const el of list.querySelectorAll('[data-virtual-index]')) {
        const at = startOf(el);
        if (at <= top + 1 && at > start) { row = el; start = at; }
      }
      mark = row ? { list, row, start, top } : null;
    };
    const fix = () => {
      const m = mark;
      if (!m || !byHand || performance.now() - upAt > 700) return;
      if (!m.row.isConnected || !m.list.isConnected) { mark = null; return; }
      const start = startOf(m.row);
      if (!(Math.abs(start - m.start) >= 1)) return;
      const top = m.list.scrollTop;
      // 앱이 스스로 옮긴 만큼은 빼고, 모자란 만큼만
      const missing = (start - m.start) - (top - m.top);
      if (Math.abs(missing) >= 2) m.list.scrollTop = top + missing;
      remember(m.list);
    };
    const moves = new MutationObserver((records) => {
      if (mark && records.some((r) => r.target.dataset?.virtualIndex !== undefined)) fix();
    });
    let watched = null;
    const watch = (list) => {
      const space = list.querySelector('[data-virtual-index]')?.parentElement;
      if (!space || space === watched) return;
      moves.disconnect();
      watched = space;
      moves.observe(space, { subtree: true, attributes: true, attributeFilter: ['style'] });
    };
    offs.push(() => moves.disconnect());
    const begin = (e) => {
      const list = e.target instanceof Element ? e.target.closest(LIST) : null;
      byHand = !!list;
      if (!list) { mark = null; return; }
      watch(list);
      remember(list);
    };
    on(window, 'touchstart', begin, { capture: true, passive: true });
    on(window, 'wheel', begin, { capture: true, passive: true });
    on(window, 'keydown', () => { byHand = false; mark = null; }, true);
    on(doc, 'scroll', (e) => {
      if (!byHand || !(e.target instanceof Element) || !e.target.matches(LIST)) return;
      if (mark?.list === e.target && e.target.scrollTop < mark.top) upAt = performance.now();
      remember(e.target);
    }, { capture: true, passive: true });
  };
  keepPlace();

  /* ---------- 포켓에서 글자 고르기 ---------- */
  // 루미버스는 떠 있는 창(포켓 휴대폰) 안을 길게 누르면 늘 "위젯 숨기기" 메뉴를 띄우고, 폰이 띄우려던 복사, 붙여넣기 막대를 막음.
  // 글 쓰는 칸이나 글자 위를 누른 것이면 그 신호가 루미버스의 창까지 올라가지 않게 해서 폰의 막대가 뜨게 함.
  // 빈 곳이나 떠 있는 포켓 아이콘을 길게 누르면 원래 메뉴가 그대로 뜨고, 포켓 안의 다른 처리도 건드리지 않음
  const FIELD = 'textarea,[contenteditable]:not([contenteditable="false"]),input:not([type="checkbox"],[type="radio"],[type="range"],[type="color"],[type="button"],[type="submit"],[type="reset"],[type="file"],[type="image"])';
  const overText = (el, x, y) => {
    if (getComputedStyle(el).userSelect === 'none') return false;
    const picked = doc.getSelection();
    if (picked && !picked.isCollapsed && picked.rangeCount && picked.getRangeAt(0).intersectsNode(el)) return true;
    const range = doc.createRange();
    for (const node of el.childNodes) {
      if (node.nodeType !== 3 || !node.data.trim()) continue;
      range.selectNodeContents(node);
      for (const r of range.getClientRects()) if (x >= r.left - 6 && x <= r.right + 6 && y >= r.top - 6 && y <= r.bottom + 6) return true;
    }
    return false;
  };
  on(window, 'contextmenu', (e) => {
    const el = e.target instanceof Element ? e.target : null;
    const phone = el?.closest('.lumiphone-widget-root');
    if (!phone || el.closest('.lumiphone-launcher')) return;
    if (!el.closest(FIELD) && !overText(el, e.clientX, e.clientY)) return;
    const keep = (ev) => ev.stopPropagation();
    phone.addEventListener('contextmenu', keep, { once: true });
    setTimeout(() => phone.removeEventListener('contextmenu', keep), 0);
  }, true);

  /* ---------- 새 응답을 만들기 전에 확인 ---------- */
  let appAsks = false; // 앱의 "재생성 피드백"이 켜져 있으면 앱이 스스로 물어보므로 여기서는 묻지 않음
  const readAppAsks = async () => {
    try {
      const res = await fetch('/api/v1/settings/regenFeedback', { credentials: 'same-origin', headers: { Accept: 'application/json' } });
      if (res.ok) appAsks = (await res.json())?.value?.enabled === true;
      else if (res.status === 404) appAsks = false;
    } catch { /* 못 읽으면 늘 물어봄 */ }
  };

  let ask = null;
  let skip = false;
  let lastTap = null; // 마지막으로 누른 자리
  on(window, 'pointerdown', (e) => { if (!ask) lastTap = { x: e.clientX, y: e.clientY, at: performance.now() }; }, true);
  const press = (button, init) => {
    skip = true;
    try {
      if (init) button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window, ...init }));
      else button.click();
    } finally { skip = false; }
  };

  function closeAsk(fromBack) {
    if (!ask) return;
    const { dialog, token, back } = ask;
    ask = null;
    if (dialog.open) dialog.close();
    dialog.remove();
    // 뒤로 가기로 닫을 수 있게 넣어 둔 자리를 도로 뺌
    if (!fromBack && history.state?.paperAsk === token) {
      swallow = token;
      history.back();
    }
    back?.focus?.({ preventScroll: true });
  }
  let swallow = null;
  on(window, 'popstate', (e) => {
    if (swallow) { swallow = null; e.stopImmediatePropagation(); return; }
    if (ask) { e.stopImmediatePropagation(); closeAsk(true); }
  }, true);

  // 확인을 두 번 누르면 창이 닫힌 뒤 남은 눌림이 그 밑의 '이전 답변' 화살표에 닿지 않게, 0.5초 동안 같은 자리의 눌림을 무시
  let after = null;
  on(window, 'click', (e) => {
    if (!after || !e.isTrusted || ask) return;
    if (performance.now() > after.till) { after = null; return; }
    if (Math.hypot(e.clientX - after.x, e.clientY - after.y) < 40) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);

  /** inner: 창에 넣을 내용. 단추에 data-pick="n"이 있으면 그 번호의 일을, data-no면 취소를 함 */
  function showAsk(label, inner, runs) {
    if (ask) return;
    const dialog = make('dialog', 'paper-ext-ask', { 'aria-label': label });
    dialog.innerHTML = `<div class="paper-ext-ask-box">${inner}</div>`;
    dialog.tabIndex = -1;
    const born = performance.now();
    const from = lastTap && born - lastTap.at < 1000 ? lastTap : null;
    const token = `${Date.now()}`;
    dialog.addEventListener('cancel', (e) => { e.preventDefault(); closeAsk(); });
    dialog.addEventListener('click', (e) => {
      // 창을 부른 그 손가락이 떨어지며 생기는 눌림은 무시
      const age = performance.now() - born;
      if (age < 350) return;
      // 화살표를 빠르게 여러 번 누르던 손이 마침 그 자리에 뜬 단추까지 누르지 않게, 1초 동안은 같은 자리의 눌림을 무시
      if (age < 1000 && from && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 40) return;
      const pick = e.target.closest('[data-pick]');
      if (pick) { after = { x: e.clientX, y: e.clientY, till: performance.now() + 500 }; closeAsk(); runs[Number(pick.dataset.pick)]?.(); }
      else if (e.target.closest('[data-no]') || !e.target.closest('.paper-ext-ask-box')) closeAsk();
    });
    ask = { dialog, token, chat: ctx.getActiveChat().chatId, back: doc.activeElement instanceof HTMLTextAreaElement ? doc.activeElement : null };
    doc.body.append(dialog);
    dialog.showModal();
    dialog.focus({ preventScroll: true });
    try { history.pushState({ ...(history.state || {}), paperAsk: token }, ''); } catch { /* 뒤로 가기로만 못 닫음 */ }
  }
  const openAsk = (message, run) => showAsk('응답을 재생성하시겠습니까?', `<span class="paper-ext-ask-icon">${REROLL}</span><b>응답을 재생성하시겠습니까?</b><p>${message}</p><div class="paper-ext-ask-row"><button type="button" data-no>취소</button><button type="button" data-yes data-pick="0">확인</button></div>`, [run]);

  /* ---------- 이어쓰기 전에 고르기 ---------- */
  const sendButton = () => {
    const button = doc.querySelector(SEND);
    return button && !button.disabled ? button : null;
  };
  /** 입력창에 쓴 글이나 붙인 파일이 없어서, 보내기 단추가 "새 답변 받기"로만 움직이는가 */
  const boxEmpty = () => {
    const area = inputArea();
    const ta = textarea();
    return !!ta && !ta.value.trim() && !area.querySelector('[class*="_attachmentStrip_"]');
  };
  const isGemini = () => {
    const active = ctx.state.get('connections.active');
    return /gemini/i.test(active?.model || '') || /^google/i.test(active?.provider || '');
  };
  /** 창을 띄우면 true. 메시지가 없는 채팅에서는 고를 것이 없으므로 false(앱이 하던 대로) */
  function askContinue() {
    const last = ctx.messages.getRecent(1).at(-1);
    if (!last) return false;
    const mine = last.is_user === true;
    const empty = boxEmpty();
    const same = () => ctx.messages.getLatestMessageId() === last.id;
    const gemini = isGemini();
    const app = () => { const b = doc.querySelector(CONT); if (b && same()) press(b); };
    const send = () => { const b = sendButton(); if (b && same() && boxEmpty()) press(b); };
    const picks = [];
    if (mine) {
      // 마지막이 내 글이면 앱의 이어쓰기도 이어 붙이지 않고 새 답변을 만듦
      picks.push({ name: '내 글에 답변 받기', about: '이어 붙일 답변이 없어서, 새 답변을 써요.', run: empty && sendButton() ? send : app });
    } else {
      picks.push({
        name: '마지막 답변에 이어 붙이기',
        about: '새 답변을 만들지 않고 그 끝에 이어 써요.',
        warn: gemini ? 'Gemini 모델은 이 방식을 거절해 오류가 날 수 있어요.' : '',
        run: app,
      });
      if (empty && sendButton()) picks.push({ name: '새 답변으로 이어 가기', about: '다음 이야기를 새 답변에 써요.', run: send });
      if (gemini) picks.reverse();
    }
    const rows = picks.map((p, i) => `<button type="button" data-pick="${i}"${i ? '' : ' class="paper-ext-first"'}>${p.name}<small>${p.about}${p.warn ? `<br>${p.warn}` : ''}</small></button>`).join('');
    const note = empty ? '' : '<p>입력창에 쓴 글은 보내지 않고 그대로 둬요.</p>';
    showAsk('어떻게 이어서 쓸까요?', `<span class="paper-ext-ask-icon">${ARROW}</span><b${note ? '' : ' class="paper-ext-ask-title-only"'}>어떻게 이어서 쓸까요?</b>${note}<div class="paper-ext-ask-pick">${rows}<button type="button" data-no>취소</button></div>`, picks.map((p) => p.run));
    return true;
  }

  const askNew = (id) => openAsk('현재 모델로 새로운 응답을 생성합니다.', () => {
    const next = doc.querySelector(`${CARD}[data-message-id="${CSS.escape(id)}"] ${NEXT}`);
    if (next && !next.disabled && makesNew(next)) press(next);
  });
  const askBehind = (id) => openAsk('지금 응답은 그대로 두고, 새로운 응답을 뒤에서 생성합니다.', () => {
    const next = doc.querySelector(`${CARD}[data-message-id="${CSS.escape(id)}"] ${NEXT}`);
    if (next && !next.disabled && isLatest(next)) press(next, { ctrlKey: true });
  });
  const askRegen = () => openAsk('현재 모델로 새로운 응답을 생성합니다.', () => {
    const button = doc.querySelector(REGEN);
    if (button) press(button);
  });

  const hold = { timer: 0, x: 0, y: 0, fired: false };
  const endHold = () => { clearTimeout(hold.timer); hold.timer = 0; };
  offs.push(endHold);
  const stop = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
  const nextOf = (e) => (e.target instanceof Element ? e.target.closest(NEXT) : null);

  on(window, 'pointerdown', (e) => {
    endHold();
    hold.fired = false;
    const next = nextOf(e);
    if (!next || next.disabled || appAsks || e.pointerType !== 'touch' || !e.isPrimary || !isLatest(next)) return;
    e.stopPropagation(); // 앱의 길게 누르기 대신 아래 시계를 씀
    const id = next.closest('[data-message-id]').dataset.messageId;
    hold.x = e.clientX;
    hold.y = e.clientY;
    hold.timer = setTimeout(() => { hold.timer = 0; hold.fired = true; askBehind(id); }, 450);
  }, true);
  on(window, 'pointermove', (e) => { if (hold.timer && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 10) endHold(); }, true);
  on(window, 'pointerup', endHold, true);
  on(window, 'pointercancel', endHold, true);

  on(window, 'click', (e) => {
    if (skip) return;
    if (e.target instanceof Element && e.target.closest(CONT)) { if (askContinue()) stop(e); return; }
    if (appAsks) return;
    const next = nextOf(e);
    if (next) {
      if (hold.fired) { hold.fired = false; stop(e); return; }
      const id = next.closest('[data-message-id]')?.dataset.messageId;
      if ((e.ctrlKey || e.metaKey) && isLatest(next)) { stop(e); askBehind(id); }
      else if (makesNew(next)) { stop(e); askNew(id); }
      return;
    }
    if (e.target instanceof Element && e.target.closest(REGEN)) { stop(e); askRegen(); }
  }, true);

  // 옆으로 밀기: 앱이 밀기로 받아들인 움직임(움직임을 막아 둠)만 보고, 새 응답이 만들어질 때만 가로챔
  let swipe = null;
  on(window, 'touchstart', (e) => {
    swipe = null;
    if (e.touches.length !== 1 || appAsks || !(e.target instanceof Element)) return;
    const card = e.target.closest(`${CARD}[data-message-id]`);
    const next = card?.querySelector(NEXT);
    if (!next || next.disabled || !makesNew(next)) return;
    swipe = { id: card.dataset.messageId, x: e.touches[0].clientX, now: e.touches[0].clientX, at: Date.now(), taken: false };
  }, { capture: true, passive: true });
  on(window, 'touchmove', (e) => {
    if (!swipe) return;
    if (e.touches.length !== 1) { swipe = null; return; }
    if (e.defaultPrevented) { swipe.taken = true; swipe.now = e.touches[0].clientX; }
  }, { passive: true });
  on(window, 'touchend', (e) => {
    const s = swipe;
    swipe = null;
    if (!s?.taken || e.touches.length) return;
    const moved = s.now - s.x;
    const speed = Math.abs(moved) / Math.max(1, Date.now() - s.at);
    if (moved >= 0 || (Math.abs(moved) < 50 && speed < 0.3)) return;
    e.stopImmediatePropagation();
    // 앱에는 "손가락이 떨어졌다" 대신 "취소됐다"고 알려서, 밀던 상태가 남지 않게 함
    e.target.dispatchEvent(new TouchEvent('touchcancel', { bubbles: true, cancelable: false, touches: [], targetTouches: [], changedTouches: [...e.changedTouches] }));
    askNew(s.id);
  }, { capture: true, passive: true });
  on(window, 'touchcancel', () => { swipe = null; }, { capture: true, passive: true });

  offs.push(ctx.state.subscribe('chat.active', () => {
    if (ask && ask.chat !== ctx.getActiveChat().chatId) closeAsk();
    turnKey = null;
    gap = 0;
    dates.clear();
    schedule();
  }));
  offs.push(ctx.state.subscribe('chat.messageCount', () => { turnKey = null; schedule(); }));
  const names = () => { readName(); pushValues(); };
  offs.push(ctx.state.subscribe('connections.active', names), ctx.state.subscribe('connections.profiles', names));
  offs.push(ctx.state.subscribe('ui.settings', (s) => { if (!s?.open) void readAppAsks(); }));
  for (const type of ['MESSAGE_EDITED', 'MESSAGE_SWIPED', 'GENERATION_ENDED']) {
    offs.push(ctx.events.on(type, () => { dates.clear(); turnKey = null; schedule(); }));
  }

  void readAppAsks();
  readName();
  flag('regen');
  flag('meta');
  flag('turns');
  sync();

  return () => {
    if (stopped) return;
    closeAsk();
    stopped = true;
    townHost()?.removeAttribute(TOWN);
    town.remove();
    undress();
    for (const off of offs.splice(0).reverse()) { try { off(); } catch { /* 이미 정리됨 */ } }
    html.removeAttribute(FLAG);
    for (const el of doc.querySelectorAll('.paper-ext-meta,.paper-ext-tools,.paper-ext-town')) el.remove();
    for (const el of doc.querySelectorAll('[data-paper-swipe]')) el.removeAttribute('data-paper-swipe');
    for (const el of doc.querySelectorAll('[data-paper-model]')) el.removeAttribute('data-paper-model');
    for (const el of doc.querySelectorAll('[data-paper-zero]')) el.removeAttribute('data-paper-zero');
    for (const el of doc.querySelectorAll('#lv-usage-panel select[data-hub="model"] option[label]')) el.removeAttribute('label');
    const ia = inputArea();
    if (ia) for (const name of Object.keys(values)) ia.style.removeProperty(name);
  };
}
