/* همة — تطبيق تحديات تربوية للأبناء، يتابعه الوالدان معًا */
(() => {
'use strict';

const cfg = window.HIMMA_CONFIG || {};
const sb = window.supabase.createClient(cfg.url, cfg.key, { auth: { persistSession: true, autoRefreshToken: true } });

const $app = document.getElementById('app');
const $modal = document.getElementById('modal');
const $sheet = $modal.querySelector('.sheet');
const $toast = document.getElementById('toast');

const S = {
  user: null, family: null, me: null, members: [], children: [], tasks: [], logs: [], totals: {},
  rewards: [], claims: [], tab: 'today', childId: null, date: ymd(new Date()), live: false, channel: null,
};

/* ---------- أدوات ---------- */
function esc(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function ymd(d) { const z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`; }
function parseYmd(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
function addDays(s, n) { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); }
function weekStart(s) { const d = parseYmd(s); const diff = (d.getDay() + 1) % 7; d.setDate(d.getDate() - diff); return ymd(d); } // يبدأ الأسبوع السبت
function monthKey(s) { return s.slice(0, 7); }
const today = () => ymd(new Date());
const fmtNum = n => Number(n || 0).toLocaleString('ar-EG');
const fmtDate = s => parseYmd(s).toLocaleDateString('ar-OM', { weekday: 'long', day: 'numeric', month: 'long' });
function ageOf(c) { return c.birth_year ? new Date().getFullYear() - c.birth_year : null; }
function toast(msg, ms = 3200) { $toast.textContent = msg; $toast.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => $toast.classList.remove('show'), ms); }
function errMsg(e) {
  const m = (e && (e.message || e.error_description)) || String(e);
  if (/Invalid login/i.test(m)) return 'البريد أو كلمة المرور غير صحيحة';
  if (/already registered/i.test(m)) return 'هذا البريد مسجّل مسبقًا، سجّل الدخول';
  if (/Email not confirmed/i.test(m)) return 'أكّد بريدك من الرسالة المرسلة إليك ثم سجّل الدخول';
  if (/invalid code/i.test(m)) return 'رمز العائلة غير صحيح';
  if (/Password should be/i.test(m)) return 'كلمة المرور قصيرة، استخدم ٦ أحرف على الأقل';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'لا يوجد اتصال بالإنترنت';
  return 'حدث خطأ: ' + m;
}
function openModal(html) { $sheet.innerHTML = html; $modal.hidden = false; const f = $sheet.querySelector('input,textarea,select'); if (f && matchMedia('(min-width:700px)').matches) f.focus(); }
function closeModal() { $modal.hidden = true; $sheet.innerHTML = ''; }
$modal.addEventListener('click', e => { if (e.target === $modal) closeModal(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$modal.hidden) closeModal(); });

const AVATARS = ['🌟', '🦁', '🐎', '🦅', '🌙', '🌷', '🌸', '🦋', '🐬', '🌳', '⚡', '🚀', '🏹', '📚', '💎', '🌼'];
const TASK_ICONS = ['⭐', '🌅', '🕌', '📖', '🤲', '❤️', '🏠', '💰', '🧠', '🍽️', '📵', '🌙', '🧹', '🎯', '🏃', '✍️'];
const RANKS = [
  { min: 0, name: 'مبتدئ', e: '🌱' }, { min: 300, name: 'مثابر', e: '💪' }, { min: 800, name: 'همّام', e: '🔥' },
  { min: 1500, name: 'فارس الفجر', e: '🐎' }, { min: 3000, name: 'نجم الهمة', e: '🌟' }, { min: 6000, name: 'قدوة', e: '👑' },
];
const PRESETS = [
  { title: 'بر الوالدين وخدمة البيت', icon: '❤️', motivation: 'قال تعالى: ﴿وَبِالْوَالِدَيْنِ إِحْسَانًا﴾', levels: [['بادر دون طلب', 10], ['ساعد عند الطلب', 6], ['ساعد قليلًا', 2]] },
  { title: 'صدقة الأسبوع', icon: '💰', motivation: 'قال ﷺ: «ما نقصت صدقة من مال» رواه مسلم', levels: [['تصدّق من ماله', 10], ['تصدّق مما أُعطي', 6]] },
  { title: 'حفظ حديث أو آية', icon: '🧠', motivation: 'قال ﷺ: «خيركم من تعلّم القرآن وعلّمه» رواه البخاري', levels: [['حفظ متقن', 10], ['حفظ مع أخطاء يسيرة', 6], ['بدأ الحفظ', 2]] },
  { title: 'صيام الإثنين والخميس', icon: '🌙', motivation: 'قال ﷺ: «تُعرض الأعمال يوم الإثنين والخميس فأحب أن يُعرض عملي وأنا صائم»', levels: [['صام اليوم كاملًا', 15], ['صام نصف اليوم', 5]], min_age: 12 },
  { title: 'تقليل الشاشات', icon: '📵', motivation: 'قال ﷺ: «من حسن إسلام المرء تركه ما لا يعنيه»', levels: [['أقل من ساعة', 10], ['ساعة إلى ساعتين', 5], ['أكثر من ساعتين', 1]] },
  { title: 'أذكار الصباح والمساء', icon: '🤲', motivation: 'قال تعالى: ﴿فَاذْكُرُونِي أَذْكُرْكُمْ﴾', levels: [['الصباح والمساء', 10], ['أحدهما', 5]] },
  { title: 'ترتيب الغرفة', icon: '🧹', motivation: 'قال ﷺ: «إن الله جميل يحب الجمال» رواه مسلم', levels: [['مرتبة تمامًا', 6], ['مرتبة جزئيًا', 3]] },
  { title: 'آداب الطعام', icon: '🍽️', motivation: 'قال ﷺ: «يا غلام، سمِّ الله، وكُل بيمينك، وكُل مما يليك» متفق عليه', levels: [['التزم بالآداب', 5], ['التزم ببعضها', 2]], max_age: 12 },
];

/* ---------- حسابات ---------- */
function logsFor(childId, from, to) { return S.logs.filter(l => l.child_id === childId && l.log_date >= from && l.log_date <= to); }
function sumPts(arr) { return arr.reduce((a, l) => a + l.points, 0); }
function weekPts(childId, ref = today()) { const ws = weekStart(ref); return sumPts(logsFor(childId, ws, addDays(ws, 6))); }
function lastWeekPts(childId) { const ws = addDays(weekStart(today()), -7); return sumPts(logsFor(childId, ws, addDays(ws, 6))); }
function monthPts(childId, ref = today()) { const m = monthKey(ref); return sumPts(S.logs.filter(l => l.child_id === childId && l.log_date.startsWith(m))); }
function totalPts(childId) { return S.totals[childId] || 0; }
function rankOf(p) { let r = RANKS[0]; for (const x of RANKS) if (p >= x.min) r = x; const i = RANKS.indexOf(r); return { ...r, next: RANKS[i + 1] || null }; }
function streak(childId) {
  const days = new Set(S.logs.filter(l => l.child_id === childId).map(l => l.log_date));
  let d = today(); if (!days.has(d)) d = addDays(d, -1);
  let n = 0; while (days.has(d)) { n++; d = addDays(d, -1); }
  return n;
}
function fajrTask() { return S.tasks.find(t => /الفجر/.test(t.title)); }
function fajrTopStreak(childId) {
  const ft = fajrTask(); if (!ft) return 0;
  const top = ft.levels[0]?.label;
  const days = new Set(S.logs.filter(l => l.child_id === childId && l.task_id === ft.id && l.level_label === top).map(l => l.log_date));
  let d = today(); if (!days.has(d)) d = addDays(d, -1);
  let n = 0; while (days.has(d)) { n++; d = addDays(d, -1); }
  return n;
}
function badgesOf(childId) {
  const s = streak(childId), f = fajrTopStreak(childId), t = totalPts(childId);
  return [
    { e: '🔥', name: 'سلسلة ٣ أيام', on: s >= 3 }, { e: '🔥', name: 'أسبوع متواصل', on: s >= 7 }, { e: '🏆', name: 'شهر متواصل', on: s >= 30 },
    { e: '🌅', name: 'فارس الفجر (٧ أيام)', on: f >= 7 }, { e: '💯', name: '١٠٠ نقطة', on: t >= 100 }, { e: '💎', name: '١٠٠٠ نقطة', on: t >= 1000 },
  ];
}
function tasksForChild(c) {
  const a = ageOf(c);
  return S.tasks.filter(t => t.active && (a == null || ((t.min_age == null || a >= t.min_age) && (t.max_age == null || a <= t.max_age))));
}
function periodKey(period, ref = today()) { return period === 'weekly' ? weekStart(ref) : period === 'monthly' ? monthKey(ref) : 'goal'; }
function periodPts(period, childId) { return period === 'weekly' ? weekPts(childId) : period === 'monthly' ? monthPts(childId) : totalPts(childId); }
const PERIOD_NAME = { weekly: 'أسبوعية', monthly: 'شهرية', goal: 'عند بلوغ الهدف' };

/* ---------- البيانات ---------- */
async function fetchAll(q) {
  const out = []; let from = 0; const step = 1000;
  for (;;) { const { data, error } = await q().range(from, from + step - 1); if (error) throw error; out.push(...data); if (data.length < step) break; from += step; }
  return out;
}
async function loadFamily() {
  const { data, error } = await sb.from('family_members').select('family_id, display_name, role, families(*)').eq('user_id', S.user.id).order('joined_at').limit(1);
  if (error) throw error;
  if (!data.length) { S.family = null; return; }
  S.family = data[0].families; S.me = data[0];
  await loadData();
  subscribe();
}
async function loadData() {
  const fid = S.family.id;
  const since = addDays(today(), -70);
  const [mem, kids, tasks, rewards, claims, totals, logs, fam] = await Promise.all([
    sb.from('family_members').select('user_id, display_name, role').eq('family_id', fid),
    sb.from('children').select('*').eq('family_id', fid).order('created_at'),
    sb.from('tasks').select('*').eq('family_id', fid).order('sort').order('created_at'),
    sb.from('rewards').select('*').eq('family_id', fid).order('created_at'),
    sb.from('reward_claims').select('*').eq('family_id', fid),
    sb.from('child_totals').select('*').eq('family_id', fid),
    fetchAll(() => sb.from('task_logs').select('id, child_id, task_id, log_date, level_label, points').eq('family_id', fid).gte('log_date', since).order('log_date')),
    sb.from('families').select('*').eq('id', fid).single(),
  ]);
  for (const r of [mem, kids, tasks, rewards, claims, totals, fam]) if (r.error) throw r.error;
  S.members = mem.data; S.children = kids.data.filter(c => c.active); S.tasks = tasks.data; S.rewards = rewards.data;
  S.claims = claims.data; S.logs = logs; S.family = fam.data;
  S.totals = Object.fromEntries(totals.data.map(t => [t.child_id, t.total]));
  if (!S.children.find(c => c.id === S.childId)) S.childId = S.children[0]?.id || null;
}
let reloadT;
function scheduleReload() { clearTimeout(reloadT); reloadT = setTimeout(async () => { try { await loadData(); render(); } catch (e) { console.warn(e); } }, 400); }
function subscribe() {
  if (S.channel) sb.removeChannel(S.channel);
  const fid = S.family.id;
  const ch = sb.channel('fam-' + fid);
  for (const t of ['task_logs', 'children', 'tasks', 'rewards', 'reward_claims'])
    ch.on('postgres_changes', { event: '*', schema: 'public', table: t, filter: `family_id=eq.${fid}` }, scheduleReload);
  ch.subscribe(st => { S.live = st === 'SUBSCRIBED'; const el = document.getElementById('sync'); if (el) { el.className = 'sync' + (S.live ? ' on' : ''); el.textContent = S.live ? 'متزامن' : 'غير متصل'; } });
  S.channel = ch;
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.family) scheduleReload(); });

/* ---------- العرض ---------- */
function render() {
  if (!S.user) return renderAuth();
  if (!S.family) return renderOnboard();
  const tabs = [['today', '✅', 'اليوم'], ['progress', '📈', 'التقدم'], ['tasks', '🎯', 'المهام'], ['rewards', '🎁', 'المكافآت'], ['family', '👨‍👩‍👧‍👦', 'العائلة']];
  const views = { today: viewToday, progress: viewProgress, tasks: viewTasks, rewards: viewRewards, family: viewFamily };
  $app.innerHTML = `
    <header class="top"><div class="brand"><div class="logo">ه</div><div><b>همة</b><small>${esc(S.family.name)}</small></div></div>
      <span id="sync" class="sync${S.live ? ' on' : ''}">${S.live ? 'متزامن' : 'غير متصل'}</span></header>
    <main>${views[S.tab]()}</main>
    <nav class="tabs" aria-label="التنقل"><div class="in">${tabs.map(([k, e, n]) => `<button data-tab="${k}" ${S.tab === k ? 'aria-current="page"' : ''}><span class="e" aria-hidden="true">${e}</span>${n}</button>`).join('')}</div></nav>`;
}

function kidChips() {
  return `<div class="kids" role="group" aria-label="الأبناء">${S.children.map(c => `<button class="kid" data-kid="${c.id}" aria-pressed="${c.id === S.childId}">
    <span class="av" aria-hidden="true">${esc(c.avatar)}</span><span>${esc(c.name)}<span class="pts">${fmtNum(sumPts(logsFor(c.id, S.date, S.date)))} نقطة اليوم</span></span></button>`).join('')}</div>`;
}

function viewToday() {
  if (!S.children.length) return `<div class="card empty"><div style="font-size:2.5rem">👧👦</div><h2>أضف أبناءك أولًا</h2><p>أضف كل ابن باسمه وسنة ميلاده لتظهر له المهام المناسبة لعمره.</p><button class="btn" data-act="add-child">إضافة ابن</button></div>`;
  const c = S.children.find(x => x.id === S.childId);
  const tasks = tasksForChild(c);
  const dayLogs = Object.fromEntries(logsFor(c.id, S.date, S.date).map(l => [l.task_id, l]));
  const isToday = S.date === today();
  return `${kidChips()}
    <div class="datebar"><button class="icon-btn" data-act="day" data-n="-1" aria-label="اليوم السابق">→</button>
      <div class="d">${isToday ? 'اليوم، ' : ''}${fmtDate(S.date)}</div>
      <button class="icon-btn" data-act="day" data-n="1" aria-label="اليوم التالي" ${isToday ? 'disabled' : ''}>←</button></div>
    ${tasks.length ? tasks.map(t => {
      const lg = dayLogs[t.id];
      return `<section class="card task"><div class="head"><div class="ic" aria-hidden="true">${esc(t.icon)}</div><div class="grow"><h3>${esc(t.title)}</h3>
        ${lg ? `<span class="done-tag">✓ ${fmtNum(lg.points)} نقطة</span>` : `<span class="muted small">لم يُسجَّل بعد</span>`}</div></div>
        <div class="levels">${t.levels.map((lv, i) => `<button class="lvl" data-log="${t.id}" data-i="${i}" aria-pressed="${!!lg && lg.level_label === lv.label}"><span>${esc(lv.label)}</span><b>${fmtNum(lv.points)}</b></button>`).join('')}</div></section>`;
    }).join('') : `<div class="card empty">لا توجد مهام مناسبة لعمر ${esc(c.name)}. أضف مهام من تبويب «المهام».</div>`}
    <p class="muted small center">اضغط على المستوى مرة أخرى لإلغاء التسجيل.</p>`;
}

function viewProgress() {
  if (!S.children.length) return `<div class="card empty">أضف الأبناء من تبويب «العائلة».</div>`;
  const famMonth = S.children.reduce((a, c) => a + monthPts(c.id), 0);
  const goal = S.family.family_goal_points || 500;
  const pct = Math.min(100, Math.round(famMonth / goal * 100));
  return `<section class="card hero"><div class="row between"><h2>🤝 تحدي العائلة هذا الشهر</h2><button class="btn soft" data-act="edit-goal" style="min-height:40px">تعديل</button></div>
      <p style="margin:.2em 0">إذا جمعنا معًا <b class="num">${fmtNum(goal)}</b> نقطة: <b>${esc(S.family.family_goal_title || '')}</b></p>
      <div class="bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>
      <p class="muted small" style="margin:.4em 0 0">${fmtNum(famMonth)} من ${fmtNum(goal)} (${fmtNum(pct)}٪)</p></section>
    <p class="muted small">كل ابن يُقارَن بنفسه في الأسبوع الماضي، لا بإخوته.</p>
    ${S.children.map(c => {
      const w = weekPts(c.id), lw = lastWeekPts(c.id), t = totalPts(c.id), r = rankOf(t), s = streak(c.id);
      const diff = w - lw;
      const trend = diff > 0 ? `<span class="trend up">▲ ${fmtNum(diff)} عن الأسبوع الماضي</span>` : diff < 0 ? `<span class="trend down">▼ ${fmtNum(-diff)} عن الأسبوع الماضي</span>` : `<span class="muted">مثل الأسبوع الماضي</span>`;
      const np = r.next ? Math.round((t - r.min) / (r.next.min - r.min) * 100) : 100;
      return `<section class="card"><div class="row"><span style="font-size:2rem" aria-hidden="true">${esc(c.avatar)}</span><div class="grow"><h3 style="margin:0">${esc(c.name)}</h3>
        <span class="small">${r.e} ${r.name}${r.next ? ` · باقي ${fmtNum(r.next.min - t)} نقطة إلى «${r.next.name}»` : ''}</span></div></div>
        <div class="bar"><i style="width:${np}%"></i></div>
        <div class="stat"><div><b>${fmtNum(w)}</b><span class="small muted">هذا الأسبوع</span></div><div><b>${fmtNum(s)}</b><span class="small muted">أيام متتالية</span></div><div><b>${fmtNum(t)}</b><span class="small muted">المجموع</span></div></div>
        <p class="small" style="margin:.6em 0 0">${trend}</p>
        <div class="badges">${badgesOf(c.id).map(b => `<span class="badge${b.on ? '' : ' off'}">${b.e} ${b.name}</span>`).join('')}</div>
        ${weekChart(c.id)}</section>`;
    }).join('')}`;
}
function weekChart(childId) {
  const ws = weekStart(today()); const names = ['سبت', 'أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة'];
  const vals = names.map((_, i) => sumPts(logsFor(childId, addDays(ws, i), addDays(ws, i))));
  const max = Math.max(30, ...vals);
  return `<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:4px;align-items:end;height:90px;margin-top:10px" aria-label="نقاط أيام الأسبوع">
    ${vals.map((v, i) => `<div style="display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%"><span class="small">${v ? fmtNum(v) : ''}</span><div style="width:70%;height:${Math.max(3, v / max * 60)}px;background:${v ? 'var(--pri)' : 'var(--line)'};border-radius:6px 6px 2px 2px"></div><span class="small muted" style="font-size:.7rem">${names[i]}</span></div>`).join('')}</div>`;
}

function viewTasks() {
  const act = S.tasks.filter(t => t.active), off = S.tasks.filter(t => !t.active);
  const row = t => `<div class="list-item"><span style="font-size:1.5rem" aria-hidden="true">${esc(t.icon)}</span><div class="grow"><b>${esc(t.title)}</b>
      <div class="small muted">${t.levels.map(l => `${esc(l.label)}: ${fmtNum(l.points)}`).join(' · ')}</div>
      ${t.min_age != null || t.max_age != null ? `<div class="small muted">العمر: ${t.min_age != null ? 'من ' + fmtNum(t.min_age) : ''} ${t.max_age != null ? 'إلى ' + fmtNum(t.max_age) : ''}</div>` : ''}</div>
      <button class="btn soft" data-edit-task="${t.id}">تعديل</button></div>`;
  return `<div class="row between"><h1>المهام</h1><button class="btn" data-act="new-task">＋ مهمة</button></div>
    <p class="muted small">نصيحة: ابدأ بثلاث مهام، وأضف مهمة جديدة كل أسبوعين بعد أن تستقر السابقة.</p>
    <section class="card">${act.length ? act.map(row).join('') : '<p class="muted">لا توجد مهام مفعّلة.</p>'}</section>
    <button class="btn ghost block" data-act="presets">📚 مهام مقترحة جاهزة</button>
    ${off.length ? `<h2 style="margin-top:18px">مهام موقوفة</h2><section class="card">${off.map(row).join('')}</section>` : ''}`;
}

function viewRewards() {
  return `<div class="row between"><h1>المكافآت</h1><button class="btn" data-act="new-reward">＋ مكافأة</button></div>
    <p class="muted small">التعزيز وسيلة لا غاية. اجعل الثناء والدعاء جزءًا من كل تسليم.</p>
    ${S.rewards.filter(r => r.active).map(r => {
      const pk = periodKey(r.period);
      return `<section class="card"><div class="row between"><div><h3 style="margin:0">🎁 ${esc(r.title)}</h3><span class="small muted">${PERIOD_NAME[r.period]} · الهدف ${fmtNum(r.target_points)} نقطة</span></div>
        <button class="btn soft" data-edit-reward="${r.id}">تعديل</button></div>
        ${S.children.map(c => {
          const p = periodPts(r.period, c.id), pct = Math.min(100, Math.round(p / r.target_points * 100));
          const claimed = S.claims.find(x => x.reward_id === r.id && x.child_id === c.id && x.period_key === pk);
          return `<div class="list-item"><span aria-hidden="true">${esc(c.avatar)}</span><div class="grow"><div class="row between"><b>${esc(c.name)}</b><span class="small">${fmtNum(p)} / ${fmtNum(r.target_points)}</span></div><div class="bar"><i style="width:${pct}%"></i></div></div>
            ${claimed ? `<span class="done-tag">✓ سُلّمت</span>` : pct >= 100 ? `<button class="btn" data-claim="${r.id}" data-child="${c.id}">تسليم</button>` : ''}</div>`;
        }).join('')}</section>`;
    }).join('') || '<div class="card empty">لا توجد مكافآت بعد.</div>'}`;
}

function viewFamily() {
  return `<h1>العائلة</h1>
    <section class="card"><div class="row between"><h2>الأبناء</h2><button class="btn" data-act="add-child">＋ ابن</button></div>
      ${S.children.map(c => `<div class="list-item"><span style="font-size:1.6rem" aria-hidden="true">${esc(c.avatar)}</span><div class="grow"><b>${esc(c.name)}</b><div class="small muted">${ageOf(c) != null ? 'العمر ' + fmtNum(ageOf(c)) + ' سنة' : ''}</div></div><button class="btn soft" data-edit-child="${c.id}">تعديل</button></div>`).join('') || '<p class="muted">لم تُضف أبناء بعد.</p>'}</section>
    <section class="card"><h2>ربط جهاز أم الأبناء</h2><p class="small">تنشئ أم الأبناء حسابها في التطبيق، ثم تختار «الانضمام لعائلة» وتكتب هذا الرمز. بعدها يظهر كل ما يسجّله أحدكما على جهاز الآخر فورًا.</p>
      <div class="code">${esc(S.family.invite_code)}</div>
      <div class="row" style="margin-top:10px"><button class="btn grow" data-act="share-code">مشاركة الرمز</button>${S.me?.role === 'owner' ? `<button class="btn ghost" data-act="new-code">رمز جديد</button>` : ''}</div>
      <h3 style="margin-top:14px">الوالدان المرتبطان</h3>${S.members.map(m => `<div class="list-item">👤 <b class="grow">${esc(m.display_name)}</b><span class="small muted">${m.role === 'owner' ? 'منشئ العائلة' : 'مرتبط'}</span></div>`).join('')}</section>
    <section class="card"><h2>إعدادات</h2><button class="btn soft block" data-act="rename-family">تغيير اسم العائلة</button>
      <p class="small muted">الحساب: <span class="num">${esc(S.user.email)}</span></p><button class="btn danger block" data-act="logout">تسجيل الخروج</button></section>`;
}

function renderAuth(mode = renderAuth.mode || 'login') {
  renderAuth.mode = mode;
  $app.innerHTML = `<div class="auth"><div class="center"><div class="brand" style="justify-content:center"><div class="logo" style="width:64px;height:64px;font-size:2rem">ه</div></div>
      <h1 style="margin-top:12px">همة</h1><p class="muted">تحديات ونقاط تربوية للأبناء، يتابعها الوالدان معًا</p></div>
    <div class="card"><div class="seg" role="group"><button data-mode="login" aria-pressed="${mode === 'login'}">تسجيل الدخول</button><button data-mode="signup" aria-pressed="${mode === 'signup'}">حساب جديد</button></div>
      <form id="authForm"><label class="f" for="em">البريد الإلكتروني</label><input class="i num" id="em" type="email" autocomplete="email" required dir="ltr">
        <label class="f" for="pw">كلمة المرور</label><input class="i" id="pw" type="password" minlength="6" autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}" required dir="ltr">
        <button class="btn block" style="margin-top:14px" type="submit">${mode === 'login' ? 'دخول' : 'إنشاء الحساب'}</button></form>
      ${mode === 'login' ? `<button class="btn ghost block" style="margin-top:8px" data-act="forgot">نسيت كلمة المرور</button>` : ''}</div></div>`;
}

function renderOnboard() {
  $app.innerHTML = `<div class="auth"><h1>أهلًا بك في همة 🌱</h1><p class="muted">ابدأ عائلة جديدة، أو انضم لعائلة أنشأها الطرف الآخر.</p>
    <form class="card" id="createFam"><h2>عائلة جديدة</h2><label class="f" for="fn">اسم العائلة</label><input class="i" id="fn" placeholder="مثال: أسرة أبي سارة" required>
      <label class="f" for="dn1">اسمك كما يظهر</label><input class="i" id="dn1" placeholder="مثال: أبو سارة" required>
      <button class="btn block" style="margin-top:12px">إنشاء العائلة</button></form>
    <form class="card" id="joinFam"><h2>الانضمام لعائلة</h2><label class="f" for="jc">رمز العائلة</label><input class="i num" id="jc" maxlength="6" placeholder="ABC123" required style="text-transform:uppercase;letter-spacing:.2em;text-align:center">
      <label class="f" for="dn2">اسمك كما يظهر</label><input class="i" id="dn2" placeholder="مثال: أم سارة" required>
      <button class="btn ghost block" style="margin-top:12px">انضمام</button></form>
    <button class="btn danger block" data-act="logout">تسجيل الخروج</button></div>`;
}

/* ---------- نماذج ---------- */
function childForm(c = {}) {
  const av = c.avatar || AVATARS[S.children.length % AVATARS.length];
  openModal(`<h2>${c.id ? 'تعديل' : 'إضافة'} ابن</h2><form id="childForm" data-id="${c.id || ''}">
    <label class="f" for="cn">الاسم</label><input class="i" id="cn" value="${esc(c.name || '')}" required>
    <label class="f" for="cy">سنة الميلاد (لتناسب المهام عمره)</label><input class="i num" id="cy" type="number" inputmode="numeric" min="1990" max="${new Date().getFullYear()}" value="${c.birth_year || ''}">
    <label class="f">الرمز</label><div class="emojis" id="avs">${AVATARS.map(a => `<button type="button" data-av="${a}" aria-pressed="${a === av}">${a}</button>`).join('')}</div>
    <div class="row" style="margin-top:16px"><button class="btn grow">حفظ</button><button type="button" class="btn ghost" data-act="close">إلغاء</button></div>
    ${c.id ? `<button type="button" class="btn danger block" style="margin-top:10px" data-act="archive-child">إخفاء هذا الابن</button>` : ''}</form>`);
}
function taskForm(t = {}) {
  const lv = t.levels || [{ label: 'أنجز المهمة', points: 10 }, { label: 'أنجز جزءًا منها', points: 4 }];
  openModal(`<h2>${t.id ? 'تعديل' : 'إضافة'} مهمة</h2><form id="taskForm" data-id="${t.id || ''}">
    <label class="f" for="tt">اسم المهمة</label><input class="i" id="tt" value="${esc(t.title || '')}" required>
    <label class="f">الرمز</label><div class="emojis" id="tis">${TASK_ICONS.map(a => `<button type="button" data-ic="${a}" aria-pressed="${a === (t.icon || '⭐')}">${a}</button>`).join('')}</div>
    <label class="f" for="tm">آية أو حديث يظهر عند الإنجاز</label><textarea class="i" id="tm">${esc(t.motivation || '')}</textarea>
    <label class="f">المستويات والنقاط (الأعلى أولًا، ولا تجعل أي مستوى صفرًا)</label><div id="lvls">${lv.map(levelRow).join('')}</div>
    <button type="button" class="btn soft" data-act="add-level">＋ مستوى</button>
    <div class="row"><div class="grow"><label class="f" for="ta1">من عمر</label><input class="i num" id="ta1" type="number" min="3" max="25" value="${t.min_age ?? ''}"></div>
      <div class="grow"><label class="f" for="ta2">إلى عمر</label><input class="i num" id="ta2" type="number" min="3" max="25" value="${t.max_age ?? ''}"></div></div>
    <label class="row" style="margin-top:12px;min-height:44px"><input type="checkbox" id="tac" ${t.active !== false ? 'checked' : ''} style="width:24px;height:24px"> المهمة مفعّلة</label>
    <div class="row" style="margin-top:14px"><button class="btn grow">حفظ</button><button type="button" class="btn ghost" data-act="close">إلغاء</button></div>
    ${t.id ? `<button type="button" class="btn danger block" style="margin-top:10px" data-act="delete-task">حذف المهمة وسجلّها</button>` : ''}</form>`);
}
function levelRow(l = { label: '', points: 5 }) {
  return `<div class="lvl-edit"><input class="i" name="ll" value="${esc(l.label)}" placeholder="وصف المستوى" required aria-label="وصف المستوى"><input class="i num" name="lp" type="number" min="1" max="100" value="${l.points}" required aria-label="النقاط"><button type="button" class="icon-btn" data-act="rm-level" aria-label="حذف المستوى">✕</button></div>`;
}
function rewardForm(r = {}) {
  openModal(`<h2>${r.id ? 'تعديل' : 'إضافة'} مكافأة</h2><form id="rewardForm" data-id="${r.id || ''}">
    <label class="f" for="rt">المكافأة</label><input class="i" id="rt" value="${esc(r.title || '')}" placeholder="مثال: نزهة مع الوالد" required>
    <label class="f" for="rp">نوعها</label><select class="i" id="rp">${Object.entries(PERIOD_NAME).map(([k, v]) => `<option value="${k}" ${r.period === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
    <label class="f" for="rg">النقاط المطلوبة</label><input class="i num" id="rg" type="number" min="1" value="${r.target_points || 150}" required>
    <div class="row" style="margin-top:14px"><button class="btn grow">حفظ</button><button type="button" class="btn ghost" data-act="close">إلغاء</button></div>
    ${r.id ? `<button type="button" class="btn danger block" style="margin-top:10px" data-act="archive-reward">إيقاف المكافأة</button>` : ''}</form>`);
}
function presetsSheet() {
  const have = new Set(S.tasks.map(t => t.title));
  openModal(`<h2>مهام مقترحة</h2><p class="muted small">أضفها تدريجيًا، مهمة كل أسبوعين.</p>
    ${PRESETS.map((p, i) => `<div class="list-item"><span style="font-size:1.5rem" aria-hidden="true">${p.icon}</span><div class="grow"><b>${p.title}</b><div class="small muted">${p.levels.map(l => `${l[0]}: ${fmtNum(l[1])}`).join(' · ')}${p.min_age ? ` · من عمر ${fmtNum(p.min_age)}` : ''}${p.max_age ? ` · حتى عمر ${fmtNum(p.max_age)}` : ''}</div></div>
      ${have.has(p.title) ? '<span class="done-tag">✓ مضافة</span>' : `<button class="btn soft" data-preset="${i}">إضافة</button>`}</div>`).join('')}
    <button class="btn ghost block" style="margin-top:12px" data-act="close">إغلاق</button>`);
}

/* ---------- الأحداث ---------- */
async function guard(fn) { try { await fn(); } catch (e) { console.error(e); toast(errMsg(e), 4500); } }

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.tab) { S.tab = d.tab; render(); scrollTo(0, 0); return; }
  if (d.mode) return renderAuth(d.mode);
  if (d.kid) { S.childId = d.kid; render(); return; }
  if (d.log) return guard(() => recordLog(d.log, +d.i, b));
  if (d.av) { b.parentElement.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); return; }
  if (d.ic) { b.parentElement.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); return; }
  if (d.editChild) return childForm(S.children.find(c => c.id === d.editChild));
  if (d.editTask) return taskForm(S.tasks.find(t => t.id === d.editTask));
  if (d.editReward) return rewardForm(S.rewards.find(r => r.id === d.editReward));
  if (d.preset) return guard(() => addPreset(PRESETS[+d.preset]));
  if (d.claim) return guard(() => claimReward(d.claim, d.child));
  const a = d.act; if (!a) return;
  const acts = {
    close: closeModal,
    day: () => { const n = addDays(S.date, +d.n); if (n <= today()) { S.date = n; render(); } },
    'add-child': () => childForm(), 'new-task': () => taskForm(), 'new-reward': () => rewardForm(), presets: presetsSheet,
    'add-level': () => document.getElementById('lvls').insertAdjacentHTML('beforeend', levelRow()),
    'rm-level': () => { if (document.querySelectorAll('.lvl-edit').length > 1) b.parentElement.remove(); },
    'archive-child': () => guard(async () => { const id = b.form.dataset.id; if (!confirm('إخفاء هذا الابن من القوائم؟ تبقى نقاطه محفوظة.')) return; await q(sb.from('children').update({ active: false }).eq('id', id)); closeModal(); await refresh(); }),
    'delete-task': () => guard(async () => { if (!confirm('حذف المهمة وكل نقاطها المسجلة؟ يمكنك بدلًا من ذلك إيقافها.')) return; await q(sb.from('tasks').delete().eq('id', b.form.dataset.id)); closeModal(); await refresh(); }),
    'archive-reward': () => guard(async () => { await q(sb.from('rewards').update({ active: false }).eq('id', b.form.dataset.id)); closeModal(); await refresh(); }),
    'edit-goal': editGoal, 'rename-family': renameFamily,
    'share-code': shareCode, 'new-code': () => guard(async () => { if (!confirm('إنشاء رمز جديد؟ الرمز القديم يتوقف، ومن ارتبط سابقًا يبقى مرتبطًا.')) return; const { error } = await sb.rpc('regenerate_invite_code', { p_family: S.family.id }); if (error) throw error; await refresh(); }),
    logout: () => guard(async () => { if (S.channel) sb.removeChannel(S.channel); await sb.auth.signOut(); }),
    forgot: () => guard(async () => { const em = document.getElementById('em').value.trim(); if (!em) return toast('اكتب بريدك أولًا'); const { error } = await sb.auth.resetPasswordForEmail(em, { redirectTo: location.origin + location.pathname }); if (error) throw error; toast('أرسلنا رابط استعادة كلمة المرور إلى بريدك'); }),
  };
  acts[a] && acts[a]();
});

