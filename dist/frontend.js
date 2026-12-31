/* Paper Rosewood 도우미 (루미버스 확장 프로그램, 화면 쪽 코드만 있음)
   - 입력한 글자 수와 별표(*) 단추, AI 답변 글자 수와 날짜
   - 새 응답은 + 메뉴의 재생성으로만 만들고, 만들기 전에 확인 창을 띄움. 본문에서 옆으로 밀기, 화살표, 길게 누르기,
     자판으로는 있던 응답 사이만 오가고 새로 만들지 않음
   - + 메뉴의 재생성을 눌러도 원래 답변을 지우지 않고 새 응답을 하나 더하게 함
   - 이어쓰기 전에 고르는 창: 마지막 답변 끝에 붙일지, 새 답변으로 이어 갈지
   - 토큰 영수증 확장의 화면에서 모델 이름을 짧게 보임(그 확장의 파일, 계산, 설정은 건드리지 않음)
   - 전체 턴수와 모델 이름을 테마에 정확하게 알려 줌
   - 위로 올려 읽는 동안 지난 메시지의 높이가 늦게 바뀌어도 읽던 자리를 지켜 줌
   - 익명 커뮤니티와 사이드 스토리 확장의 화면에 테마의 색과 글꼴이 닿게 하고, 본문 위에 뜨던 커뮤니티 단추를
     맨 윗줄의 작은 아이콘으로 옮김(그 확장들의 파일, 기능, 설정은 건드리지 않음)
   - 메인 화면에 대화방 목록을 바로 보임. 캐릭터 그림으로 보는 원래 화면은 단추 하나로 돌아감
   - 서랍의 많은 메뉴를 한 화면에 종류별로 펼쳐 고르게 하고, 윗줄에는 최근에 쓴 메뉴를 둠(앱의 탭을 대신 눌러 줄 뿐, 없애거나 옮기지 않음)
   - 익명 커뮤니티의 게시판에서 관리 단추들을 한 화면에 모아 두고 평소에는 글만 보이게 함
   - 포켓에서 폰의 하얀 색상 창 대신 휴대폰 테마를 따르는 색 고르는 창을 띄우고, 갤러리의 프로필 사진을 나눠 보게 함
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

/* ---------- 서랍의 메뉴 ---------- */
/** 메뉴 이름: 앱이 적어 둔 긴 이름에서 괄호를 뺀 것. 그래도 길면 탭에 보이던 짧은 이름 */
export function tabName(title, short) {
  const long = String(title || '').replace(/\s*\([^)]*\)/g, '').trim();
  const brief = String(short || '').trim();
  const korean = (t) => /[가-힣]/.test(t);
  const wide = [...long].reduce((n, c) => n + (korean(c) ? 2 : 1), 0);
  if (!brief) return long;
  return long && wide <= 13 && (korean(long) || !korean(brief)) ? long : brief;
}
const FIRST_PINS = ['loom', 'characters', 'lorebook', 'spindle'];
/** 윗줄의 네 칸. pins: 칸에 놓인 순서, used: 최근에 쓴 순서, all: 지금 있는 메뉴, now: 지금 열린 메뉴 */
export function pickPins({ pins = [], used = [] }, all, now) {
  const size = Math.min(4, all.length);
  const spare = [...FIRST_PINS, ...all].filter((k) => all.includes(k));
  const slots = [];
  for (let i = 0; i < size; i++) {
    const k = pins[i];
    slots.push(k && all.includes(k) && !slots.includes(k) ? k : null);
  }
  for (let i = 0; i < size; i++) slots[i] ||= spare.find((k) => !slots.includes(k) && k !== now);
  let order = [...used.filter((k, i) => slots.includes(k) && used.indexOf(k) === i)];
  order.push(...slots.filter((k) => !order.includes(k)));
  if (now && !slots.includes(now)) {
    const oldest = order.pop();
    slots[slots.indexOf(oldest)] = now;
  }
  if (now) order = [now, ...order.filter((k) => k !== now)];
  return { pins: slots, used: order };
}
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

/* ---------- 토큰 영수증: 실제로 나간 돈과 정가 ---------- */
// OpenRouter 정가(Standard, 100만 토큰당 달러): [이때까지, 입력, 캐시 읽기, 출력]. 2026-12-30에 확인
// 값이 오르는 날은 구글의 하루가 시작되는 때(UTC 8시)로 잡음. 그 무렵의 답에 없는 할인이 보이지 않게 늦은 쪽을 고름
const LIST_PRICES = {
  'gemini-4-carbon': [[Date.UTC(2026, 11, 1, 8), 2, 0.1, 10], [Infinity, 4, 0.2, 20]],
  'gemini-4-neon': [[Infinity, 3, 0.15, 15]],
  'gemini-4-hydrogen': [[Infinity, 1.5, 0.075, 7.5]],
  'gemini-3.8-flash': [[Date.UTC(2027, 0, 1, 8), 0.75, 0.075, 3.75], [Infinity, 1.5, 0.15, 7.5]],
};
LIST_PRICES['gemini-4-argon'] = LIST_PRICES['gemini-4-carbon'];
LIST_PRICES['gemini-3.7-flash'] = LIST_PRICES['gemini-3.6-flash'] = LIST_PRICES['gemini-3.8-flash'];
const amount = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);

/** 이 답을 정가로 받았다면 나갔을 달러. 정가를 모르는 모델이면 0 */
export function listPrice(model, at, usage) {
  const id = /^google\/([\w.-]+?)(?:-20\d{6})?(?::[\w-]+)?$/.exec(model || '')?.[1];
  const rate = Object.hasOwn(LIST_PRICES, id || '') && LIST_PRICES[id].find(([until]) => at < until);
  const details = usage?.provider_raw?.prompt_tokens_details || {};
  // 캐시 쓰기에 따로 값이 붙는 답은 정가를 정확히 셀 수 없으므로 모르는 것으로 침
  if (!rate || amount(details.cache_write_tokens)) return 0;
  const cached = Math.min(amount(details.cached_tokens), amount(usage.prompt_tokens));
  return ((amount(usage.prompt_tokens) - cached) * rate[1] + cached * rate[2] + amount(usage.completion_tokens) * rate[3]) / 1e6;
}

/** 메시지에 저장된 실제 비용. 저장되지 않았거나 정가를 모르면 null. list는 정가보다 싸게 나갔을 때만 들어감 */
export function chargeOf(message) {
  const extra = message?.extra && typeof message.extra === 'object' ? message.extra : {};
  const swipe = Number.isInteger(message?.swipe_id) && message.swipe_id >= 0 ? message.swipe_id : 0;
  const shown = (name) => (Array.isArray(extra[`${name}BySwipe`]) ? extra[`${name}BySwipe`][swipe] : extra[name]) || {};
  const usage = shown('usage');
  const made = shown('generationMetrics');
  const raw = usage.provider_raw || {};
  // 내 구글 키를 이어 쓰는 연결(BYOK)이면 저장된 값이 수수료뿐이라 쓰지 않음
  const paid = made.provider === 'openrouter' && raw.is_byok !== true ? amount(raw.cost) : 0;
  const at = message?.swipe_dates?.[swipe] ?? message?.send_date;
  if (!paid || !amount(at)) return null;
  const list = listPrice(made.model, at < 1e12 ? at * 1000 : at, usage);
  if (!list) return null;
  // 도구를 쓴 답은 모델을 여러 번 부르는데, 루미버스는 마지막 요청의 토큰과 비용만 저장함. 생각 묶음의 번호가 되풀이되면 그런 답
  const steps = (shown('reasoningCarrier').details || []).filter((d) => Number.isInteger(d?.index)).map((d) => `${d.type}:${d.index}`);
  return { paid, list: paid < list * 0.99 ? list : 0, input: usage.prompt_tokens, output: usage.completion_tokens, again: new Set(steps).size < steps.length };
}
const usdText = (v) => `USD ${v.toFixed(v < 0.01 ? 6 : 4)}`;
export const wonText = (v) => `₩${v.toLocaleString('ko-KR', { minimumFractionDigits: v < 1 ? 4 : v < 1000 ? 2 : 0, maximumFractionDigits: v < 1 ? 4 : v < 1000 ? 2 : 0 })}`;

