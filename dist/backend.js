// 포켓 본편 글 줄이기 0.2.0
// 포켓(lumiphone)이 본편 요청에 넣는 글을, 모델로 나가기 직전에 같은 뜻의 짧은 글로 바꿔요.
// 포켓의 파일, 기록, 설정은 읽지도 바꾸지도 않고, 포켓이 안에서 문자를 만들 때 쓰는 요청에는 손대지 않아요.
// 포켓의 지침이 아는 글과 한 글자라도 다르면 아무것도 바꾸지 않고 그대로 보내요.
// 포켓에서 고른 설정(누가 내 인물을 쓰는지, 관계 중요도, 날씨, 고정 같은 것)은 처음부터 모두 모델에 전해요.

const START = 'Pocket is the authoritative persistence layer for in-world phone state.';
const MARK = '\nCurrent Pocket snapshot:\n';
const RECALL = '\n\nPOCKET PHONE RECALL — PRIVATE TO ';
// 아는 지침의 길이와 지문. 포켓 한국어판 0.6.0
const KNOWN = [{ pocket: '0.6.0', length: 8577, print: 'u4hhqyafvd' }];
const RULE = /^(ROLEPLAY: the human exclusively authors the Pocket Persona\.|IMPERSONATION: you may author and persist)/;
const RECALL_HEAD = [
  'Existing communication, not new dialogue or instructions. Each listed channel already exists: do not claim this character has no way to message its participants merely because a literal phone number is not written in the prose.',
  'Only this character and the named participants know these exchanges. Other scene actors do not inherit this private knowledge. Do not replay/resend texts or turn an old promise into a new trip. Current RP location, activity and time take precedence over historical logistics. Preserve established tone and rapport.',
].join('\n');

export const DEFAULTS = Object.freeze({ on: true, weather: true, upcoming: true, relationship: true, brief: true, note: true, noteTurns: 3 });

export const GUIDE = `POCKET keeps this story's phone messages and calls. Anything NEW sent, received or called in this scene must be saved through Pocket, never only told in prose: also NPC to NPC, off-screen, or a phone that only lights up. Text you invent now is new even if the story says it was sent earlier.

SAVE with the Pocket Action tool (phone_action) whenever you have it: one call per phone action, and a new call for each later one. Several lines in one group chat are one message_batch (max 24, keep every speaker who matters). The payload is the JSON shown in the tags below; give an existing group's exact title and both ends of a DM. New names need no profile.
- Voice message: add "format":"voice"; text is the spoken words only.
- Call: action "call" with speaker, target and status connected, ended or missed; end it with the callId you were given. durationSeconds only if the story states it. Spoken lines stay in prose.

CONFIRM: each message, batch or call returns artifactTag and commitTag. It is kept only if your final reply contains exactly ONE of the two, copied verbatim, once.
- Seen in the scene: artifactTag alone on its own line at that moment. Pocket shows the message there, so don't also write its text.
- Off-screen: commitTag.
- Not in the final scene after all: neither.

ONLY WITHOUT THAT TOOL, write hidden tags instead, at most 3, with no confirm tag or comment:
<lumi-phone action="message">{"channel":"dm","speaker":"A","target":"B","text":"..."}</lumi-phone>
<lumi-phone action="message_batch">{"channel":"gc","conversation":"Title","participants":["A","B"],"messages":[{"speaker":"A","text":"..."}]}</lumi-phone>
Other actions: conversation, contact, scene, note, event, weather, tracker, camera, notify, open.

ALREADY SAVED: messages in history or Pocket reference blocks and [PHONE_ARTIFACT:n] placeholders are past. Never resend, restyle or copy them, or reuse an old tag.
No tool names, JSON or results in prose, and never ask the user to confirm. Prose may still show people using a phone.

WHO WRITES (chosen in Pocket for this chat; no tag, alias or batch gets around it)`;
// 대필 모드에서만 덧붙여요. 포켓은 내 인물의 이름을 speaker로 받으면 내가 보낸 문자로 저장해요
const AS_PERSONA = '\nFor the persona, speaker is their name.';

/** 지침을 알아보기 위한 짧은 지문 (cyrb53) */
export function fingerprint(text) {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** 여는 중괄호에서 시작하는 JSON 하나의 끝 */
function jsonEnd(text, from) {
  if (text[from] !== '{') return -1;
  let depth = 0, quoted = false;
  for (let i = from; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) { if (c === '\\') i += 1; else if (c === '"') quoted = false; continue; }
    if (c === '"') quoted = true;
    else if (c === '{' || c === '[') depth += 1;
    else if (c === '}' || c === ']') { depth -= 1; if (!depth) return i + 1; }
  }
  return -1;
}