async function q(p) { const { data, error } = await p; if (error) throw error; return data; }
async function refresh() { await loadData(); render(); }

async function recordLog(taskId, i, btn) {
  const t = S.tasks.find(x => x.id === taskId), lv = t.levels[i], c = S.childId;
  const ex = S.logs.find(l => l.child_id === c && l.task_id === taskId && l.log_date === S.date);
  btn.disabled = true;
  if (ex && ex.level_label === lv.label) {
    await q(sb.from('task_logs').delete().eq('id', ex.id));
    S.logs = S.logs.filter(l => l !== ex); S.totals[c] = (S.totals[c] || 0) - ex.points;
    toast('أُلغي التسجيل');
  } else {
    const row = { family_id: S.family.id, child_id: c, task_id: taskId, log_date: S.date, level_label: lv.label, points: lv.points, recorded_by: S.user.id };
    const data = await q(sb.from('task_logs').upsert(row, { onConflict: 'child_id,task_id,log_date' }).select('id, child_id, task_id, log_date, level_label, points').single());
    S.totals[c] = (S.totals[c] || 0) - (ex ? ex.points : 0) + lv.points;
    S.logs = S.logs.filter(l => l !== ex).concat(data);
    const kid = S.children.find(k => k.id === c);
    toast(`أحسنت يا ${kid.name}! أُضيفت ${fmtNum(lv.points)} نقطة${t.motivation ? '\n' + t.motivation : ''}`, 5000);
  }
  render();
}

