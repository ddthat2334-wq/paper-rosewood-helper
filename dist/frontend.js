// 포켓 본편 글 줄이기 0.2.0: 확장 기능 설정에 뜨는 화면
const STYLE = `
.pocket-brief{display:flex;flex-direction:column;gap:12px;color:var(--lumiverse-text);font-size:14px;line-height:1.5}
.pocket-brief p{margin:0}
.pocket-brief .dim{color:var(--lumiverse-text-muted);font-size:13px}
.pocket-brief .last{padding:12px;border:1px solid var(--lumiverse-border);border-radius:var(--lumiverse-radius,8px);background:var(--lumiverse-fill-subtle)}
.pocket-brief .last strong{font-weight:600}
.pocket-brief .warn{color:var(--lumiverse-warning,var(--lumiverse-text))}
.pocket-brief label{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:44px;cursor:pointer}
.pocket-brief label span small{display:block;color:var(--lumiverse-text-muted);font-size:12px}
.pocket-brief .rows{border-top:1px solid var(--lumiverse-border)}
.pocket-brief .rows label+label{border-top:1px solid var(--lumiverse-border)}
.pocket-brief .rows[aria-disabled=true]{opacity:.5}
.pocket-brief input[type=checkbox]{width:20px;height:20px;flex:none;accent-color:var(--lumiverse-primary,var(--lumiverse-accent))}
.pocket-brief summary{min-height:44px;display:flex;align-items:center;cursor:pointer}
.pocket-brief pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:320px;overflow:auto;margin:0;padding:12px;border:1px solid var(--lumiverse-border);border-radius:var(--lumiverse-radius,8px);font:12px/1.5 ui-monospace,monospace;user-select:text}
`;

const ROWS = [
  ['brief', '인물 소개', '포켓 연락처의 압축 프로필'],
  ['note', '인물의 지금 행동', '답변을 세 번 받는 동안 똑같으면 지난 일로 보고 저절로 빼요. 포켓이 새로 쓰면 다시 넣어요'],
  ['relationship', '관계 표시', '포켓 연락처에서 고른 관계 중요도'],
  ['upcoming', '일정', '포켓 달력에 남은 일정'],
  ['weather', '날씨', '포켓에서 정한 날씨. 한 번도 바꾸지 않은 기본 날씨는 빼요'],
];

export function describe(last, allowed) {
  if (allowed === false) return { warn: true, text: '아직 쉬고 있어요. 확장 기능 목록에서 이 확장의 권한을 켜 주세요.' };
  if (!last) return { text: '아직 본편 답변이 없었어요. 답변을 한 번 받으면 여기에 결과가 나와요.' };
  const at = new Date(last.at).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
  if (last.kind === 'short') {
    const t = last.tokens;
    const size = t ? `${t.before.toLocaleString()}토큰 → ${t.after.toLocaleString()}토큰${t.rough ? ' (어림)' : ''}` : `${last.chars.before.toLocaleString()}자 → ${last.chars.after.toLocaleString()}자`;
    return { strong: size, text: `${at} 답변에서 포켓 글을 줄여 보냈어요.` };
  }
  if (last.kind === 'off') return { text: `${at} 답변에는 포켓의 원래 글을 그대로 보냈어요. 줄이기가 꺼져 있어요.` };
  if (last.kind === 'unknown') return { warn: true, text: `${at} 답변에는 포켓의 원래 글을 그대로 보냈어요. 포켓이 업데이트되어 글이 달라진 것 같아요. 이 확장도 새 판이 필요해요.` };
  return { text: `${at} 답변에는 포켓 글이 들어 있지 않았어요.` };
}

export function setup(ctx) {
  const offs = [ctx.dom.addStyle(STYLE)];
  const root = ctx.ui.mount('settings_extensions');
  const make = (tag, props = {}, ...kids) => { const el = document.createElement(tag); Object.assign(el, props); el.append(...kids); return el; };
  let state = { options: null, last: null, allowed: undefined }, open = false;

  const toggle = (key, title, hint) => {
    const box = make('input', { type: 'checkbox', checked: state.options[key] === true });
    box.dataset.option = key;
    box.addEventListener('change', () => { state.options = { ...state.options, [key]: box.checked }; ctx.sendToBackend({ type: 'options', options: { [key]: box.checked } }); draw(); });
    return make('label', {}, make('span', {}, title, make('small', { textContent: hint })), box);
  };

  function draw() {
    if (!state.options) { root.replaceChildren(make('p', { className: 'dim', textContent: '불러오는 중이에요.' })); return; }
    const told = describe(state.last, state.allowed);
    const last = make('div', { className: 'last' });
    if (told.strong) last.append(make('p', {}, make('strong', { textContent: told.strong })));
    last.append(make('p', { className: told.warn ? 'warn' : told.strong ? 'dim' : '', textContent: told.text }));
    const rows = make('div', { className: 'rows' }, ...ROWS.map((row) => toggle(...row)));
    rows.setAttribute('aria-disabled', String(!state.options.on));
    const box = make('div', { className: 'pocket-brief' },
      make('p', { className: 'dim', textContent: '포켓이 본편에 함께 보내는 글을 짧게 바꿔요. 포켓에서 고른 설정은 그대로 따르고, 문자와 연락처, 사진은 건드리지 않아요.' }),
      last,
      toggle('on', '포켓 글 줄이기', '끄면 포켓의 원래 글을 그대로 보내요'),
      make('p', { className: 'dim', textContent: '짧은 글에 넣을 내용. 끈 것만 모델에 전하지 않아요.' }), rows);
    if (state.last?.afterText) {
      const more = make('details', { open }, make('summary', { textContent: '마지막에 보낸 짧은 글 보기' }), make('pre', { textContent: state.last.afterText }));
      more.addEventListener('toggle', () => { open = more.open; });
      box.append(more);
    }
    root.replaceChildren(box);
  }

  offs.push(ctx.onBackendMessage((payload) => { if (payload?.type === 'state') { state = payload; draw(); } }));
  draw();
  ctx.sendToBackend({ type: 'hello', offset: new Date().getTimezoneOffset() });
  return () => { for (const off of offs) if (typeof off === 'function') off(); root.replaceChildren(); };
}