/* ---------- 메인 화면의 대화 목록 ---------- */
/** 앱이 붙여 준 날짜 이름인가("2026. 12. 30. 오후 6:05:11"). 직접 지은 이름이 아니면 캐릭터 이름을 보임 */
export const isAutoName = (name) => name.length < 45 && /\b(?:19|20)\d\d\b/.test(name) && /\d{1,2}:\d\d(?::\d\d)?/.test(name);
export function roomTitle(row) {
  const who = (row.character_name || '').trim();
  const room = (row.name || '').trim();
  if (!room || isAutoName(room)) return { title: who || '새 대화', of: '' };
  return { title: room, of: !who || row.metadata?.group || room.includes(who) || who.includes(room) ? '' : who };
}
/** 마지막 메시지의 앞부분에서 이야기 글만 한 줄로. 루미버스가 280자까지만 주므로 닫히지 않은 꺾쇠도 걷어 냄 */
export function roomLine(text, who = '') {
  return String(text || '')
    .replace(/<!--[\s\S]*?(?:-->|$)/g, ' ')
    .replace(/<(think|thinking|reasoning|style|script|details|table|svg)\b[\s\S]*?(?:<\/\1\s*>|$)/gi, ' ')
    .replace(/```[\s\S]*?(?:```|$)/g, ' ')
    .replace(/<\/?[a-z][^>]*(?:>|$)/gi, ' ')
    .replace(/!\[[^\]]*\]\([^)]*(?:\)|$)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*(?:\)|$)/g, '$1')
    .replace(/\{\{\s*char\s*\}\}/gi, who)
    .replace(/\{\{\s*user\s*\}\}(?:(를|는|가|와|야|랑|로)(?![가-힣]))?/gi, (_, end) => `당신${{ 를: '을', 는: '은', 가: '이', 와: '과', 야: '아', 랑: '이랑', 로: '으로' }[end] || ''}`)
    .replace(/\{\{[^{}]*(?:\}\}|$)/g, ' ')
    .replace(/^[ \t]*(?:[#>|]+|[-=*_]{3,})[ \t]*/gm, '')
    .replace(/[*_~`]+/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ').trim();
}
export function agoText(ms, now = Date.now()) {
  const minutes = Math.floor((now - ms) / 6e4);
  if (minutes < 1) return '방금';
  if (minutes < 60) return `${minutes}분 전`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}시간 전`;
  if (minutes < 10080) return `${Math.floor(minutes / 1440)}일 전`;
  const d = new Date(ms);
  return d.getFullYear() === new Date(now).getFullYear() ? `${d.getMonth() + 1}월 ${d.getDate()}일` : `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.`;
}

const cssText = (s) => `"${s.replace(/["\\\n\r\f]/g, (c) => `\\${c.codePointAt(0).toString(16)} `)}"`;

/* ---------- 색 계산(포켓의 색 고르는 창) ---------- */
/** "#abc", "abcdef", "#AABBCC" → "#aabbcc". 색상 코드가 아니면 '' */
export function parseHex(text) {
  const m = /^\s*#?([\da-f]{3}|[\da-f]{6})\s*$/i.exec(text || '');
  if (!m) return '';
  const h = m[1].toLowerCase();
  return `#${h.length === 3 ? h.replace(/./g, '$&$&') : h}`;
}
export const hexToRgb = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
export function hexToHsv(hex) {
  const [r, g, b] = hexToRgb(hex).map((n) => n / 255);
  const v = Math.max(r, g, b);
  const d = v - Math.min(r, g, b);
  const h = !d ? 0 : v === r ? ((g - b) / d + 6) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, v ? d / v : 0, v];
}
export function hsvToHex([h, s, v]) {
  const part = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return `#${[5, 3, 1].map((n) => Math.round(part(n) * 255).toString(16).padStart(2, '0')).join('')}`;
}
/** 화면이 알려 주는 색 글자(rgb(…), color(srgb …), #…)를 [빨강, 초록, 파랑]으로. 못 읽거나 거의 투명하면 null */
export function readColor(text) {
  const hex = parseHex(text);
  if (hex) return hexToRgb(hex);
  const m = /^(rgba?|color)\(\s*(?:srgb\s+)?([^)]+)\)$/i.exec((text || '').trim());
  if (!m) return null;
  const n = m[2].split(/[\s,/]+/).filter(Boolean).map(Number);
  if (n.length < 3 || n.some(Number.isNaN) || (n[3] ?? 1) < 0.5) return null;
  return n.slice(0, 3).map((x) => (m[1].toLowerCase() === 'color' ? x * 255 : x));
}
export function luminance(rgb) {
  const [r, g, b] = rgb.map((n) => { const c = n / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** 두 색의 밝기 차이(1에서 21). 작은 글씨는 4.5 이상이면 읽기 편함. 한쪽을 모르면 0 */
export function contrast(a, b) {
  if (!a || !b) return 0;
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

const STYLE = `
/* 포켓 휴대폰 안의 글: 손가락으로 길게 눌러 고를 수 있게(루미버스가 떠 있는 창 전체에서 막아 둠). 단추, 홈 화면, 끌어 옮기는 곳은 그대로 */
@media (pointer:coarse){
.lumiphone-widget-root .lumiphone-app-view:not(.lp-launcher){-webkit-user-select:text;user-select:text}
.lumiphone-widget-root .lumiphone-app-view :is(button,summary,select,label,[role="button"],[role="tab"],[role="switch"],[role="slider"],.lp-avatar,.lp-nav-subtitle){-webkit-user-select:none;user-select:none}
/* 소셜 앱의 게시물은 투명한 "대화 열기" 단추가 글을 덮고 있어 길게 눌러도 글이 안 골라짐. 글만 단추 위로 올리고, 톡 누르면 아래 코드가 대화를 엶 */
.lumiphone-widget-root .lp-social-open-discussion~.lp-social-post-body :is(.lp-social-post-text,.lp-social-post-title,.lp-social-photo-description,.lp-social-tags,.lp-social-quote){position:relative;z-index:2;cursor:pointer}
}
/* "모두 선택"을 누른 동안: 고르던 말풍선이나 카드 밖은 고를 수 없게 */
html[data-paper-pick] :is(body,body *){-webkit-user-select:none!important;user-select:none!important}
html[data-paper-pick] [data-paper-pick-box],html[data-paper-pick] [data-paper-pick-box] :not(:is(button,summary,select,label,[role="button"],[role="tab"],[role="switch"],[role="slider"]),:is(button,summary,select,label,[role="button"],[role="tab"],[role="switch"],[role="slider"]) *){-webkit-user-select:text!important;user-select:text!important}
html[data-paper-pick] :is(.lp-bubble[data-paper-pick-box] .lp-bubble-time,.lp-social-post-body[data-paper-pick-box] .lp-social-post-actions,.lp-social-post-body[data-paper-pick-box] :is(.lp-social-post-actions *,img)){-webkit-user-select:none!important;user-select:none!important}
.paper-ext-tools{display:inline-flex;align-items:center;white-space:nowrap}
.paper-ext-count{font-size:11px;color:var(--lumiverse-text-muted);margin-right:4px}
.paper-ext-star{display:grid;place-items:center;width:36px;height:36px;margin:0;padding:0;border:0;border-radius:10px;background:none;color:var(--lumiverse-text-muted);font-size:18px;line-height:1;cursor:pointer}
.paper-ext-star[aria-pressed="true"]{color:var(--lumiverse-primary);background:color-mix(in srgb,var(--lumiverse-primary) 16%,transparent)}
.paper-ext-town{position:absolute;z-index:3;left:calc(61px + var(--p-turn-x,34px));top:calc(var(--app-interactive-safe-top,env(safe-area-inset-top,0px)) + 3px);display:grid;place-items:center;width:40px;height:40px;margin:0;padding:0;border:0;border-radius:12px;background:none;color:var(--p-muted,var(--lumiverse-text-muted));opacity:.85;cursor:pointer;-webkit-tap-highlight-color:transparent}
.paper-ext-town svg{display:block;width:18px;height:18px}
.paper-ext-town:active{background:var(--p-blush-soft,transparent)}
.paper-ext-meta{display:inline-flex;align-items:center;gap:8px;font-size:11px;color:var(--lumiverse-text-muted)}
.paper-ext-meta button{margin:0;padding:6px 0;border:0;background:none;color:inherit;font:inherit;cursor:pointer}
/* 토큰 영수증: 실제로 나간 돈을 크게, 정가에는 줄을 그어 그 왼쪽에. 영수증이 적은 예상액은 지우지 않고 가리기만 함 */
html body #mari-token-receipt[id] :is(.tr-total[data-paper-pay] > span:last-child,.tr-row[data-paper-pay] > b){display:none !important}
#mari-token-receipt :is(.paper-ext-paid,.paper-ext-usd){margin-left:auto;font-style:normal;text-align:right;white-space:nowrap}
#mari-token-receipt .paper-ext-paid strong{font-weight:700}
#mari-token-receipt :is(.paper-ext-paid,.paper-ext-usd) s{margin-right:5px;font-weight:400;opacity:.7;text-decoration-thickness:1px}
#mari-token-receipt .paper-ext-say{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
html body #mari-token-receipt[id] .tr-total[data-paper-pay="paper"] > .paper-ext-usd{grid-area:2/2;font:600 12px/16px "Paper Name",var(--p-ui);font-variant-numeric:lining-nums tabular-nums;color:var(--p-muted)}
html body #mari-token-receipt[id] .tr-row[data-paper-pay="paper"]{padding-left:30px !important}
html body #mari-token-receipt[id] .tr-row[data-paper-pay="paper"] > .paper-ext-paid{font:600 17px/28px "Paper Name",var(--p-ui);font-variant-numeric:lining-nums;color:var(--p-rose)}
html body #mari-token-receipt[id] .tr-row[data-paper-pay="paper"] > .paper-ext-paid strong{font-weight:600}
html body #mari-token-receipt[id] [data-paper-pay="paper"] s{font-size:12px;font-weight:600;opacity:1;color:var(--p-muted)}
#mari-token-receipt :is(.paper-ext-note,.paper-ext-again){word-break:keep-all}
html body #mari-token-receipt[id] .tr-body > .paper-ext-again{display:block !important}
/* 메인 화면의 대화 목록. 목록을 보는 동안 앱의 캐릭터 그림 칸은 지우지 않고 가려 두기만 함 */
html[data-paper-home="list"] [data-component="LandingPageMain"] > :is([data-component="LandingPageChats"],:not([data-spindle-mount])){display:none !important}
.paper-ext-home{margin:-2px 0 0;color:var(--lumiverse-text)}
.paper-ext-home[hidden],.paper-ext-home [hidden]{display:none !important}
.paper-ext-home-bar{display:flex;align-items:center;gap:6px;min-height:36px;padding:0 2px;font-size:13px;color:var(--lumiverse-text-muted)}
.paper-ext-home-bar em{flex:1;font-style:normal;color:var(--p-rose,var(--lumiverse-primary));font-variant-numeric:tabular-nums}
.paper-ext-home button{margin:0;border:0;background:none;color:inherit;font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}
.paper-ext-home-view{display:flex;align-items:center;gap:6px;height:36px;padding:0 2px 0 10px;font-size:12.5px}
.paper-ext-home-view svg{width:16px;height:16px;flex:none}
.paper-ext-room{display:flex;align-items:center;gap:13px;width:100%;min-height:74px;padding:9px 2px !important;border-top:1px solid var(--p-line-soft,var(--lumiverse-border)) !important;text-align:left}
.paper-ext-room:active{background:var(--p-blush-soft,var(--lumiverse-primary-010))}
.paper-ext-room > i{position:relative;flex:none;display:grid;place-items:center;width:44px;height:54px;border-radius:4px 10px 10px 4px;overflow:hidden;background:var(--p-blush,var(--lumiverse-primary-015));color:var(--p-rose,var(--lumiverse-primary));font-size:17px;font-style:normal}
.paper-ext-room img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 18%}
.paper-ext-room > span{flex:1;min-width:0;display:block}
.paper-ext-room b,.paper-ext-room small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.paper-ext-room b{font-size:16px;font-weight:700;letter-spacing:-.2px;line-height:1.35}
.paper-ext-room b em{margin-left:7px;font-style:normal;font-weight:400;font-size:12.5px;color:var(--lumiverse-text-muted)}
.paper-ext-room small{margin-top:3px;font-size:13px;line-height:1.4;color:var(--lumiverse-text-muted)}
.paper-ext-room time{flex:none;align-self:flex-start;margin-top:6px;font-size:11.5px;color:var(--lumiverse-text-muted)}
.paper-ext-home-none{margin:0;padding:34px 8px;border-top:1px solid var(--p-line-soft,var(--lumiverse-border));text-align:center;font-size:13.5px;line-height:1.7;color:var(--lumiverse-text-muted);word-break:keep-all}
[data-component="SwipeControls"][data-paper-swipe~="gen"]>[class*="_next_"]{visibility:hidden!important;pointer-events:none!important}
dialog.paper-ext-ask{position:fixed;inset:0;width:100%;max-width:none;height:100%;max-height:none;margin:0;padding:0;border:0;background:transparent;overflow:hidden;outline:none;overscroll-behavior:contain;touch-action:none}
dialog.paper-ext-ask::backdrop{background:transparent}
dialog.paper-ext-ask[open]{display:grid;place-items:center;background:var(--p-scrim,rgba(0,0,0,.42));animation:paper-ext-in .16s}
@keyframes paper-ext-in{from{opacity:0}}
.paper-ext-ask-box{box-sizing:border-box;width:min(280px,calc(100vw - 40px));padding:20px 18px 18px;border:1px solid var(--p-ask-line,var(--lumiverse-border));border-radius:16px;background:var(--p-ask-bg,var(--lumiverse-bg-elevated,var(--lumiverse-bg)));color:var(--p-ink,var(--lumiverse-text));box-shadow:0 10px 30px rgba(48,43,41,.14);font-family:var(--p-ui,var(--lumiverse-font-family,inherit));text-align:center}
.paper-ext-ask-icon{display:grid;place-items:center;width:42px;height:42px;margin:0 auto 15px;border-radius:50%;background:var(--p-blush,color-mix(in srgb,var(--lumiverse-primary) 16%,transparent));color:var(--p-rose,var(--lumiverse-primary))}
.paper-ext-ask-icon svg{width:18px;height:18px}
.paper-ext-ask b{display:block;font-size:16.5px;line-height:22px;font-weight:700;letter-spacing:-.3px}
.paper-ext-ask p{margin:6px 0 17px;font-size:12.5px;line-height:18px;color:var(--p-muted-ui,var(--lumiverse-text-muted));word-break:keep-all;text-wrap:balance}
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
/* 포켓: 색 고르는 창과 물어보는 창. 색은 모두 포켓이 쓰는 이름(--lp-*)을 따라가므로 고른 휴대폰 테마대로 보임 */
dialog.paper-ext-sheet{position:fixed;box-sizing:border-box;width:min(400px,calc(100% - 24px));max-width:none;max-height:calc(100dvh - 48px);margin:auto;padding:0;border:1px solid var(--lp-border,var(--lumiverse-border));border-radius:24px;background:var(--lp-sheet-bg,var(--lumiverse-bg-elevated,#fff));color:var(--lp-text,var(--lumiverse-text));font-size:14px;line-height:1.45;text-align:left;word-break:keep-all;box-shadow:0 18px 60px rgba(0,0,0,.4);overflow:auto;overscroll-behavior:contain;outline:none;scrollbar-width:none;-webkit-tap-highlight-color:transparent}
dialog.paper-ext-sheet::-webkit-scrollbar{display:none}
dialog.paper-ext-sheet::backdrop{background:rgba(0,0,0,.42)}
.paper-ext-sheet-box{display:grid;grid-template-columns:minmax(0,1fr);gap:13px;padding:17px 18px 18px}
.paper-ext-sheet :is(button,input){box-sizing:border-box;margin:0;font-family:inherit;letter-spacing:inherit}
.paper-ext-sheet button{appearance:none;padding:0;border:0;background:none;color:inherit;cursor:pointer}
.paper-ext-sheet :is(button,input,.paper-ext-pad):focus-visible{outline:2px solid var(--lp-accent,currentColor);outline-offset:2px}
.paper-ext-sheet-head{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:32px}
.paper-ext-sheet-head b,.paper-ext-sheet-title{font-size:16.5px;font-weight:600;letter-spacing:-.2px}
.paper-ext-sheet .paper-ext-reset{flex:none;white-space:nowrap;min-height:36px;padding:0 4px;color:var(--lp-muted,inherit);font-size:13px}
.paper-ext-sheet .paper-ext-reset:disabled{opacity:.4;cursor:default}
.paper-ext-sheet p{margin:0;font-size:13px;line-height:1.5;color:var(--lp-muted,inherit)}
.paper-ext-sheet p[hidden]{display:none}
.paper-ext-sheet .paper-ext-warn{color:var(--lp-destructive,inherit)}
.paper-ext-sheet-row{display:flex;gap:9px}
.paper-ext-sheet-row button{flex:1 1 0;min-height:46px;padding:0 10px;border-radius:14px;background:var(--lp-surface-2,var(--lumiverse-fill-subtle));font-size:14.5px;font-weight:500}
.paper-ext-sheet-row [data-yes]{background:var(--lp-accent,var(--lumiverse-primary));color:var(--lp-on-accent,#fff);font-weight:600}
.paper-ext-sheet button:not(:disabled):active{filter:brightness(.93)}
/* 고른 색이 단톡방에서 보이는 모습. 포켓의 진짜 말풍선 모양을 그대로 가져다 씀 */
.paper-ext-sheet .paper-ext-chat.lp-thread{display:block !important;height:auto !important;min-height:0 !important;padding:0 !important;border:1px solid var(--lp-border);border-radius:17px;overflow:hidden !important;pointer-events:none}
.paper-ext-sheet .paper-ext-chat .lp-bubbles{display:flex !important;flex-direction:column;height:auto !important;padding:13px 14px !important;overflow:hidden !important}
.paper-ext-sheet .paper-ext-chat :is(.lp-group-message,.lp-bubble){max-width:100% !important;margin:0 !important}
.paper-ext-pair{display:flex;height:62px;border:1px solid var(--lp-border,var(--lumiverse-border));border-radius:17px;overflow:hidden}
.paper-ext-pair span{display:flex;flex:1 1 0;align-items:flex-end;padding:9px 13px;font-size:12px}
.paper-ext-tones{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:7px 0;justify-items:center}
.paper-ext-sheet .paper-ext-tones button{display:grid;place-items:center;width:42px;height:42px;border-radius:50%}
.paper-ext-tones i{display:block;width:32px;height:32px;border-radius:50%;background:var(--tone);box-shadow:inset 0 0 0 1px rgba(128,128,128,.28)}
.paper-ext-tones [aria-pressed="true"] i{width:30px;height:30px;box-shadow:0 0 0 2.5px var(--lp-sheet-bg,var(--lumiverse-bg-elevated,#fff)),0 0 0 4.5px var(--lp-text,currentColor)}
.paper-ext-pad{position:relative;height:104px;border-radius:14px;background:linear-gradient(to top,#000,rgba(0,0,0,0)),linear-gradient(to right,#fff,rgba(255,255,255,0)),var(--hue);cursor:crosshair;touch-action:none}
.paper-ext-pad i{position:absolute;width:24px;height:24px;margin:-12px 0 0 -12px;border:3px solid #fff;border-radius:50%;box-shadow:0 1px 5px rgba(0,0,0,.45);pointer-events:none}
.paper-ext-sheet .paper-ext-hue{appearance:none;-webkit-appearance:none;display:block;width:100%;height:28px;padding:0;border:0;background:none;touch-action:none;cursor:pointer}
.paper-ext-hue::-webkit-slider-runnable-track{height:14px;border:0;border-radius:7px;background:linear-gradient(to right,#f00,#ff0 17%,#0f0 33%,#0ff 50%,#00f 67%,#f0f 83%,#f00)}
.paper-ext-hue::-moz-range-track{height:14px;border:0;border-radius:7px;background:linear-gradient(to right,#f00,#ff0 17%,#0f0 33%,#0ff 50%,#00f 67%,#f0f 83%,#f00)}
.paper-ext-hue::-webkit-slider-thumb{appearance:none;-webkit-appearance:none;width:24px;height:24px;margin-top:-5px;border:3px solid #fff;border-radius:50%;background:var(--hue);box-shadow:0 1px 5px rgba(0,0,0,.45)}
.paper-ext-hue::-moz-range-thumb{box-sizing:border-box;width:24px;height:24px;border:3px solid #fff;border-radius:50%;background:var(--hue);box-shadow:0 1px 5px rgba(0,0,0,.45)}
.paper-ext-code{display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:13.5px}
.paper-ext-sheet .paper-ext-code input{width:128px;height:42px;padding:0 13px;border:1px solid var(--lp-border,var(--lumiverse-border));border-radius:12px;background:var(--lp-surface,var(--lumiverse-input-bg));color:inherit;font-size:16px;text-transform:uppercase;-webkit-user-select:text;user-select:text}
.paper-ext-sheet .paper-ext-code input[aria-invalid="true"]{border-color:var(--lp-destructive,currentColor)}
/* 포켓 갤러리: 프로필 사진을 같이 볼지, 빼고 볼지, 이것만 볼지 */
.paper-ext-face{display:flex;flex-wrap:wrap;align-items:center;gap:4px}
.paper-ext-face > span{margin:0 5px 0 2px;color:var(--lp-muted);font-size:12px}
.paper-ext-face p{flex:1 0 100%;margin:4px 2px 0;color:var(--lp-muted);font-size:12px;line-height:1.5;word-break:keep-all}
.paper-ext-face p[hidden]{display:none}
[data-paper-face="out"] .lp-gallery-item[aria-label$="pocket-avatar.png"],[data-paper-face="only"] .lp-gallery-item:not([aria-label$="pocket-avatar.png"]){display:none}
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
  // 실제로 나간 돈: 루미버스가 답마다 저장해 둔 OpenRouter의 비용을 읽어 비용 줄에 보임. 정가보다 쌌으면 정가에 줄을 그음
  // 영수증이 새로 그려질 때마다 한 번. 저장된 비용이나 정가를 모르거나, 영수증의 토큰 수와 다르면 영수증을 그대로 둠
  const digits = (text) => Number((text || '').replace(/\D/g, ''));
  const billed = new WeakSet();
  function showPaid(body) {
    const total = body.querySelector('.tr-total');
    if (!total || billed.has(total)) return;
    billed.add(total);
    const lines = [...body.querySelectorAll('.tr-muted')].map((el) => el.textContent);
    const [, input, id] = lines.map((t) => /^기록된 input: ([\d,.\s]+) · 메시지 (\S+)$/.exec(t)).find(Boolean) || [];
    const row = body.querySelector('.tr-total ~ .tr-row');
    const message = id && row && ctx.messages.getRecent(ctx.messages.listMessageIds().length).find((m) => m.id === id);
    const charge = message && chargeOf(message);
    const output = body.querySelectorAll('.tr-usage')[3]?.querySelector('.tr-tokens')?.textContent;
    if (!charge || charge.input !== digits(input) || charge.output !== digits(output)) return;
    const rate = Number(lines.map((t) => /^USD 1 = ₩([\d,.]+)/.exec(t)?.[1]).find(Boolean)?.replaceAll(',', ''));
    const look = themed ? 'paper' : 'plain';
    const price = (className, show, about, struck) => {
      const el = make('em', className);
      if (struck && charge.list) {
        const say = make('span', 'paper-ext-say');
        say.textContent = '정가 ';
        const s = ctx.dom.createElement('s');
        s.append(say, show(charge.list));
        el.append(s, ' ');
      }
      const now = ctx.dom.createElement('strong');
      now.textContent = about + show(charge.paid);
      el.append(now);
      return el;
    };
    total.dataset.paperPay = look;
    total.lastElementChild.before(price('paper-ext-usd', usdText, '', !(rate > 0)));
    if (rate > 0) {
      row.dataset.paperPay = look;
      row.append(price('paper-ext-paid', (v) => wonText(v * rate), '약 ', true));
    }
    const note = make('div', 'tr-muted paper-ext-note');
    note.textContent = `비용은 OpenRouter에서 실제로 나간 돈입니다.${charge.list ? ' 줄을 그은 값은 정가입니다.' : ''} 위의 줄마다 적힌 금액은 단가로 셈한 예상액입니다.`;
    row.after(note);
    if (charge.again) {
      const again = make('div', 'tr-muted paper-ext-again');
      again.textContent = '모델을 여러 번 부른 답이라 마지막 요청의 토큰과 비용만 보일 수 있습니다.';
      row.after(again);
    }
  }
  function tidyBill() {
    const title = doc.querySelector('#mari-token-receipt .tr-title');
    if (title) {
      nameRow(title, title.textContent.split(' · ').at(-1));
      // 캐시 쓰기가 0이면 접힌 영수증에서는 그 줄을 비워 둠
      const written = title.parentElement.querySelectorAll('.tr-usage')[2];
      if (written) written.toggleAttribute('data-paper-zero', /^0(?!\d)/.test(written.querySelector('.tr-tokens')?.textContent.trim() || ''));
      showPaid(title.parentElement);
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
  let boardStyled = false; // 테마에 게시판 관리 화면의 모양이 있는가(v29부터)
  const narrow = matchMedia('(max-width: 600px)');
  let menuLook = ''; // 테마가 바라는 서랍 메뉴의 모양(v30부터). bar: 윗줄에 최근 메뉴, first: ≡를 누르면 전체 메뉴부터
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
    boardStyled = themed && (themeStyle().textContent || '').includes('[data-paper-board');
    menuLook = themed ? /^(bar|first)$/.exec(getComputedStyle(html).getPropertyValue('--p-menu').trim())?.[0] || '' : '';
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
    host?.toggleAttribute(TOWN, want && (town.isConnected || (narrow.matches && !!ctx.state.get('ui.drawer')?.open)));
  };

  /* ---------- 메인 화면의 대화 목록 ---------- */
  // 앱의 메인 화면은 캐릭터마다 그림 한 장. 그 자리에 대화방을 하나씩 줄로 보임. 검색칸과 정렬, 숨긴 대화 단추는 앱의 것을 그대로 따름.
  // 목록은 루미버스가 확장에 열어 둔 최근 대화 목록에서 읽으며, 화면에 보일 뿐 저장하지 않음. 못 읽으면 앱의 원래 화면을 그대로 둠
  const HOME = 'data-paper-home';
  const HOME_KEEP = 'paper-rosewood-home';
  const HOME_PAGE = 60;
  const GRID = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="6.6" height="7.6" rx="1.4"/><rect x="13.4" y="4" width="6.6" height="7.6" rx="1.4"/><rect x="4" y="14.600" width="6.600" height="5.400" rx="1.400"/><rect x="13.400" y="14.600" width="6.600" height="5.400" rx="1.400"/></svg>';
  const LINES = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M9.500 6.500H20M9.500 12H20M9.500 17.500H20M4.500 6.500h.600M4.500 12h.600M4.500 17.500h.600"/></svg>';
  const homeBox = make('section', 'paper-ext-home', { 'aria-label': '대화 목록' });
  homeBox.innerHTML = '<div class="paper-ext-home-bar"><span></span><em></em><button type="button" class="paper-ext-home-view"></button></div><div class="paper-ext-rooms"></div><p class="paper-ext-home-none" hidden></p>';
  const [homeBar, homeList, homeNone] = homeBox.children;
  const [homeName, homeCount, homeView] = homeBar.children;
  const homeEnd = make('div', 'paper-ext-home-end');
  homeEnd.style.height = '1px';
  homeBox.append(homeEnd);
  const kept = () => { try { return localStorage.getItem(HOME_KEEP) === 'cards' ? 'cards' : 'list'; } catch { return 'list'; } };
  const home = { on: false, view: kept(), rows: [], total: 0, ask: '', shown: '', run: 0, busy: false, failed: false, sort: 'recent', place: 0, timer: 0 };
  const homeMain = () => doc.querySelector('[data-component="LandingPageMain"]');
  const homeTools = () => doc.querySelector('[data-component="LandingPageTabs"]');
  const homeSearch = () => homeTools()?.querySelector('input');
  const homeAsk = () => ({ search: homeSearch()?.value.trim() || '', sort: home.sort, direction: homeTools()?.querySelector('.lucide-arrow-up') ? 'asc' : 'desc' });

  function drawRooms() {
    const { search } = JSON.parse(home.shown || '{}');
    // 대화가 하나도 없으면 앱이 원래 보여 주던 첫 안내를 그대로 보임
    const list = home.view === 'list' && !home.failed && !(home.shown && !search && !home.rows.length);
    if (list) html.setAttribute(HOME, 'list'); else html.removeAttribute(HOME);
    homeList.hidden = homeEnd.hidden = !list;
    homeNone.hidden = !list || !home.shown || home.rows.length > 0;
    homeBox.hidden = home.failed || (home.view === 'list' && !list);
    homeName.textContent = list ? (search ? '찾은 대화' : '대화 목록') : '캐릭터별 보기';
    homeCount.textContent = list && home.shown ? String(home.total) : '';
    homeView.innerHTML = `${list ? GRID : LINES}<span>${list ? '그림으로' : '목록으로'}</span>`;
    homeNone.textContent = '이 이름의 대화가 없어요. 대화 속 글은 검색칸 오른쪽의 말풍선 단추로 찾을 수 있어요.';
    if (!list) return;
    const now = Date.now();
    homeList.replaceChildren(...home.rows.map((row) => {
      const { title, of } = roomTitle(row);
      const el = make('button', 'paper-ext-room', { type: 'button' });
      el.dataset.room = row.id;
      const face = ctx.dom.createElement('i', { 'aria-hidden': 'true' });
      face.textContent = [...(row.character_name || title)][0] || '';
      const src = row.character_image_id ? `images/${encodeURIComponent(row.character_image_id)}` : row.character_avatar_path ? `characters/${encodeURIComponent(row.character_id)}/avatar` : '';
      if (src) {
        const img = ctx.dom.createElement('img', { alt: '', loading: 'lazy', decoding: 'async' });
        img.addEventListener('error', () => img.remove(), { once: true });
        img.src = `/api/v1/${src}?size=sm`;
        face.append(img);
      }
      const text = ctx.dom.createElement('span');
      const name = ctx.dom.createElement('b');
      name.textContent = title;
      if (of) {
        const who = ctx.dom.createElement('em');
        who.textContent = of;
        name.append(who);
      }
      const line = ctx.dom.createElement('small');
      line.textContent = roomLine(row.last_message_preview, row.character_name) || (row.message_count ? '미리 볼 글이 없어요' : '아직 메시지가 없어요');
      text.append(name, line);
      const when = ctx.dom.createElement('time');
      when.textContent = agoText((row.updated_at < 1e12 ? 1000 : 1) * row.updated_at, now);
      el.append(face, text, when);
      return el;
    }));
  }
  async function readRooms(more) {
    if (!home.on || home.view !== 'list' || (more && (home.busy || home.rows.length >= home.total))) return;
    const ask = homeAsk();
    const key = JSON.stringify(ask);
    const run = ++home.run;
    home.ask = key;
    home.busy = true;
    try {
      const page = await ctx.chats.listRecent({ limit: HOME_PAGE, offset: more ? home.rows.length : 0, sort: ask.sort, direction: ask.direction, ...(ask.search ? { search: ask.search } : {}) });
      if (stopped || run !== home.run) return;
      const have = new Set(more ? home.rows.map((r) => r.id) : []);
      home.rows = [...(more ? home.rows : []), ...page.data.filter((r) => r?.id && !have.has(r.id))];
      home.total = more && !page.data.length ? home.rows.length : page.total;
      home.shown = key;
      home.failed = false;
    } catch {
      if (stopped || run !== home.run) return;
      if (more) home.total = home.rows.length;
      else home.failed = true;
    } finally { if (run === home.run) home.busy = false; }
    if (home.on) drawRooms();
    if (!more && home.place) backToPlace();
  }
  /** 채팅에 다녀오면 보던 자리로. 앱이 제 그림 칸을 그리며 맨 위로 되돌리므로, 손대기 전까지 잠깐 지켜 줌 */
  function backToPlace() {
    const scroller = homeBox.closest('[data-component="LandingPage"]');
    const place = home.place;
    home.place = 0;
    if (!scroller) return;
    const hold = () => { if (scroller.scrollTop !== place) scroller.scrollTop = place; };
    const stop = () => { scroller.removeEventListener('scroll', hold); scroller.removeEventListener('pointerdown', stop); scroller.removeEventListener('wheel', stop); };
    scroller.addEventListener('scroll', hold);
    scroller.addEventListener('pointerdown', stop, { passive: true });
    scroller.addEventListener('wheel', stop, { passive: true });
    setTimeout(stop, 1500);
    hold();
  }
  const readSoon = (wait) => { clearTimeout(home.timer); home.timer = setTimeout(() => { void readRooms(); }, wait); };
  function syncHome() {
    // 검색칸이 없으면 다른 확장이 메인 화면을 통째로 맡은 것이므로 끼어들지 않음
    const on = !!ctx.chats?.listRecent && !!homeMain() && !!homeSearch();
    if (on && !homeMain().contains(homeBox)) ctx.ui.mount('landing_hero').append(homeBox);
    if (on !== home.on) {
      home.on = on;
      if (!on) { html.removeAttribute(HOME); clearTimeout(home.timer); home.run++; home.busy = false; return; }
      home.failed = false;
      home.ask = '';
      drawRooms();
    }
    if (on && home.view === 'list' && JSON.stringify(homeAsk()) !== home.ask) readSoon(home.ask ? 150 : 0);
  }
  offs.push(() => { clearTimeout(home.timer); home.run++; html.removeAttribute(HOME); homeBox.remove(); });
  on(homeView, 'click', () => {
    home.view = home.view === 'list' ? 'cards' : 'list';
    try { if (home.view === 'cards') localStorage.setItem(HOME_KEEP, 'cards'); else localStorage.removeItem(HOME_KEEP); } catch { /* 저장이 막혀 있으면 이번에만 */ }
    home.ask = '';
    drawRooms();
    if (home.view === 'list') void readRooms();
  });
  on(homeList, 'click', (e) => {
    const id = e.target.closest('[data-room]')?.dataset.room;
    if (!id) return;
    home.place = homeBox.closest('[data-component="LandingPage"]')?.scrollTop || 0;
    home.sort = 'recent'; // 채팅에 다녀오면 앱의 정렬도 처음으로 돌아감
    Promise.resolve(ctx.host.surfaces.invoke({ kind: 'route', id: '/chat/:chatId' }, { chatId: id })).catch(() => { /* 막 지운 방이면 목록만 새로 읽음 */ void readRooms(); });
  });
  on(doc, 'input', (e) => { if (home.on && e.target === homeSearch()) readSoon(150); }, true);
  on(doc, 'click', (e) => {
    const pick = home.on && e.target instanceof Element && e.target.closest('[data-component="LandingPageTabs"] [role="menuitemradio"]');
    if (pick) home.sort = ['recent', 'name', 'created'][[...pick.parentElement.children].indexOf(pick)] || 'recent';
    if (pick) schedule();
  }, true);
  const homeMore = new IntersectionObserver((seen) => { if (seen.some((x) => x.isIntersecting)) void readRooms(true); }, { rootMargin: '400px' });
  homeMore.observe(homeEnd);
  offs.push(() => homeMore.disconnect());
  // 숨긴 대화 창이나 이름 바꾸기 창을 닫았을 때, 대화가 지워졌을 때 다시 읽음
  offs.push(ctx.state.subscribe('ui.activeModal', () => { if (home.on) readSoon(250); }));
  for (const type of ['CHAT_DELETED', 'CHARACTER_EDITED']) offs.push(ctx.events.on(type, () => { if (home.on) readSoon(200); }));

  /* ---------- 서랍의 메뉴: 한 화면에 펼쳐 고르기 ---------- */
  // 테마가 모양을 정해 둔 때에, 폭이 좁은 화면에서만. 앱의 탭 단추는 그대로 두고, 여기서 고르면 그 단추를 대신 누름.
  // 그래서 탭 순서 바꾸기, 숨기기, 폴더, 길게 눌러 나오는 메뉴도 앱의 것이 그대로 쓰임
  const MENU = 'data-paper-menu';
  const MENU_OPEN = 'data-paper-menu-open';
  const PIN = 'data-paper-pin';
  const MENU_KEEP = 'paper-rosewood-menu';
  const KINDS = [
    ['이야기', ['profile', 'characters', 'personas', 'multiplayer', 'branches']],
    ['AI 설정', ['connections', 'loom', 'presets', 'prompt', 'council']],
    ['기억과 자료', ['lorebook', 'worldinfo', 'cortex', 'databank', 'summary']],
    ['도구와 꾸미기', ['weaver', 'create', 'browser', 'imagegen', 'regex', 'wallpaper', 'theme']],
  ];
  const GRID9 = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/></svg>';
  const drawer = () => doc.querySelector('[data-lumiverse-surface="viewport-drawer"]');
  const menuTabs = () => [...(drawer()?.querySelectorAll('[class*="_tabList_"] button[data-tab-id]') || [])];
  const menuKey = (id) => /^(spindle:.*:tab:.*):\d+$/.exec(id)?.[1] ?? id; // 확장 탭의 끝 번호는 켤 때마다 바뀜
  const menuBox = make('nav', 'paper-ext-menu', { 'aria-label': '전체 메뉴' });
  const menuAll = make('button', 'paper-ext-all', { type: 'button', title: '전체 메뉴', 'aria-label': '전체 메뉴', 'aria-expanded': 'false' });
  const CROSS = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  const faceMenu = (open) => { menuAll.innerHTML = open ? `${CROSS}<span>닫기</span>` : `${GRID9}<span>전체</span>`; menuAll.title = open ? '전체 메뉴 닫기' : '전체 메뉴'; menuAll.setAttribute('aria-label', menuAll.title); };
  faceMenu(false);
  const menu = { look: '', open: false, tapped: 0, pins: [], used: [], order: [], moving: false };
  try {
    const kept = JSON.parse(localStorage.getItem(MENU_KEEP) || '{}');
    const keys = (x) => Array.isArray(x) && x.every((k) => typeof k === 'string');
    if (keys(kept.pins) && keys(kept.used) && keys(kept.order)) Object.assign(menu, { pins: kept.pins, used: kept.used, order: kept.order });
  } catch { /* 저장이 막혀 있으면 처음 모양으로 */ }
  const keepMenu = () => { try { localStorage.setItem(MENU_KEEP, JSON.stringify({ pins: menu.pins, used: menu.used, order: menu.order })); } catch { /* 이번에만 */ } };
  const drawerNow = () => ctx.state.get('ui.drawer') || {};
  const setMenu = (open) => {
    menu.open = open && !!menu.look;
    if (menu.open) drawMenu();
    drawer()?.toggleAttribute(MENU_OPEN, menu.open);
    faceMenu(menu.open);
    menuAll.setAttribute('aria-expanded', String(menu.open));
    menuTitle()?.setAttribute('aria-expanded', String(menu.open));
    if (menu.open) menuBox.scrollTop = 0;
  };
  const menuTitle = () => (menu.look === 'first' ? drawer()?.querySelector('[class*="_panelTitle_"]') : null);
  // 확장의 탭은 앱을 켤 때마다 먼저 준비된 것부터 줄을 서므로, 처음 본 순서를 기억해 늘 같은 자리에 보임. 순서를 직접 바꾼 뒤에는 그 순서를 새로 기억함
  const learnOrder = (again) => {
    const keys = menuTabs().map((b) => menuKey(b.dataset.tabId)).filter((k) => k.startsWith('spindle:'));
    const next = again ? [...keys, ...menu.order.filter((k) => !keys.includes(k))] : [...menu.order, ...keys.filter((k) => !menu.order.includes(k))];
    if (next.join() === menu.order.join()) return;
    menu.order = next;
    keepMenu();
  };
  function drawMenu() {
    learnOrder(false);
    const rank = (b) => { const k = menuKey(b.dataset.tabId); return k.startsWith('spindle:') ? menu.order.indexOf(k) : -1; };
    const buttons = menuTabs().map((b, i) => [b, rank(b), i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map((x) => x[0]);
    const now = menuKey(drawerNow().tabId || 'profile');
    const left = new Set(buttons);
    const groups = [];
    const take = (name, list) => { for (const b of list) left.delete(b); if (list.length) groups.push([name, list]); };
    // 따로 만든 폴더가 있으면 그 묶음을 그대로 먼저 보임
    for (const slot of drawer().querySelectorAll('[data-drawer-folder-slot]')) {
      const name = slot.querySelector('button[aria-controls]')?.title.replace(/ · \d+ tabs?$/, '').replace(/^Folder$/, '폴더') || '폴더';
      take(name, buttons.filter((b) => slot.contains(b)));
    }
    // 안 쓰는 탭을 숨겨서 몇 개 안 남았으면 잘게 나누지 않음
    const known = buttons.filter((b) => left.has(b) && KINDS.some(([, ids]) => ids.includes(b.dataset.tabId)));
    if (known.length <= 12) take('루미버스', known);
    else for (const [name, ids] of KINDS) take(name, known.filter((b) => ids.includes(b.dataset.tabId)));
    menuBox.toggleAttribute('data-roomy', buttons.length <= 24);
    take('확장', buttons.filter((b) => left.has(b) && (b.dataset.tabId === 'spindle' || b.dataset.tabId.startsWith('spindle:'))));
    take('그 밖', [...left]);
    menuBox.replaceChildren(...groups.map(([name, list]) => {
      const group = make('section', 'paper-ext-kind');
      const head = ctx.dom.createElement('h3');
      head.textContent = name;
      const row = make('div', 'paper-ext-kind-row');
      row.append(...list.map((b) => {
        const tile = make('button', 'paper-ext-tile', { type: 'button', 'data-tab': b.dataset.tabId });
        if (menuKey(b.dataset.tabId) === now) tile.setAttribute('aria-current', 'page');
        const icon = make('i', 'paper-ext-tile-icon', { 'aria-hidden': 'true' });
        if (b.firstElementChild) icon.append(b.firstElementChild.cloneNode(true));
        const badge = b.querySelector('[class*="_tabBadge_"]')?.textContent.trim();
        if (badge) { const n = ctx.dom.createElement('b'); n.textContent = badge; icon.append(n); }
        const text = ctx.dom.createElement('span');
        text.textContent = tabName(b.title, b.querySelector('[class*="_tabLabel_"]')?.textContent);
        tile.append(icon, text);
        return tile;
      }));
      group.append(head, row);
      return group;
    }));
  }
  // 윗줄의 네 칸. 새로 고른 메뉴는 가장 오래 안 쓴 칸에 들어가고, 나머지 칸은 제자리에 있음
  const pinTabs = () => {
    if (!drawerNow().open) return;
    const buttons = menuTabs();
    const keys = buttons.map((b) => menuKey(b.dataset.tabId));
    if (!keys.length) return;
    const now = keys.find((k) => k === menuKey(drawerNow().tabId || 'profile')) || '';
    // 확장의 탭은 앱이 켜진 뒤에 늦게 나타나므로, 잠깐 없는 메뉴도 고른 기록에는 남겨 둠
    const next = pickPins(menu, [...new Set([...keys, ...menu.pins])], now);
    if (JSON.stringify([next.pins, next.used]) !== JSON.stringify([menu.pins, menu.used])) {
      Object.assign(menu, next);
      keepMenu();
    }
    const { pins } = pickPins(menu, keys, now);
    buttons.forEach((b, i) => {
      const slot = b.closest('[data-drawer-drag-id]');
      const at = String(pins.indexOf(keys[i]) + 1);
      if (at === '0') slot?.removeAttribute(PIN);
      else if (slot && slot.getAttribute(PIN) !== at) slot.setAttribute(PIN, at);
    });
  };
  const menuOff = () => {
    menu.look = '';
    menu.open = false;
    faceMenu(false);
    const box = drawer();
    box?.removeAttribute(MENU);
    box?.removeAttribute(MENU_OPEN);
    for (const el of box?.querySelectorAll(`[${PIN}]`) || []) el.removeAttribute(PIN);
    const title = box?.querySelector('[class*="_panelTitle_"]');
    for (const name of ['role', 'tabindex', 'aria-expanded']) title?.removeAttribute(name);
    menuBox.remove();
    menuAll.remove();
  };
  function syncMenu() {
    const box = drawer();
    const look = box && narrow.matches ? menuLook : '';
    if (!look) { if (menu.look) menuOff(); return; }
    if (menu.look && menu.look !== look) menuOff();
    menu.look = look;
    if (!box.contains(menuBox)) ctx.ui.mount('sidebar_top').append(menuAll, menuBox);
    if (box.getAttribute(MENU) !== look) box.setAttribute(MENU, look);
    // 순서를 옮기는 중에는 앱의 탭을 모두 펼쳐 놓으므로 닫아 둠
    const moving = !!box.querySelector('[class*="_sidebarOrganizing_"]');
    if (menu.open && moving) setMenu(false);
    if (menu.moving && !moving) learnOrder(true);
    menu.moving = moving;
    if (box.hasAttribute(MENU_OPEN) !== menu.open) box.toggleAttribute(MENU_OPEN, menu.open);
    const title = menuTitle();
    if (title && title.getAttribute('role') !== 'button') { title.setAttribute('role', 'button'); title.tabIndex = 0; title.setAttribute('aria-expanded', String(menu.open)); }
    pinTabs();
  }
  offs.push(menuOff);
  on(narrow, 'change', () => syncMenu());
  on(menuAll, 'click', () => setMenu(!menu.open));
  on(menuBox, 'click', (e) => {
    const id = e.target.closest('[data-tab]')?.dataset.tab;
    const button = id && menuTabs().find((b) => b.dataset.tabId === id);
    if (!button) return;
    setMenu(false);
    button.click();
  });
  // 길게 누르면 앱의 탭 메뉴(순서 바꾸기, 이름 숨기기, 탭 설정)가 그대로 나옴
  on(menuBox, 'contextmenu', (e) => {
    const id = e.target.closest('[data-tab]')?.dataset.tab;
    const button = id && menuTabs().find((b) => b.dataset.tabId === id);
    if (!button) return;
    e.preventDefault();
    button.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: e.clientX, clientY: e.clientY }));
  });
  on(doc, 'click', (e) => {
    if (menu.look !== 'first' || !(e.target instanceof Element)) return;
    if (e.target.closest('button[class*="_drawerTab_"]')) menu.tapped = drawerNow().open ? 0 : performance.now();
    else if (e.target.closest('[class*="_panelTitle_"]') === menuTitle() && e.target.closest('[class*="_panelTitle_"]')) setMenu(!menu.open);
  }, true);
  on(doc, 'keydown', (e) => {
    if (menu.open && e.key === 'Escape') { e.stopPropagation(); setMenu(false); return; }
    if ((e.key === 'Enter' || e.key === ' ') && e.target === menuTitle() && menuTitle()) { e.preventDefault(); setMenu(!menu.open); }
  }, true);
  let menuModal = '';
  offs.push(ctx.state.subscribe('ui.activeModal', (now) => {
    const id = now?.activeModal || '';
    if (menu.look && menuModal === 'configureTabs' && id !== menuModal) setTimeout(() => { if (!stopped && menu.look) { learnOrder(true); if (menu.open) drawMenu(); } }, 300);
    menuModal = id;
  }));
  offs.push(ctx.state.subscribe('ui.drawer', (now) => {
    syncTown(); // 서랍이 열려 있는 동안에는 떠 있는 커뮤니티 단추가 메뉴를 가리지 않게
    if (!menu.look) return;
    const byHand = now?.open && performance.now() - menu.tapped < 600;
    menu.tapped = 0;
    if (byHand) setMenu(true); // ≡로 열면 전체 메뉴부터. 다른 화면에서 바로 여는 설정은 그 화면부터
    else if (menu.open) setMenu(false);
    pinTabs();
  }));

  /* ---------- 익명 커뮤니티의 게시판: 관리 단추 모아 두기 ---------- */
  // 게시판에 'list'를 적어 두면 테마가 관리 단추들을 숨기고, 톱니를 누르면 'tools'로 바꿔 그 단추들만 한 화면에 보임.
  // 확장의 단추를 새로 만들거나 옮기지 않음. 관리 화면에서 톱니를 한 번 더 누르면 확장의 원래 설정이 열림. 테마에 이 모양이 없으면 아무것도 하지 않음
  const BOARD = 'data-paper-board';
  const boards = new WeakSet();
  const setBoard = (host, to) => { if (host.getAttribute(BOARD) !== to) host.setAttribute(BOARD, to); };
  const onBoard = (host, root, e) => {
    const now = host.getAttribute(BOARD);
    const el = e.target instanceof Element ? e.target : null;
    if (!now || !el || !root.querySelector('.app[data-view="list"]')) return;
    const act = el.closest('[data-act]')?.dataset.act;
    if (now === 'list') {
      if (act !== 'settings' || !el.closest('.top-row')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      // 저장한 글과 RP 소재 탭에는 새 글 받기가 없으므로 첫 탭에서 엶
      if (!root.querySelector('.scroll > .tools')) root.querySelector('.tabs [data-act="tab"][data-i="0"]')?.click();
      setBoard(host, 'tools');
    } else if (el.closest('.tb-gap') || ['settings', 'generate', 'compose', 'pick-room', 'close-app'].includes(act)) setBoard(host, 'list');
  };
  const syncBoard = () => {
    const host = townHost();
    const root = host?.shadowRoot;
    if (!root) return;
    if (!themed || !boardStyled) return host.removeAttribute(BOARD);
    if (!host.hasAttribute(BOARD)) setBoard(host, 'list');
    if (boards.has(root)) return;
    boards.add(root);
    on(root, 'click', (e) => onBoard(host, root, e), true);
    // 창을 닫으면 다음에 열 때 다시 글 목록부터
    const closed = new MutationObserver(() => { if (host.hasAttribute(BOARD) && !root.querySelector('.app')) setBoard(host, 'list'); });
    closed.observe(root, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
    offs.push(() => closed.disconnect());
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
    syncBoard();
    syncHome();
    syncMenu();
    pushValues();
  }
  const schedule = () => {
    if (waiting || stopped) return;
    // 답변이 흘러나오는 동안에는 바뀌는 일이 아주 잦으므로 0.12초에 한 번만
    if (performance.now() - lastSync > 120) return sync();
    waiting = true;
    setTimeout(sync, 120);
  };
  const ours = (node) => (node.nodeType === 1 ? node : node.parentElement)?.closest('.paper-ext-meta,.paper-ext-tools,.paper-ext-home,.paper-ext-menu');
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
    // "모두 선택" 바로 뒤에는 폰이 막대를 다시 띄우려고 누른 자리 없이 신호를 한 번 더 보냄
    const again = pickBox && performance.now() - pickAt < 800 && el.contains(pickBox);
    if (!again && !el.closest(FIELD) && !overText(el, e.clientX, e.clientY)) return;
    const keep = (ev) => ev.stopPropagation();
    phone.addEventListener('contextmenu', keep, { once: true });
    setTimeout(() => phone.removeEventListener('contextmenu', keep), 0);
  }, true);

  // 폰의 "모두 선택"은 포켓 뒤에 가려진 본문까지 화면 전체를 고름. 포켓의 글을 고르던 중이면 그 글이 든 말풍선이나 카드만 골라지게,
  // 고르기 직전에 나머지를 잠깐 막아 둠. 한 번 더 누르면 그 바깥 카드, 그다음은 포켓의 그 화면까지 넓어짐
  let pickBox = null;
  let pickAt = 0;
  let pickText = 0;
  const unpick = () => {
    pickBox?.removeAttribute('data-paper-pick-box');
    html.removeAttribute('data-paper-pick');
    pickBox = null;
  };
  const clear = (color) => /^transparent$|^rgba\(.*,\s*0\)$|\/\s*0\)$/.test(color);
  const looksLikeBox = (el) => {
    if (el.matches('.lp-social-post-body,.lp-social-comment-text')) return true; // 게시물은 이름과 시각을 뺀 글만 먼저
    const c = getComputedStyle(el);
    if (c.display === 'inline' || c.display === 'contents') return false;
    if (!clear(c.backgroundColor) || c.backgroundImage !== 'none' || c.boxShadow !== 'none') return true;
    return ['Top', 'Right', 'Bottom', 'Left'].some((side) => parseFloat(c[`border${side}Width`]) > 0 && !clear(c[`border${side}Color`]));
  };
  const size = (el) => el.textContent.trim().length;
  const boxAround = (from, more = 0) => {
    const view = from.closest('.lumiphone-app-view') || from.closest('.lumiphone-widget-root');
    for (let el = from; el && el !== view; el = el.parentElement) if (looksLikeBox(el) && size(el) > more) return el;
    return view;
  };
  const pickedNode = () => {
    const picked = doc.getSelection();
    if (!picked || picked.isCollapsed || !picked.rangeCount) return null;
    const node = picked.getRangeAt(0).commonAncestorContainer;
    return node instanceof Element ? node : node.parentElement;
  };
  on(window, 'selectstart', (e) => {
    if (e.target !== doc.body && e.target !== html) return; // 글자를 새로 고르기 시작한 것
    const node = pickedNode();
    let box = null;
    if (node && pickBox?.isConnected) {
      const whole = String(doc.getSelection()).trim().length >= pickText; // 손잡이로 줄였으면 같은 칸을 다시, 아니면 한 겹 넓게
      box = !whole || pickBox.matches('.lumiphone-app-view') ? pickBox : boxAround(pickBox.parentElement, size(pickBox));
    } else if (node?.closest('.lumiphone-widget-root')) box = boxAround(node);
    unpick();
    if (!box) return;
    pickBox = box;
    pickAt = performance.now();
    pickText = Infinity;
    box.setAttribute('data-paper-pick-box', '');
    html.setAttribute('data-paper-pick', '');
    setTimeout(() => {
      if (pickBox === box) pickText = String(doc.getSelection()).trim().length;
    }, 60);
  }, true);
  on(doc, 'selectionchange', () => {
    if (pickBox && (!pickedNode() || !pickBox.isConnected)) unpick();
  });
  // 고른 채로 그 칸 바깥을 톡 누르면 풀고, 다른 글을 길게 누르면 그 글을 바로 새로 고를 수 있게 길게 누르기가 끝나기 전에 풀어 둠
  let holdTimer = 0;
  let holdAt = null;
  const letGo = () => {
    clearTimeout(holdTimer);
    holdAt = null;
  };
  const drop = () => {
    letGo();
    if (!pickBox) return;
    doc.getSelection()?.removeAllRanges();
    unpick();
  };
  on(window, 'pointerdown', (e) => {
    letGo();
    if (pickBox && !pickBox.isConnected) unpick();
    if (!pickBox || pickBox.contains(e.target)) return;
    holdAt = [e.clientX, e.clientY];
    holdTimer = setTimeout(drop, 260);
  }, true);
  on(window, 'pointermove', (e) => {
    if (holdAt && Math.hypot(e.clientX - holdAt[0], e.clientY - holdAt[1]) > 12) letGo();
  }, { capture: true, passive: true });
  on(window, 'pointerup', () => holdAt && drop(), true);
  on(window, 'pointercancel', letGo, true);
  offs.push(letGo, unpick);

  // 소셜 앱의 게시물 글을 톡 누르면 원래대로 대화가 열리게(글이 단추 위로 올라와 있음). 글을 고르고 있었으면 고른 것만 풀림
  let wasPicking = false;
  on(window, 'pointerdown', () => { wasPicking = !!pickedNode(); }, true);
  on(window, 'click', (e) => {
    const text = e.target instanceof Element && e.target.closest('.lumiphone-widget-root .lp-social-post-body');
    if (!text || e.target.closest('button,a,input,textarea,select,label,summary,[role="button"],.lp-social-post-actions') || !matchMedia('(pointer:coarse)').matches) return;
    const open = e.target.closest('.lp-social-post')?.querySelector(':scope > .lp-social-open-discussion');
    if (open && !wasPicking && !pickedNode()) open.click();
  });

  /* ---------- 포켓: 색 고르는 창과 갤러리의 프로필 사진 ---------- */
  // 포켓(Pocket-KO 0.6.0)의 파일, 설정, 저장 내용은 바꾸지 않음. 포켓이 만든 칸과 단추를 사람 대신 채우거나 누를 뿐이고, AI 모델은 부르지 않음
  const pocketHelp = () => {
    const shellOf = (el) => el?.closest?.('.lumiphone-shell') || doc.querySelector('.lumiphone-shell:not([hidden])');

    /* 휴대폰 안에 뜨는 창. 포켓의 창과 같은 자리(휴대폰 아래쪽)에 뜨고, 바깥을 누르거나 뒤로 가기를 하면 닫힘 */
    let sheet = null;
    let skipBack = false; // 창이 닫히며 우리가 부른 뒤로 가기는 앱에 알리지 않음
    const closeSheet = (fromBack) => {
      if (!sheet) return;
      const { dialog, token, back } = sheet;
      sheet = null;
      if (dialog.open) dialog.close();
      dialog.remove();
      if (!fromBack && history.state?.paperSheet === token) { skipBack = true; history.back(); }
      if (back?.isConnected) back.focus({ preventScroll: true });
    };
    const place = () => {
      if (!sheet) return;
      const { dialog, shell } = sheet;
      const seen = window.visualViewport;
      const box = shell?.getBoundingClientRect();
      if (!box?.width) return; // 휴대폰이 없으면 화면 가운데(CSS가 정한 대로)
      const zoom = shell.offsetWidth ? box.width / shell.offsetWidth : 1;
      const keyboard = seen ? Math.max(0, window.innerHeight - seen.height - seen.offsetTop) : 0;
      const gap = keyboard > 80 ? keyboard + 10 : Math.max(12, window.innerHeight - box.bottom + 24);
      const room = (keyboard > 80 ? seen.height - 20 : Math.min(window.innerHeight, box.bottom) - Math.max(0, box.top) - 60) / zoom;
      const width = Math.min(400, box.width / zoom - 24);
      Object.assign(dialog.style, { margin: '0', top: 'auto', right: 'auto', left: `${box.left / zoom + (box.width / zoom - width) / 2}px`, bottom: `${gap / zoom}px`, width: `${width}px`, maxHeight: `${room}px` });
    };
    const openSheet = (label, inner, near) => {
      closeSheet();
      const shell = shellOf(near);
      const dialog = make('dialog', 'paper-ext-sheet', { 'aria-label': label });
      dialog.innerHTML = `<div class="paper-ext-sheet-box">${inner}</div>`;
      dialog.tabIndex = -1;
      // 창 안을 만지는 손짓이 뒤의 휴대폰(끌어 옮기기, 자판 맞추기, Esc로 뒤로 가기)과 루미버스의 위젯 메뉴에 닿지 않게
      for (const type of ['pointerdown', 'pointermove', 'pointerup', 'mousedown', 'touchstart', 'touchmove', 'touchend', 'keydown', 'focusin', 'contextmenu', 'wheel']) dialog.addEventListener(type, (e) => e.stopPropagation(), { passive: true });
      dialog.addEventListener('cancel', (e) => { e.preventDefault(); closeSheet(); });
      const born = performance.now();
      dialog.addEventListener('click', (e) => {
        e.stopPropagation();
        if (performance.now() - born > 350 && (e.target === dialog || e.target.closest('[data-no]'))) closeSheet();
      });
      const token = `${Date.now()}`;
      sheet = { dialog, shell, token, back: near?.focus ? near : null };
      (shell || doc.body).append(dialog);
      dialog.showModal();
      dialog.focus({ preventScroll: true });
      place();
      try { history.pushState({ ...(history.state || {}), paperSheet: token }, ''); } catch { /* 뒤로 가기로만 못 닫음 */ }
      return dialog;
    };
    on(window, 'popstate', (e) => {
      if (skipBack) { skipBack = false; e.stopImmediatePropagation(); return; }
      if (sheet) { e.stopImmediatePropagation(); closeSheet(true); }
    }, true);
    on(window, 'resize', place);
    if (window.visualViewport) { on(window.visualViewport, 'resize', place); on(window.visualViewport, 'scroll', place); }
    // 창이 떠 있는 채로 휴대폰이 닫히면 창만 남아 화면이 막히지 않게
    on(window, 'pointerdown', () => { if (sheet?.shell && (sheet.shell.hidden || !sheet.shell.isConnected)) closeSheet(); }, true);
    offs.push(() => closeSheet());

    /* 1. 색 고르는 창: 폰의 하얀 색상 창 대신 뜸. 적용을 눌러야 포켓의 칸에 색이 들어감(폰의 창과 같음) */
    const COLOR = '.lp-color-input,.lp-discord-gradient-editor input[type="color"]';
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
    const TONES = {
      dark: [['골드', '#e2b45c'], ['살구', '#e8a584'], ['테라코타', '#d98562'], ['로즈', '#d68c88'], ['모브', '#c09ab4'], ['라벤더', '#a79dcb'], ['하늘', '#8fb0cf'], ['청록', '#7db3ab'], ['세이지', '#a3bc8e'], ['올리브', '#bdb674'], ['캐러멜', '#c59a6c'], ['모래', '#dccba9']],
      light: [['골드', '#a87b22'], ['살구', '#c2704a'], ['테라코타', '#a9573a'], ['로즈', '#a45d58'], ['모브', '#8a5f7d'], ['라벤더', '#6e639c'], ['하늘', '#4c7399'], ['청록', '#3b7a72'], ['세이지', '#5c7a4b'], ['올리브', '#7a7436'], ['캐러멜', '#8f653a'], ['모카', '#6b5347']],
    };
    const tonesFor = (shell) => {
      const read = (name) => (shell ? getComputedStyle(shell).getPropertyValue(name).trim() : '');
      const paper = readColor(read('--lp-bg'));
      const list = TONES[paper && luminance(paper) > 0.4 ? 'light' : 'dark'].slice();
      const own = parseHex(read('--lp-accent'));
      if (!own) return list;
      // 휴대폰의 강조색을 맨 앞에. 거의 같은 색이 목록에 있으면 그것 대신, 없으면 마지막 색 대신
      const far = ([, hex]) => Math.hypot(...hexToRgb(hex).map((v, i) => v - hexToRgb(own)[i]));
      const same = list.findIndex((tone) => far(tone) < 26);
      list.splice(same === -1 ? list.length - 1 : same, 1);
      return [['휴대폰 강조색', own], ...list];
    };
    const labelOf = (input) => {
      const at = (selector) => input.closest('.lp-control-row,.lp-field,.lp-setting-row')?.querySelector(selector)?.textContent.trim();
      const plain = [...(input.closest('label')?.childNodes || [])].filter((n) => n.nodeType === 3).map((n) => n.data).join(' ').trim();
      return at('.lp-control-label') || at('.lp-field-label') || at('strong') || plain || input.getAttribute('aria-label') || '색';
    };
    const pickColor = (input) => {
      const page = input.closest('.lp-contact-create');
      const first = parseHex(input.value) || '#8b7dff';
      const shell = shellOf(input);
      const title = labelOf(input);
      // 창이 떠 있는 동안 포켓이 화면을 새로 그리면 칸도 새것으로 바뀌므로, 같은 화면의 같은 차례 칸을 다시 찾음
      const view = input.closest('[data-pocket-app]');
      const order = view ? [...view.querySelectorAll(COLOR)].indexOf(input) : -1;
      const field = () => (input.isConnected || !view ? input : doc.querySelector(`.lumiphone-screen > [data-pocket-app="${view.dataset.pocketApp}"]`)?.querySelectorAll(COLOR)[order]);
      let show;
      let note = '';
      if (page) {
        const name = page.querySelector('.lp-input')?.value.trim() || '이름';
        const photo = page.querySelector('.lp-contact-photo-editor .lp-avatar img')?.src;
        show = `<div class="paper-ext-chat lp-thread" aria-label="단톡방에서 보이는 모습" role="img"><div class="lp-bubbles" data-conversation-kind="group"><div class="lp-group-message"><div class="lp-group-avatar">${photo ? `<img alt="" src="${esc(photo)}">` : esc([...name][0].toUpperCase())}</div><div class="lp-bubble lp-message-surface" data-sender="contact"><span class="lp-bubble-sender lp-actor-link">${esc(name)}</span>단톡방에서는 이렇게 보여요.</div></div></div></div>`;
        note = page.querySelector('select option[value="source"]')?.selected
          ? '지금은 ‘색 소스’가 ‘소스 색 상속’이라 이 색이 쓰이지 않아요. 쓰려면 ‘Pocket 색’으로 바꿔 주세요.'
          : '적용한 다음 연락처 화면의 ‘저장’을 눌러야 남아요.';
      } else show = '<div class="paper-ext-pair"><span>지금 색</span><span>새 색</span></div>';
      const tones = tonesFor(shell);
      const dialog = openSheet(`${title} 고르기`, `<div class="paper-ext-sheet-head"><b>${esc(title)}</b><button type="button" class="paper-ext-reset">처음 색으로</button></div>${show}<p class="paper-ext-warn" role="status" hidden></p>
<div class="paper-ext-tones" role="group" aria-label="추천 색">${tones.map(([n, hex]) => `<button type="button" aria-label="${n}" title="${n}" data-tone="${hex}"><i style="--tone:${hex}"></i></button>`).join('')}</div>
<div class="paper-ext-pad" tabindex="0" role="group" aria-label="진하기와 밝기, 화살표 키로 옮김"><i></i></div><input type="range" class="paper-ext-hue" min="0" max="359" aria-label="색조">
<label class="paper-ext-code">색상 코드<input type="text" maxlength="9" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="done"></label>${note ? `<p>${note}</p>` : ''}
<div class="paper-ext-sheet-row"><button type="button" data-no>취소</button><button type="button" data-yes>적용</button></div>`, input);
      const $ = (selector) => dialog.querySelector(selector);
      const pad = $('.paper-ext-pad');
      const hue = $('.paper-ext-hue');
      const code = $('.paper-ext-code input');
      const warn = $('.paper-ext-warn');
      let hsv = hexToHsv(first);
      let hex = first;
      const paint = (typing) => {
        for (const el of [pad, hue]) el.style.setProperty('--hue', hsvToHex([hsv[0], 1, 1]));
        const dot = pad.firstElementChild;
        Object.assign(dot.style, { left: `${hsv[1] * 100}%`, top: `${(1 - hsv[2]) * 100}%`, background: hex });
        hue.value = String(Math.round(hsv[0]));
        if (!typing) { code.value = hex.toUpperCase(); code.removeAttribute('aria-invalid'); }
        for (const b of dialog.querySelectorAll('[data-tone]')) b.setAttribute('aria-pressed', String(b.dataset.tone === hex));
        $('.paper-ext-reset').disabled = hex === first;
        const message = $('.lp-group-message');
        let text = '';
        if (message) {
          // 포켓이 단톡방에서 쓰는 이름 그대로 색을 넣고, 화면에 나온 이름과 말풍선의 색을 재서 읽히는지 봄
          for (const el of [message, message.firstElementChild, message.lastElementChild]) el.style.setProperty('--message-accent', hex);
          const ratio = contrast(readColor(getComputedStyle($('.lp-bubble-sender')).color), readColor(getComputedStyle(message.lastElementChild).backgroundColor));
          if (ratio && ratio < 4.5) text = '이 색은 이름이 말풍선에 묻혀 잘 안 읽힐 수 있어요.';
        } else {
          const [now, next] = $('.paper-ext-pair').children;
          for (const [el, c] of [[now, first], [next, hex]]) Object.assign(el.style, { background: c, color: luminance(hexToRgb(c)) > 0.3 ? '#1c1917' : '#fff' });
        }
        if (warn.textContent !== text) warn.textContent = text;
        warn.hidden = !text;
      };
      const set = (next, typing) => { hex = next; const [h, s, v] = hexToHsv(next); hsv = [s && v ? h : hsv[0], v ? s : hsv[1], v]; paint(typing); };
      const mix = (h, s, v) => { hsv = [h, s, v]; hex = hsvToHex(hsv); paint(); };
      const clamp = (n) => Math.min(1, Math.max(0, n));
      const drag = (e) => { const r = pad.getBoundingClientRect(); if (r.width) mix(hsv[0], clamp((e.clientX - r.left) / r.width), clamp(1 - (e.clientY - r.top) / r.height)); };
      pad.addEventListener('pointerdown', (e) => { pad.setPointerCapture?.(e.pointerId); drag(e); });
      pad.addEventListener('pointermove', (e) => { if (e.buttons) drag(e); });
      pad.addEventListener('keydown', (e) => {
        const move = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key];
        if (move) { e.preventDefault(); mix(hsv[0], clamp(hsv[1] + move[0] * 0.04), clamp(hsv[2] + move[1] * 0.04)); }
      });
      hue.addEventListener('input', () => mix(Number(hue.value), hsv[1], hsv[2]));
      code.addEventListener('input', () => {
        const next = parseHex(code.value);
        code.toggleAttribute('aria-invalid', false);
        if (next) set(next, true);
      });
      const checkCode = () => {
        if (parseHex(code.value)) { paint(); return true; }
        code.setAttribute('aria-invalid', 'true');
        warn.textContent = '색상 코드는 #E2B45C처럼 숫자와 A부터 F까지의 글자 여섯 자리로 적어 주세요.';
        warn.hidden = false;
        return false;
      };
      code.addEventListener('change', checkCode);
      const apply = () => {
        if (!checkCode()) return;
        const target = field();
        closeSheet();
        if (!target || hex === parseHex(target.value)) return;
        target.value = hex;
        for (const type of ['input', 'change']) target.dispatchEvent(new Event(type, { bubbles: true }));
      };
      code.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); code.blur(); } });
      $('.paper-ext-reset').addEventListener('click', () => set(first));
      $('.paper-ext-tones').addEventListener('click', (e) => { const b = e.target.closest('[data-tone]'); if (b) set(b.dataset.tone); });
      $('[data-yes]').addEventListener('click', apply);
      paint();
    };
    on(window, 'click', (e) => {
      const input = e.target instanceof Element ? e.target.closest(COLOR) : null;
      if (!input || input.disabled) return;
      e.preventDefault(); // 폰의 색상 창이 뜨지 않게
      pickColor(input);
    }, true);

    /* 2. 갤러리: 프로필 사진을 나눠 보고, 사진을 고르고 나오면 보던 분류로 되돌림 */
    // 포켓이 업로드나 빠른 생성으로 저장한 프로필 사진은 파일 이름이 모두 pocket-avatar.png
    const FACE = '.lp-gallery-item[aria-label$="pocket-avatar.png"]';
    const KEEP = 'paper-rosewood-pocket-face';
    const saved = () => { try { return localStorage.getItem(KEEP) === 'out' ? 'out' : 'with'; } catch { return 'with'; } };
    let mode = saved(); // with 같이, out 빼고, only 이것만(갤러리를 나가면 풀림)
    let screen = null;
    let gallery = null; // 지금 보이는 갤러리 화면
    let scopes = []; // 분류 단추 네 개. 화면을 떠난 뒤에도 눌러서 분류를 되돌릴 수 있게 들고 있음
    let mine = 0; // 직접 고른 분류(포켓의 처음 상태는 '이 채팅')
    let last = 0; // 마지막으로 본 분류
    let borrowed = false; // 사진을 고르느라 포켓이 분류를 바꿔 둔 동안
    let byUs = false;
    let hint = ''; // 예전 사진을 보러 왔을 때의 안내. 다른 것을 누르거나 나가면 사라짐
    const PHONE = 2; // 'Pocket' 분류의 차례
    const pressed = (list) => list.findIndex((b) => b.getAttribute('aria-pressed') === 'true');
    const pressScope = (index) => { byUs = true; try { scopes[index]?.click(); } finally { byUs = false; } };
    const loading = (view) => [...view.querySelectorAll('.lp-gallery-pagination button')].every((b) => b.disabled) && /불러오는/.test(view.querySelector('.lp-gallery-pagination [role="status"]')?.textContent || '');

    const paintFace = () => {
      if (!gallery) return;
      gallery.dataset.paperFace = mode;
      const row = gallery.querySelector('.paper-ext-face');
      if (!row) return;
      for (const b of row.querySelectorAll('[data-face]')) b.setAttribute('aria-pressed', String(b.dataset.face === mode));
      const faces = gallery.querySelectorAll(FACE).length;
      const all = gallery.querySelectorAll('.lp-gallery-item').length;
      const next = [...gallery.querySelectorAll('.lp-gallery-pagination button')].at(-1);
      const more = next && !next.disabled;
      let text = '';
      if (!loading(gallery) && all) {
        if (mode === 'out' && faces) text = faces === all ? `이 쪽은 모두 프로필 사진이라 비어 보여요.${more ? ' ‘다음’에 더 있어요.' : ''}` : `이 쪽에서 프로필 사진 ${faces}장을 뺐어요.`;
        if (mode === 'only' && !faces) text = more ? '이 쪽에는 프로필 사진이 없어요. ‘다음’에 더 있을 수 있어요.' : '이 분류에는 프로필 사진이 없어요.';
      }
      const p = row.querySelector('p');
      if (p.textContent !== (hint || text)) p.textContent = hint || text;
      p.hidden = !p.textContent;
    };
    const setMode = (next) => {
      hint = '';
      mode = next;
      if (next !== 'only') { try { if (next === 'out') localStorage.setItem(KEEP, 'out'); else localStorage.removeItem(KEEP); } catch { /* 저장이 막혀 있으면 이번에만 */ } }
      // 프로필 사진은 모두 포켓이 만든 그림이라, '전체'에서 이것만 볼 때는 훨씬 짧은 'Pocket' 분류로 옮겨 줌
      if (next === 'only' && last === 3) { if (!borrowed) mine = PHONE; last = PHONE; pressScope(PHONE); }
      paintFace();
    };
    const enterGallery = (view) => {
      const bar = view.querySelector('.lp-chipbar');
      const list = [...(bar?.children || [])].filter((b) => b.matches('.lp-chip'));
      if (list.length !== 4) { gallery = null; return; } // 포켓이 바뀌어 모양이 다르면 손대지 않음
      if (!gallery) last = mine;
      gallery = view;
      scopes = list;
      const now = pressed(list);
      if (now !== -1 && now !== last) { borrowed = true; last = now; } // 아무도 누르지 않았는데 바뀌었으면 포켓이 바꾼 것
      if (view.querySelector('.lp-gallery-grid')) {
        const row = make('div', 'paper-ext-face', { role: 'group', 'aria-label': '프로필 사진 나눠 보기' });
        row.innerHTML = `<span>프로필 사진</span>${[['with', '같이'], ['out', '빼고'], ['only', '이것만']].map(([key, name]) => `<button type="button" class="lp-chip" data-face="${key}">${name}</button>`).join('')}<p role="status" hidden></p>`;
        row.addEventListener('click', (e) => { const b = e.target.closest('[data-face]'); if (b) setMode(b.dataset.face); });
        bar.after(row);
      }
      paintFace();
    };
    const leaveGallery = () => {
      if (!gallery) return;
      gallery = null;
      hint = '';
      mode = saved();
      if (borrowed) { borrowed = false; pressScope(mine); } // 화면에서 떨어진 단추를 눌러 포켓이 기억하는 분류만 되돌림
      last = mine;
    };
    const readScreen = () => {
      const view = screen?.querySelector(':scope > [data-pocket-app]');
      if (view?.dataset.pocketApp === 'gallery') enterGallery(view);
      else if (view) leaveGallery();
    };
    const screens = new MutationObserver(readScreen);
    offs.push(() => screens.disconnect());
    const findScreen = () => {
      if (screen?.isConnected) return;
      const next = doc.querySelector('.lumiphone-shell > .lumiphone-screen');
      if (!next || next === screen) return;
      screens.disconnect();
      screen = next;
      screens.observe(screen, { childList: true }); // 포켓은 화면을 통째로 갈아 끼우므로 바로 아래만 봄
      readScreen();
    };
    findScreen();
    on(window, 'click', (e) => {
      findScreen();
      if (!screen?.isConnected) setTimeout(() => { if (!stopped) findScreen(); }, 0); // 휴대폰을 여는 첫 눌림
      if (byUs || !gallery || !(e.target instanceof Element)) return;
      const index = scopes.indexOf(e.target.closest('.lp-chip'));
      if (index === -1) return;
      hint = '';
      last = index;
      if (!borrowed) mine = index;
    }, true);

    /* 3. 연락처 사진을 바꾼 뒤: 갤러리에 남은 예전 사진을 정리할지 물어봄. 지우는 일은 포켓의 '사진 삭제'가 맡음 */
    const idOf = (src) => /\/images\/([\w-]+)/.exec(src || '')?.[1] || '';
    let swap = null; // 바꾸기 전의 사진: { id, name, none(정리할 사본이 없었음) }
    const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
    const until = async (ready) => { for (let i = 0; i < 80 && !stopped; i++) { const got = ready(); if (got) return got; await wait(50); } return null; };
    const showOld = async (id) => {
      if (!gallery) {
        doc.querySelector('.lumiphone-screen .lp-camera-album')?.click();
        if (!(await until(() => gallery))) return;
      }
      mode = 'only';
      if (!id) hint = '맨 앞이 방금 저장한 사진이고, 그다음부터가 예전 사진이에요.';
      if (last !== PHONE) { borrowed = true; last = PHONE; pressScope(PHONE); }
      paintFace();
      const missing = () => { hint = '예전 사진은 포켓이 따로 저장한 사본이 아니라서 그대로 뒀어요.'; paintFace(); };
      for (let page = 0; id && page < 40; page++) {
        const view = await until(() => gallery && !loading(gallery) && gallery);
        if (!view) return;
        const tile = [...view.querySelectorAll('.lp-gallery-item')].find((t) => idOf(t.querySelector('img')?.src) === id);
        if (tile) {
          // 직접 고른 그림을 프로필로 쓰던 것이면 지울 사본이 아니므로 그대로 둠
          if (tile.matches(FACE)) { tile.scrollIntoView({ block: 'center' }); tile.click(); }
          return;
        }
        const next = [...view.querySelectorAll('.lp-gallery-pagination button')].at(-1);
        if (!next || next.disabled) return missing();
        next.click();
        await until(() => gallery !== view);
      }
    };
    const askOld = ({ id, name }) => {
      const dialog = openSheet('예전 프로필 사진', `<b class="paper-ext-sheet-title">예전 프로필 사진이 남아 있어요</b><p>${name ? `‘${esc(name)}’의` : '연락처의'} 사진을 바꿔도 전에 쓰던 사진은 갤러리에 그대로 있어요. 다른 채팅의 연락처나 NPC 보관함에서도 쓰는 사진이면 그대로 두세요.</p><div class="paper-ext-sheet-row"><button type="button" data-no>그대로 두기</button><button type="button" data-yes>예전 사진 보기</button></div>`, null);
      dialog.querySelector('[data-yes]').addEventListener('click', () => { closeSheet(); showOld(id); });
    };
    let watching = null;
    const stopWatching = () => { watching?.off(); watching = null; };
    offs.push(stopWatching);
    /** 포켓은 저장이 끝나면 누른 단추의 글을 '✓ Done'으로 바꿈. 화면이 새로 그려져 단추가 떨어져 나가도 글은 바뀜 */
    const watchSaved = (button, before) => {
      stopWatching();
      const seen = new MutationObserver(() => {
        if (!/^✓/.test(button.textContent)) return;
        stopWatching();
        askOld(before);
        swap = { id: '', name: before.name }; // 같은 자리에서 또 바꾸면 방금 저장한 사진이 예전 사진이 됨
      });
      seen.observe(button, { childList: true, characterData: true, subtree: true });
      const timer = setTimeout(stopWatching, 60000);
      watching = { off: () => { seen.disconnect(); clearTimeout(timer); } };
    };
    on(window, 'click', (e) => {
      const button = e.target instanceof Element ? e.target.closest('button') : null;
      if (!button || button.disabled) return;
      const editor = button.closest('.lp-contact-photo-editor');
      if (editor) {
        const img = editor.querySelector('.lp-avatar img');
        // 포켓이 만든 프로필 사진은 한 변이 512를 넘지 않는 네모. 다른 그림을 쓰던 연락처면 묻지 않음
        const copy = !!img && img.naturalWidth > 0 && img.naturalWidth === img.naturalHeight && img.naturalWidth <= 512;
        const id = copy ? idOf(img.src) : '';
        swap = { id, none: !id, name: button.closest('.lp-contact-create')?.querySelector('.lp-input')?.value.trim() || '' };
        return;
      }
      if (!swap) return;
      const framed = button.matches('.lp-camera-accept');
      const chosen = button.matches('.lp-media-viewer .lp-gallery-actions .lp-button-primary') && /^Use for /.test(button.textContent);
      if (!framed && !chosen) return;
      const before = swap;
      if (chosen && before.id && idOf(button.closest('.lp-media-viewer').querySelector('img')?.src) === before.id) return; // 같은 사진을 다시 고름
      if (before.none) { swap = framed ? { id: '', name: before.name } : null; return; }
      watchSaved(button, before);
    }, true);
  };
  pocketHelp();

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
  let pass = null; // 확인을 거친 재생성에 주는 표: 어느 답변인지와 언제까지인지. 요청 하나가 지나가면 없어짐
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

  const KEEPS = '지금 답변은 남겨 두고 새 응답을 더 만듭니다.';
  /* 메뉴의 재생성: 앱은 마지막 답변을 만들어 둔 응답까지 모두 지우고 새로 씀. 대신 그 답변의 화살표를 눌러, 원래 답변을 남긴 채 새 응답을 하나 더함 */
  const pause = (ms) => new Promise((done) => { setTimeout(done, ms); });
  const nextIn = (id) => doc.querySelector(`${CARD}[data-message-id="${CSS.escape(id)}"] ${NEXT}`);
  const shown = (next) => numbers(next.closest('[data-component="SwipeControls"]'))?.now;
  const pressRegen = () => { const button = doc.querySelector(REGEN); if (button) press(button); };
  const addReply = async (id) => {
    const still = () => !stopped && ctx.messages.getLatestMessageId() === id;
    let next = nextIn(id);
    // 위로 올려 읽는 중이면 마지막 답변이 화면에 그려져 있지 않으므로, 맨 아래로 내려가 그려질 때까지 기다림
    for (let i = 0; !next && still() && i < 40; i++) {
      const list = doc.querySelector('[data-component="MessageList"]');
      if (list) list.scrollTop = list.scrollHeight;
      await pause(50);
      next = nextIn(id);
    }
    if (!still()) return;
    if (!next) { openAsk('마지막 답변의 화살표를 찾지 못했어요. 확인을 누르면 지금 답변을 지우고 새로 씁니다.', () => { if (still()) pressRegen(); }); return; }
    // 화살표는 마지막 응답에서만 새로 만들므로, 앞의 응답을 보고 있었으면 먼저 마지막까지 넘김
    while (next && still() && !next.disabled) {
      if (makesNew(next)) { pass = { id, till: performance.now() + 60000 }; press(next); return; }
      const before = shown(next);
      press(next);
      for (let i = 0; next && shown(next) === before && i < 60 && still(); i++) { await pause(50); next = nextIn(id); }
      if (!next || shown(next) === before) return; // 넘어가지 않으면 그대로 둠
    }
  };
  /** 가로챘으면 true. 마지막이 내 글이면 지울 답변이 없으므로 앱이 하던 대로 */
  const askRegen = () => {
    const last = ctx.messages.getRecent(1).at(-1);
    const run = last && last.is_user !== true ? () => void addReply(last.id) : pressRegen;
    if (appAsks) { if (run === pressRegen) return false; run(); return true; } // 새 응답을 만들 때 앱이 스스로 물어봄
    openAsk(run === pressRegen ? '현재 모델로 새로운 응답을 생성합니다.' : KEEPS, run);
    return true;
  };

  /* ---------- 본문에서는 새 응답을 만들지 않음 ----------
     앱은 마지막 답변의 마지막 응답에서 "다음"을 하면 새 응답을 만듦. 다음으로 가는 길은 화살표, 길게 누르기, 왼쪽으로 밀기, 자판 네 가지.
     있던 응답 사이를 오가는 것은 그대로 두고, 새로 만들어지는 때만 조용히 막음 */
  const stop = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
  const nextOf = (e) => (e.target instanceof Element ? e.target.closest(NEXT) : null);
  /** 이 답변에서 "다음"이 새 응답이 되는가. 화면의 번호와 앱의 기록 가운데 하나라도 그렇다고 하면 그렇다고 봄 */
  const atEnd = (card) => {
    if (!card) return true;
    const controls = card.querySelector('[data-component="SwipeControls"]');
    const n = controls && numbers(controls);
    if (controls && (!n || n.now >= n.all)) return true;
    const last = ctx.messages.getRecent(1).at(-1);
    return !!last && last.id === card.dataset.messageId && last.is_user !== true && !((last.swipe_id ?? 0) < (last.swipes?.length ?? 0) - 1);
  };

  // 화살표를 길게 누르면 앱이 뒤에서 새 응답을 만듦. 누르기 시작한 것을 앱이 모르게 해서, 길게 눌러도 그냥 한 번 누른 것이 되게 함
  on(window, 'pointerdown', (e) => { if (e.pointerType === 'touch' && nextOf(e)) e.stopPropagation(); }, true);
  on(window, 'click', (e) => {
    if (skip) return;
    if (e.target instanceof Element && e.target.closest(CONT)) { if (askContinue()) stop(e); return; }
    if (e.target instanceof Element && e.target.closest(REGEN)) { if (askRegen()) stop(e); return; }
    const next = nextOf(e);
    if (next && (e.ctrlKey || e.metaKey || atEnd(next.closest('[data-message-id]')))) stop(e);
  }, true);

  // 옆으로 밀기: 앱은 10px만 옆으로 움직여도 빠르기만 하면 민 것으로 보므로, 톡 누르다 손끝이 밀린 것도 여기에 들어감.
  // 글이 아직 구르는 동안에는 브라우저가 손가락의 움직임을 "막을 수 없는 것"으로 알려 주는데 앱은 그것도 받아들임. 그래서 막혔는지는 보지 않고 움직인 자리만 봄
  let slide = null;
  on(window, 'touchstart', (e) => {
    slide = null;
    if (e.touches.length !== 1 || !(e.target instanceof Element)) return;
    const card = e.target.closest(`${CARD}[data-message-id]`);
    if (!card || card.dataset.part === 'user') return;
    const { clientX: x, clientY: y } = e.touches[0];
    slide = { card, x, y, now: x, side: false };
  }, { capture: true, passive: true });
  on(window, 'touchmove', (e) => {
    if (!slide) return;
    if (e.touches.length !== 1) { slide = null; return; }
    slide.now = e.touches[0].clientX;
    const dx = Math.abs(slide.now - slide.x);
    const dy = Math.abs(e.touches[0].clientY - slide.y);
    if (dx + dy >= 8 && dx >= dy * 0.8) slide.side = true;
  }, { capture: true, passive: true });
  on(window, 'touchend', (e) => {
    const s = slide;
    slide = null;
    if (!s?.side || e.touches.length || s.now >= s.x || !atEnd(s.card)) return;
    e.stopImmediatePropagation();
    // 앱에는 "손가락이 떨어졌다" 대신 "취소됐다"고 알려서, 밀던 상태가 남지 않게 함
    e.target.dispatchEvent(new TouchEvent('touchcancel', { bubbles: true, cancelable: false, touches: [], targetTouches: [], changedTouches: [...e.changedTouches] }));
  }, { capture: true, passive: true });
  on(window, 'touchcancel', () => { slide = null; }, { capture: true, passive: true });

  // 자판: 앱은 → 로 다음 응답, Ctrl+→ 와 화살표 위의 Ctrl+Enter 로 뒤에서 새 응답을 만듦.
  // → 는 메뉴와 창에서도 쓰므로 그쪽이 다 받은 뒤, 앱의 단축키(document)에 닿기 바로 앞에서만 막음
  on(window, 'keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && nextOf(e)) stop(e); }, true);
  on(html, 'keydown', (e) => {
    if (e.key !== 'ArrowRight' || e.defaultPrevented || e.altKey) return;
    const at = doc.activeElement;
    if (at && (at.tagName === 'INPUT' || at.tagName === 'TEXTAREA' || at.isContentEditable)) return; // 앱도 글 쓰는 칸에서는 움직이지 않음
    if (!ctx.getActiveChat().chatId) return;
    const last = ctx.messages.getRecent(1).at(-1);
    if (!last || last.is_user === true) return;
    const card = doc.querySelector(`${CARD}[data-message-id="${CSS.escape(last.id)}"]`);
    if (e.shiftKey && !card?.matches(':hover')) return; // Shift는 마우스를 올려 둔 답변을 넘김
    if (e.ctrlKey || e.metaKey || !((last.swipe_id ?? 0) < (last.swipes?.length ?? 0) - 1)) e.stopPropagation();
  });

  /* 마지막 문: 위의 네 가지 말고 다른 길로 새 응답이 시작되더라도, 본문을 만진 뒤 5초 동안에는 앱이 보내려는 새 응답 요청을 돌려보냄.
     메뉴에서 확인을 누른 재생성은 표(pass)가 있어 지나가고, 보내기, 이어쓰기, 대신 쓰기 같은 다른 요청은 손대지 않음.
     window.fetch를 늘 바꿔 두면 같은 일을 하는 다른 확장(번역)이 꺼질 때 제 것을 거두지 못하므로, 그 5초 동안만 걸었다가 원래대로 돌려놓음 */
  const isNewReply = (input, init) => {
    if (typeof init?.body !== 'string' || !/\/api\/v1\/generate\/?(?:[?#]|$)/.test(typeof input === 'string' ? input : input?.url || String(input))) return null;
    try {
      const body = JSON.parse(init.body);
      return body?.generation_type === 'swipe' ? body : null;
    } catch { return null; }
  };
  let door = null;
  const openDoor = () => {
    if (!door) return;
    clearTimeout(door.timer);
    door.shut = false;
    if (window.fetch === door.gate) window.fetch = door.sent;
    door = null;
  };
  const shutDoor = () => {
    if (door && window.fetch === door.gate) {
      clearTimeout(door.timer);
      door.timer = setTimeout(openDoor, 5000);
      return;
    }
    openDoor();
    const mine = { sent: window.fetch, shut: true, timer: setTimeout(openDoor, 5000) };
    mine.gate = function fetch(input, init) {
      const body = mine.shut ? isNewReply(input, init) : null;
      if (body && pass && pass.id === body.message_id && performance.now() < pass.till) pass = null;
      else if (body) return Promise.resolve(new Response(JSON.stringify({ error: '새 응답은 메뉴의 재생성으로만 만들어요.' }), { status: 409, headers: { 'Content-Type': 'application/json' } }));
      return Reflect.apply(mine.sent, window, arguments);
    };
    door = mine;
    window.fetch = mine.gate;
  };
  offs.push(openDoor);
  offs.push(ctx.events.on('GENERATION_STARTED', () => { pass = null; }));
  const touched = (e) => { if (e.isTrusted && e.target instanceof Element && e.target.closest(CARD)) shutDoor(); };
  for (const type of ['pointerdown', 'pointerup', 'touchend', 'keydown']) on(window, type, touched, { capture: true, passive: true });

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
    townHost()?.removeAttribute('data-paper-board');
    town.remove();
    undress();
    for (const off of offs.splice(0).reverse()) { try { off(); } catch { /* 이미 정리됨 */ } }
    html.removeAttribute(FLAG);
    for (const el of doc.querySelectorAll('.paper-ext-meta,.paper-ext-tools,.paper-ext-town,.paper-ext-paid,.paper-ext-usd,.paper-ext-note,.paper-ext-again,.paper-ext-home,.paper-ext-menu,.paper-ext-all')) el.remove();
    for (const el of doc.querySelectorAll('[data-paper-pay]')) el.removeAttribute('data-paper-pay');
    for (const el of doc.querySelectorAll('[data-paper-swipe]')) el.removeAttribute('data-paper-swipe');
    for (const el of doc.querySelectorAll('[data-paper-model]')) el.removeAttribute('data-paper-model');
    for (const el of doc.querySelectorAll('[data-paper-zero]')) el.removeAttribute('data-paper-zero');
    for (const el of doc.querySelectorAll('#lv-usage-panel select[data-hub="model"] option[label]')) el.removeAttribute('label');
    const ia = inputArea();
    if (ia) for (const name of Object.keys(values)) ia.style.removeProperty(name);
  };
}