async function addPreset(p) {
  await q(sb.from('tasks').insert({ family_id: S.family.id, title: p.title, icon: p.icon, motivation: p.motivation, levels: p.levels.map(([label, points]) => ({ label, points })), min_age: p.min_age ?? null, max_age: p.max_age ?? null, sort: S.tasks.length + 1 }));
  await loadData(); render(); presetsSheet(); toast('أُضيفت المهمة');
}
async function claimReward(rid, cid) {
  const r = S.rewards.find(x => x.id === rid), c = S.children.find(x => x.id === cid);
  if (!confirm(`تسليم «${r.title}» إلى ${c.name}؟`)) return;
  await q(sb.from('reward_claims').insert({ family_id: S.family.id, reward_id: rid, child_id: cid, period_key: periodKey(r.period), claimed_by: S.user.id }));
  await refresh(); toast(`بارك الله فيك يا ${c.name} 🎉`);
}
function editGoal() {
  openModal(`<h2>تحدي العائلة الشهري</h2><form id="goalForm"><label class="f" for="gt">الجائزة المشتركة</label><input class="i" id="gt" value="${esc(S.family.family_goal_title || '')}" required>
    <label class="f" for="gp">مجموع نقاط الأبناء المطلوب في الشهر</label><input class="i num" id="gp" type="number" min="10" value="${S.family.family_goal_points || 500}" required>
    <div class="row" style="margin-top:14px"><button class="btn grow">حفظ</button><button type="button" class="btn ghost" data-act="close">إلغاء</button></div></form>`);
}
function renameFamily() {
  openModal(`<h2>اسم العائلة</h2><form id="famNameForm"><input class="i" id="fnn" value="${esc(S.family.name)}" required aria-label="اسم العائلة">
    <div class="row" style="margin-top:14px"><button class="btn grow">حفظ</button><button type="button" class="btn ghost" data-act="close">إلغاء</button></div></form>`);
}
async function shareCode() {
  const text = `انضم إلى عائلتنا في تطبيق همة.\nالرابط: ${location.origin + location.pathname}\nرمز العائلة: ${S.family.invite_code}`;
  if (navigator.share) { try { await navigator.share({ title: 'همة', text }); } catch (_) {} }
  else { await navigator.clipboard.writeText(text); toast('نُسخ الرمز والرابط'); }
}