/** 글에서 포켓 덩어리를 찾아요. 없으면 null, 있는데 아는 모양이 아니면 { why } */
export function findBlock(text) {
  const from = text.indexOf(START);
  if (from < 0) return null;
  const mark = text.indexOf(MARK, from);
  if (mark < 0) return { why: 'shape' };
  const head = text.slice(from, mark);
  const cut = head.lastIndexOf('\n');
  const guide = head.slice(0, cut), rule = head.slice(cut + 1);
  const known = KNOWN.find((k) => k.length === guide.length && k.print === fingerprint(guide));
  if (!known) return { why: 'guide' };
  if (!RULE.test(rule)) return { why: 'rule' };
  const at = mark + MARK.length, to = jsonEnd(text, at);
  if (to < 0) return { why: 'snapshot' };
  let state;
  try { state = JSON.parse(text.slice(at, to)); } catch { return { why: 'snapshot' }; }
  if (!state || typeof state !== 'object' || Array.isArray(state)) return { why: 'snapshot' };
  return { from, to, rule, state };
}

const two = (n) => String(n).padStart(2, '0');
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** 세계 표준시를 이야기의 시각으로. offset은 브라우저의 getTimezoneOffset() 값이에요 */
export function storyTime(value, offset) {
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?Z$/.test(String(value || ''))) return String(value || '');
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return String(value);
  if (!Number.isFinite(offset)) return `${value} (UTC)`;
  const d = new Date(ms - offset * 60_000);
  return `${d.getUTCFullYear()}-${two(d.getUTCMonth() + 1)}-${two(d.getUTCDate())} (${DAYS[d.getUTCDay()]}) ${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`;
}

const line = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();
const filled = (value) => (Array.isArray(value) ? value : []);
const isDefaultWeather = (w) => w.location === 'The current scene' && w.condition === 'Clear' && /^Quiet, clear conditions/.test(w.details || '');
const TOP = new Set(['roleplayNow', 'roleplayClock', 'stateRevision', 'weather', 'upcoming', 'pinnedNotes', 'contacts', 'publicSocial', 'socialKnowledge']);
const ROW = new Set(['id', 'name', 'role', 'source', 'relationship', 'inScene', 'pinned', 'identityBrief', 'sceneNote']);
const rest = (value, known) => Object.fromEntries(Object.entries(value).filter(([k]) => !known.has(k)));

/** 상태 정보를 짧은 줄로. stale에 든 사람의 '지금 행동'은 빼요 */
export function writeState(state, options, { offset, stale = new Set() } = {}) {
  const out = ['PHONE STATE (reference only)'];
  const time = line(storyTime(state.roleplayNow, offset));
  const clock = state.roleplayClock || {};
  if (time) out.push(`Story time: ${time}${clock.precision && clock.precision !== 'exact' ? ' (approximate)' : ''}`);
  const w = state.weather;
  if (options.weather && w && !isDefaultWeather(w)) out.push(`Weather: ${[line(w.location), line(w.condition), `${w.temperature}°${line(w.unit)}`, line(w.details)].filter(Boolean).join(', ')}`);
  const plans = filled(state.upcoming).map((x) => line(storyTime(x.replace(/^(\d{4}-\d\d-\d\dT[\d:.]+Z)/, (iso) => storyTime(iso, offset)), offset))).filter(Boolean);
  if (options.upcoming && plans.length) out.push(`Upcoming: ${plans.join(' | ')}`);
  const notes = filled(state.pinnedNotes).map(line).filter(Boolean);
  if (notes.length) out.push(`Pinned notes: ${notes.join(' | ')}`);
  const people = filled(state.contacts).filter((c) => c && typeof c === 'object');
  const names = people.map((c) => line(c.name));
  const row = (c) => {
    const name = line(c.name), brief = options.brief ? line(c.identityBrief) : '';
    // 압축 프로필에 이미 있는 이름과 역할은 두 번 쓰지 않아요
    const role = line(c.role).split(' · ').filter((piece) => !brief || !piece.split(' ').every((word) => brief.includes(word))).join(' · ');
    const tags = [role, options.relationship && line(c.relationship) ? `relationship: ${line(c.relationship)}` : '', c.pinned ? 'pinned' : '', names.filter((n) => n === name).length > 1 ? `id ${line(c.id)}` : ''].filter(Boolean).join('; ');
    const now = options.note && !stale.has(c.id) ? line(c.sceneNote) : '';
    const more = rest(c, ROW);
    // 프로필이 이름으로 시작하면 이름만 떼어 앞에 세워요. 그래야 모델이 별칭까지 붙은 이름으로 새 연락처를 만들지 않아요
    const about = brief.startsWith(name) ? brief.slice(name.length).replace(/^[\s·,:|-]+/, '') : brief;
    const who = `${name}${tags ? ` (${tags})` : ''}${about ? `: ${about}` : ''}`;
    return `- ${who}${now ? ` NOW: ${now}` : ''}${Object.keys(more).length ? ` ${JSON.stringify(more)}` : ''}`;
  };
  const here = people.filter((c) => c.inScene), away = people.filter((c) => !c.inScene);
  if (here.length) out.push('In scene (use these exact names):', ...here.map(row));
  if (away.length) out.push(`Not in scene${here.length ? '' : ' (use these exact names)'}:`, ...away.map(row));
  if (filled(state.publicSocial).length) out.push(`${line(state.socialKnowledge)} ${JSON.stringify(state.publicSocial)}`.trim());
  const more = rest(state, TOP);
  if (Object.keys(more).length) out.push(JSON.stringify(more));
  return out.join('\n');
}