document.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target, v = id => document.getElementById(id).value.trim();
  const btn = f.querySelector('button:not([type=button])'); if (btn) btn.disabled = true;
  guard(async () => {
    try {
      if (f.id === 'authForm') {
        const email = v('em'), password = document.getElementById('pw').value;
        if (renderAuth.mode === 'signup') {
          const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } });
          if (error) throw error;
          if (!data.session) { toast('أرسلنا رسالة تأكيد إلى بريدك. افتحها ثم سجّل الدخول.', 7000); renderAuth('login'); }
        } else {
          const { error } = await sb.auth.signInWithPassword({ email, password }); if (error) throw error;
        }
      } else if (f.id === 'createFam') {
        const { error } = await sb.rpc('create_family', { p_name: v('fn'), p_display_name: v('dn1') }); if (error) throw error;
        await loadFamily(); S.tab = 'family'; render(); toast('أُنشئت العائلة. أضف أبناءك الآن.');
      } else if (f.id === 'joinFam') {
        const { error } = await sb.rpc('join_family', { p_code: v('jc'), p_display_name: v('dn2') }); if (error) throw error;
        await loadFamily(); render(); toast('تم الربط بالعائلة ✓');
      } else if (f.id === 'childForm') {
        const av = f.querySelector('[data-av][aria-pressed=true]')?.dataset.av || '🌟';
        const row = { name: v('cn'), birth_year: v('cy') ? +v('cy') : null, avatar: av };
        if (f.dataset.id) await q(sb.from('children').update(row).eq('id', f.dataset.id));
        else { const d = await q(sb.from('children').insert({ ...row, family_id: S.family.id }).select().single()); S.childId = S.childId || d.id; }
        closeModal(); await refresh();
      } else if (f.id === 'taskForm') {
        const levels = [...f.querySelectorAll('.lvl-edit')].map(r => ({ label: r.querySelector('[name=ll]').value.trim(), points: Math.max(1, +r.querySelector('[name=lp]').value || 1) })).filter(l => l.label);
        const row = { title: v('tt'), icon: f.querySelector('[data-ic][aria-pressed=true]')?.dataset.ic || '⭐', motivation: v('tm') || null, levels,
          min_age: v('ta1') ? +v('ta1') : null, max_age: v('ta2') ? +v('ta2') : null, active: document.getElementById('tac').checked };
        if (f.dataset.id) await q(sb.from('tasks').update(row).eq('id', f.dataset.id));
        else await q(sb.from('tasks').insert({ ...row, family_id: S.family.id, sort: S.tasks.length + 1 }));
        closeModal(); await refresh();
      } else if (f.id === 'rewardForm') {
        const row = { title: v('rt'), period: v('rp'), target_points: Math.max(1, +v('rg')) };
        if (f.dataset.id) await q(sb.from('rewards').update(row).eq('id', f.dataset.id));
        else await q(sb.from('rewards').insert({ ...row, family_id: S.family.id }));
        closeModal(); await refresh();
      } else if (f.id === 'goalForm') {
        await q(sb.from('families').update({ family_goal_title: v('gt'), family_goal_points: Math.max(10, +v('gp')) }).eq('id', S.family.id));
        closeModal(); await refresh();
      } else if (f.id === 'famNameForm') {
        await q(sb.from('families').update({ name: v('fnn') }).eq('id', S.family.id));
        closeModal(); await refresh();
      }
    } finally { if (btn && btn.isConnected) btn.disabled = false; }
  });
});