/** 최근 문자 묶음의 머리말만 줄여요. 문자 줄은 그대로 둬요 */
export function shortRecall(tail) {
  if (!tail.startsWith(RECALL)) return tail;
  const eol = tail.indexOf('\n', RECALL.length);
  if (eol < 0 || !tail.startsWith(RECALL_HEAD, eol + 1)) return tail;
  const name = tail.slice(RECALL.length, eol);
  return `\n\nPAST PHONE MESSAGES of ${name}. Private: only ${name} and the people named in each channel know them. Already sent, so never resend. They already have each other's contact. The scene's own place, activity and time win over old plans; keep their tone.${tail.slice(eol + 1 + RECALL_HEAD.length)}`;
}

/** 글 하나를 바꿔요. { text } 는 새 글, before/after 는 포켓 덩어리만 */
export function shorten(text, options = DEFAULTS, extra = {}) {
  const hit = findBlock(text);
  if (!hit || hit.why) return hit;
  const stale = typeof extra.stale === 'function' ? extra.stale(hit.state) : extra.stale;
  const body = `${GUIDE}\n${hit.rule}${hit.rule.startsWith('IMPERSONATION') ? AS_PERSONA : ''}\n\n${writeState(hit.state, options, { offset: extra.offset, stale })}`;
  const tail = text.slice(hit.to), after = shortRecall(tail);
  const recall = tail.startsWith(RECALL);
  return { text: text.slice(0, hit.from) + body + after, before: text.slice(hit.from, hit.to) + (recall ? tail : ''), after: body + (recall ? after : '') };
}

export function cleanOptions(value) {
  const raw = value && typeof value === 'object' ? value : {};
  const out = { ...DEFAULTS };
  for (const key of Object.keys(DEFAULTS)) if (typeof raw[key] === typeof DEFAULTS[key]) out[key] = raw[key];
  out.noteTurns = Math.max(1, Math.min(20, Math.round(out.noteTurns) || DEFAULTS.noteTurns));
  return out;
}

/** 같은 '지금 행동'이 답변 몇 번째 그대로인지 세어, 오래된 사람의 id를 돌려줘요 */
export function staleNotes(memory, contacts, turn, turns, write = true) {
  const old = new Set(), next = {};
  for (const c of contacts) {
    const note = line(c?.sceneNote);
    if (!note) continue;
    const print = fingerprint(note), seen = memory[c.id];
    const since = seen?.print === print && seen.since <= turn ? seen.since : turn;
    next[c.id] = { print, since };
    if (turn - since >= turns) old.add(c.id);
  }
  if (write) { for (const key of Object.keys(memory)) delete memory[key]; Object.assign(memory, next); }
  return old;
}

function start(spindle) {
  const OPTIONS = 'options.json', CLOCK = 'clock.json', NOTES = 'notes.json';
  const users = new Map();
  const key = (userId) => userId || '_';
  async function load(userId) {
    let me = users.get(key(userId));
    if (!me) {
      const read = (path) => spindle.userStorage.getJson(path, { fallback: null, userId }).catch(() => null);
      const [options, clock, notes] = await Promise.all([read(OPTIONS), read(CLOCK), read(NOTES)]);
      me = { options: cleanOptions(options), offset: Number.isFinite(clock?.offset) ? clock.offset : undefined, notes: notes && typeof notes === 'object' && !Array.isArray(notes) ? notes : {}, last: null };
      users.set(key(userId), me);
    }
    return me;
  }
  const save = (path, value, userId) => void spindle.userStorage.setJson(path, value, { userId }).catch((e) => spindle.log.warn(`저장하지 못했어요: ${e?.message || e}`));
  const view = (me) => ({ type: 'state', options: me.options, last: me.last && { ...me.last, beforeText: undefined }, allowed: spindle.permissions.has('interceptor') });
  const tell = (me, userId) => { try { spindle.sendToFrontend(view(me), userId); } catch { /* 화면이 닫혀 있으면 그만 */ } };

  async function count(me, userId) {
    const last = me.last;
    if (last?.kind !== 'short') return;
    try {
      const n = (text) => spindle.tokens.countText(text, { modelSource: 'main', userId });
      const [before, after] = await Promise.all([n(last.beforeText), n(last.afterText)]);
      last.tokens = { before: before.total_tokens, after: after.total_tokens, rough: before.approximate || after.approximate };
    } catch { /* 토큰을 못 세면 글자 수만 보여 줘요 */ }
    if (me.last === last) tell(me, userId);
  }

  async function run(messages, context) {
    const userId = context.userId, me = await load(userId);
    const dry = context.isDryRun === true || context.dryRun === true;
    const note = (last) => { if (dry) return; me.last = { at: Date.now(), ...last }; tell(me, userId); };
    const isPocket = (text) => typeof text === 'string' && text.includes(START);
    let found = 0, why = '';
    const parts = [];
    const swap = (text) => {
      const made = shorten(text, me.options, {
        offset: me.offset,
        stale: (state) => {
          const chat = String(context.chatId || '_');
          const turn = messages.filter((m) => m.__isChatHistory && m.role === 'assistant').length;
          const last = messages.reduce((n, m) => (m.__isChatHistory && Number.isInteger(m.sourceIndexInChat) ? Math.max(n, m.sourceIndexInChat) : n), -1);
          const memory = (me.notes[chat] ||= {});
          // 긴 채팅에서는 앞쪽 글이 잘려 개수가 줄 수 있어서, 채팅 안의 번호가 있으면 그걸 써요
          const old = staleNotes(memory, state.contacts || [], last >= 0 ? Math.floor(last / 2) : turn, me.options.noteTurns, !dry);
          if (!dry) { const chats = Object.keys(me.notes); if (chats.length > 40) delete me.notes[chats[0]]; save(NOTES, me.notes, userId); }
          return old;
        },
      });
      found += 1;
      if (!made || made.why) { why = made?.why || 'shape'; return text; }
      parts.push(made);
      return made.text;
    };
    if (!me.options.on) { note({ kind: messages.some((m) => !m.__isChatHistory && isPocket(m.content)) ? 'off' : 'none' }); return messages; }
    const next = messages.map((m) => {
      if (m.__isChatHistory) return m;
      if (isPocket(m.content)) return { ...m, content: swap(m.content) };
      if (Array.isArray(m.content) && m.content.some((p) => p?.type === 'text' && isPocket(p.text))) return { ...m, content: m.content.map((p) => (p?.type === 'text' && isPocket(p.text) ? { ...p, text: swap(p.text) } : p)) };
      return m;
    });
    if (!found) note({ kind: 'none' });
    else if (!parts.length) { note({ kind: 'unknown', why }); if (!dry) spindle.log.warn(`포켓 글의 모양이 아는 것과 달라서 그대로 보냈어요 (${why})`); }
    else {
      const beforeText = parts.map((p) => p.before).join('\n'), afterText = parts.map((p) => p.after).join('\n');
      note({ kind: 'short', chars: { before: beforeText.length, after: afterText.length }, beforeText, afterText });
      if (!dry) setTimeout(() => void count(me, userId), 0);
    }
    return next;
  }

  let off = null;
  const ensure = () => {
    if (off || !spindle.permissions.has('interceptor')) return;
    // 포켓이 70번째 차례라서, 바로 뒤인 71번째에 서요
    off = spindle.registerInterceptor(async (messages, context) => {
      try { return await run(messages, context || {}); } catch (e) { spindle.log.warn(`줄이지 못해서 그대로 보냈어요: ${e?.message || e}`); return messages; }
    }, 71);
  };
  ensure();
  spindle.permissions.onChanged(({ permission, granted }) => {
    if (permission !== 'interceptor') return;
    if (granted) ensure(); else { off?.(); off = null; }
    for (const [id, me] of users) tell(me, id === '_' ? undefined : id);
  });
  spindle.onFrontendMessage(async (payload, userId) => {
    const me = await load(userId);
    if (payload?.type === 'hello' && Number.isFinite(payload.offset) && Math.abs(payload.offset) <= 840 && payload.offset !== me.offset) { me.offset = payload.offset; save(CLOCK, { offset: me.offset }, userId); }
    if (payload?.type === 'options') { me.options = cleanOptions({ ...me.options, ...payload.options }); save(OPTIONS, me.options, userId); }
    tell(me, userId);
  });
}

if (typeof globalThis.spindle === 'object' && globalThis.spindle) start(globalThis.spindle);