/* ---------- بدء التشغيل ---------- */
async function onSession(session) {
  S.user = session?.user || null;
  if (!S.user) { S.family = null; if (S.channel) { sb.removeChannel(S.channel); S.channel = null; } return render(); }
  $app.innerHTML = '<div class="empty">جارٍ التحميل…</div>';
  await guard(loadFamily); render();
}
sb.auth.onAuthStateChange((ev, session) => {
  if (ev === 'PASSWORD_RECOVERY') {
    setTimeout(async () => { const p = prompt('اكتب كلمة المرور الجديدة (٦ أحرف على الأقل)'); if (p) guard(async () => { const { error } = await sb.auth.updateUser({ password: p }); if (error) throw error; toast('تم تغيير كلمة المرور'); }); }, 300);
  }
  if (ev === 'INITIAL_SESSION' || ev === 'SIGNED_IN' || ev === 'SIGNED_OUT') {
    if (ev === 'SIGNED_IN' && S.user && session && S.user.id === session.user.id) return; // تحديث رمز فقط
    setTimeout(() => onSession(session), 0);
  }
});
setInterval(() => { if (S.family && S.date !== today() && S.date === addDays(today(), -1) && !document.hidden) { /* يبقى على اليوم الذي اختاره المستخدم */ } }, 60000);
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
})();
