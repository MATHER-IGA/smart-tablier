// Smart Tablier v0.3 — وزرة تلميذ للدراسة فقط
// الكم الأيمن  /s/ : دروس التلميذ
// الكم الأيسر  /a/ : مساعد الدراسة (ذكاء اصطناعي)
// بطاقة التلميذ /c/ : خاصة بالتلميذ فقط (رمز سري)
// تشغيل: node server.js   (Node 18+، بدون مكتبات)
const http = require('http'), crypto = require('crypto'), fs = require('fs'), path = require('path');
const PORT = process.env.PORT || 3000;
const ADMIN_PASS = process.env.ADMIN_PASS || 'admin123';
const SECRET = process.env.SECRET || 'change-this-secret';
const SCHOOL = process.env.SCHOOL || 'ثانوية أبي الخير - بركان';
const API_KEY = process.env.ANTHROPIC_API_KEY;                      // اختياري: يفعّل مساعد الدراسة
const MODEL = process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';
const DAILY_Q = +process.env.DAILY_QUESTIONS || 20;                 // حد أسئلة التلميذ يومياً
const DB_FILE = path.join(__dirname, 'data.json');

let db = fs.existsSync(DB_FILE) ? JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) : {};
db.students = db.students || {}; db.lessons = db.lessons || [];
const save = () => fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 1));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mac = s => crypto.createHmac('sha256', SECRET).update(s).digest('base64url');
const same = (a, b) => { a = Buffer.from(String(a)); b = Buffer.from(String(b)); return a.length === b.length && crypto.timingSafeEqual(a, b); };
const rid = () => crypto.randomBytes(4).toString('hex');
const today = () => new Date().toISOString().slice(0, 10);

// ---- الشرائح الموقّعة: النوع (s/a/c) + المعرّف + توقيع. شريحة لا تفتح مسار شريحة أخرى.
const tokenOf = (id, k) => id + '.' + mac(k + ':' + id).slice(0, 16);
const studentOf = (t, k) => {
  const [id, sig] = String(t).split('.'); const s = db.students[id];
  return s && sig && same(sig, mac(k + ':' + id).slice(0, 16)) ? s : null;
};
const mkPin = pin => { const salt = crypto.randomBytes(8).toString('hex'); return { salt, hash: crypto.scryptSync(pin, salt, 32).toString('hex') }; };
const pinOk = (s, pin) => same(crypto.scryptSync(String(pin), s.pin.salt, 32).toString('hex'), s.pin.hash);

// ---- جلسة المدير + حماية من التخمين
const cookie = () => { const e = Date.now() + 8 * 3600e3; return `admin.${e}.${mac('admin' + e)}`; };
const isAdmin = req => { const m = /(?:^|; )S=([^;]+)/.exec(req.headers.cookie || ''); if (!m) return false; const [r, e, g] = m[1].split('.'); return r === 'admin' && g && Date.now() < +e && same(g, mac(r + e)); };
const fails = {};
const locked = k => fails[k] && fails[k].n >= 5 && Date.now() < fails[k].t;
const fail = k => { const f = fails[k] = fails[k] || { n: 0 }; f.n++; f.t = Date.now() + 600e3; };

// ---- الواجهة (نفس هوية الصفحة الأصلية: أسود وذهبي)
const CSS = `:root{--bg:#0d0d0d;--card:#181818;--gold:#d4af37;--mut:#a0a0a0}
*{box-sizing:border-box;margin:0;padding:0;font-family:system-ui,-apple-system,sans-serif}
body{background:var(--bg);color:#fff;display:flex;justify-content:center;padding:16px;min-height:100vh}
.card{background:var(--card);border:1px solid var(--gold);border-radius:20px;width:100%;max-width:440px;padding:24px;height:fit-content;box-shadow:0 10px 30px rgba(212,175,55,.15)}
.card.wide{max-width:900px}h1{font-size:22px;text-align:center}h2{font-size:16px;margin:16px 0 8px;color:var(--gold)}
.sub{color:var(--mut);font-size:13px;text-align:center;margin:4px 0 16px}
.badge{display:block;width:fit-content;margin:0 auto 8px;background:rgba(212,175,55,.15);color:var(--gold);padding:4px 12px;border-radius:20px;font-size:12px;font-weight:bold}
.badge.bad{background:rgba(200,16,46,.2);color:#ff6b81}
.row{background:#222;padding:12px 16px;border-radius:12px;display:flex;justify-content:space-between;margin-bottom:10px;font-size:14px}.row span:first-child{color:var(--mut)}
input,select,textarea,button,.btn{width:100%;padding:13px;border-radius:12px;border:1px solid #333;background:#222;color:#fff;font-size:15px;margin-bottom:10px;display:block;text-align:center;text-decoration:none}
textarea{text-align:right;min-height:90px}button,.btn{font-weight:bold;cursor:pointer;border:0}.gold{background:var(--gold);color:#000}
input:focus,select:focus,textarea:focus,button:focus-visible,.btn:focus-visible{outline:2px solid var(--gold)}
table{width:100%;border-collapse:collapse;font-size:13px}td,th{padding:8px;border-bottom:1px solid #2a2a2a;text-align:right;vertical-align:top}
.err{color:#ff6b81;text-align:center;margin-bottom:10px}.ok{color:#4ade80;text-align:center;margin-bottom:10px}
.tx{display:flex;justify-content:space-between;font-size:13px;padding:6px 0;border-bottom:1px solid #2a2a2a}.foot{text-align:center;margin-top:18px;font-size:11px;color:var(--mut)}
a{color:var(--gold)}.pin{font-size:24px;letter-spacing:4px;text-align:center;color:var(--gold)}
.les{display:block;background:#222;padding:12px 16px;border-radius:12px;margin-bottom:8px;color:#fff;text-decoration:none}.les small{color:var(--mut);display:block;margin-top:2px}
.msg{padding:10px 12px;border-radius:12px;margin:8px 0;font-size:14px;white-space:pre-wrap;line-height:1.6}.me{background:#2a2a2a}.bot{background:#1f1a0d;border:1px solid rgba(212,175,55,.4)}
.txt{white-space:pre-wrap;line-height:1.8;font-size:15px;background:#222;padding:14px;border-radius:12px;margin:10px 0}`;
const page = (t, b, wide) => `<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(t)}</title><style>${CSS}</style></head><body><div class="card${wide ? ' wide' : ''}">${b}</div></body></html>`;
const head = (b, sub) => `<span class="badge${b.bad ? ' bad' : ''}">${b.t}</span><h1>SMART TABLIER</h1><p class="sub">${sub}</p>`;
const foot = '<div class="foot">Powered by MATHER-IGA</div>';
const readBody = req => new Promise(r => { let d = ''; req.on('data', c => { d += c; if (d.length > 2e5) req.destroy(); }); req.on('end', () => r(d)); });

// ---- مساعد الدراسة (Claude API): يوجّه ولا يحلّ التمرين مكان التلميذ
async function askAssistant(s, q, lesson) {
  const system = `أنت مساعد دراسة لتلميذ مغربي في قسم ${s.cls}. أجب بالعربية البسيطة، أو بالدارجة إن كتب بها. اشرح بخطوات قصيرة وأمثلة، ولا تعطِ حل التمرين جاهزاً بل وجّه التلميذ ليصل إليه بنفسه. التزم بالدراسة فقط، وإن خرج السؤال عنها فأعده بلطف إلى الدرس.` +
    (lesson ? `\n\nنص الدرس الحالي (${lesson.title}):\n${lesson.text.slice(0, 6000)}` : '');
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': API_KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: MODEL, max_tokens: 600, system, messages: [{ role: 'user', content: q.slice(0, 500) }] })
  });
  const j = await r.json();
  const a = (j.content || []).map(c => c.text || '').join('').trim();
  if (!a) throw new Error(JSON.stringify(j).slice(0, 200));
  return a;
}

http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x'), p = u.pathname, admin = isAdmin(req);
  const base = process.env.BASE_URL || 'http://' + req.headers.host;
  let f = {};
  if (req.method === 'POST') {
    const raw = await readBody(req);
    if ((req.headers['content-type'] || '').includes('json')) { try { f = JSON.parse(raw); } catch { } } else f = Object.fromEntries(new URLSearchParams(raw));
  }
  const html = (b, code = 200, h = {}) => { res.writeHead(code, { 'content-type': 'text/html; charset=utf-8', 'x-frame-options': 'DENY', 'cache-control': 'no-store', ...h }); res.end(b); };
  const json = (o, code = 200) => { res.writeHead(code, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }); res.end(JSON.stringify(o)); };
  const go = (l, h = {}) => { res.writeHead(303, { location: l, ...h }); res.end(); };
  const invalid = () => html(page('غير صالحة', head({ t: 'شريحة غير صالحة ✗', bad: 1 }, 'التوقيع غير صحيح، قد تكون الشريحة مزوّرة') + foot), 404);
  const first = s => esc(s.name.split(' ')[0]);
  const pinForm = (s, err) => page('بطاقة التلميذ', head({ t: 'بطاقة التلميذ' }, first(s)) + (err ? `<p class="err">${err}</p>` : '') +
    '<form method="post"><input name="pin" type="password" inputmode="numeric" maxlength="4" placeholder="رمزك السري (4 أرقام)" required autofocus><button class="gold">دخول</button></form>' + foot);
  let m;
  try {
    if (p === '/') return html(page('Smart Tablier', head({ t: 'وزرة التلميذ للدراسة' }, esc(SCHOOL)) + '<a class="btn gold" href="/login">إدارة المدرسة</a>' + foot));

    if (p === '/login') {
      if (req.method === 'POST') {
        const k = 'login' + req.socket.remoteAddress;
        if (locked(k)) return html(page('خطأ', '<p class="err">محاولات كثيرة. انتظر 10 دقائق.</p>'), 429);
        if (!same(mac(f.pw || ''), mac(ADMIN_PASS))) { fail(k); return html(page('دخول', '<p class="err">كلمة السر غير صحيحة</p><a class="btn" href="/login">رجوع</a>'), 401); }
        return go('/admin', { 'set-cookie': `S=${cookie()}; HttpOnly; Path=/; Max-Age=28800; SameSite=Lax` });
      }
      return html(page('دخول', head({ t: 'الإدارة' }, 'أدخل كلمة السر') + '<form method="post"><input type="password" name="pw" placeholder="كلمة السر" required autofocus><button class="gold">دخول</button></form>' + foot));
    }
    if (p === '/logout') return go('/', { 'set-cookie': 'S=; Path=/; Max-Age=0' });

    // ================= الكم الأيمن: الدروس =================
    if ((m = /^\/s\/([^/]+)$/.exec(p))) {
      const t = decodeURIComponent(m[1]), s = studentOf(t, 's'); if (!s) return invalid();
      const L = db.lessons.find(x => x.id === u.searchParams.get('l') && x.cls === s.cls), me = `/s/${encodeURIComponent(t)}`;
      if (L) {
        s.log.push({ t: Date.now(), l: L.title, s: L.subject }); s.log = s.log.slice(-300); save();
        return html(page(L.title, head({ t: esc(L.subject) || 'درس' }, esc(L.title)) + `<div class="txt">${esc(L.text)}</div>` +
          (L.url ? `<a class="btn" href="${esc(L.url)}" target="_blank" rel="noopener">فتح المصدر</a>` : '') +
          `<a class="btn gold" href="/a/${encodeURIComponent(tokenOf(s.id, 'a'))}?l=${L.id}">🤖 اسأل مساعد الدراسة عن هذا الدرس</a><a class="btn" href="${me}">كل الدروس</a>` + foot));
      }
      const list = db.lessons.filter(x => x.cls === s.cls).map(x => `<a class="les" href="${me}?l=${x.id}">${esc(x.title)}<small>${esc(x.subject)}</small></a>`).join('') || '<p class="sub">لا توجد دروس لقسمك بعد</p>';
      return html(page('دروسي', head({ t: 'دروسي ✓' }, first(s) + ' • ' + esc(s.cls)) + list + foot));
    }

    // ================= الكم الأيسر: مساعد الدراسة =================
    if ((m = /^\/a\/([^/]+)\/ask$/.exec(p)) && req.method === 'POST') {
      const s = studentOf(decodeURIComponent(m[1]), 'a'); if (!s) return json({ e: 'شريحة غير صالحة' }, 404);
      if (!API_KEY) return json({ e: 'المساعد غير مفعّل بعد (يلزم ANTHROPIC_API_KEY في الخادم).' });
      const q = String(f.q || '').trim(); if (!q) return json({ e: 'اكتب سؤالك' }, 400);
      s.ask = s.ask && s.ask.d === today() ? s.ask : { d: today(), n: 0 };
      if (s.ask.n >= DAILY_Q) return json({ e: `وصلت حدّ ${DAILY_Q} سؤالاً اليوم. أكمل غداً.` });
      s.ask.n++; save();
      const lesson = db.lessons.find(x => x.id === f.l && x.cls === s.cls);
      try { return json({ a: await askAssistant(s, q, lesson) }); } catch (e) { console.error(e.message); return json({ e: 'تعذّر الوصول إلى المساعد الآن.' }, 502); }
    }
    if ((m = /^\/a\/([^/]+)$/.exec(p))) {
      const t = decodeURIComponent(m[1]), s = studentOf(t, 'a'); if (!s) return invalid();
      const sel = u.searchParams.get('l') || '';
      const opts = db.lessons.filter(x => x.cls === s.cls).map(x => `<option value="${x.id}"${x.id === sel ? ' selected' : ''}>${esc(x.subject)} - ${esc(x.title)}</option>`).join('');
      return html(page('مساعد الدراسة', head({ t: 'مساعد الدراسة ✓' }, first(s) + ' • ' + esc(s.cls)) +
        `<select id="l"><option value="">سؤال عام (بدون درس محدد)</option>${opts}</select><div id="log"></div>
        <form id="qf"><input id="q" placeholder="اكتب سؤالك" required autofocus><button class="gold">إرسال</button></form>
        <script>const log=document.getElementById('log'),q=document.getElementById('q'),l=document.getElementById('l');
        document.getElementById('qf').onsubmit=async e=>{e.preventDefault();const v=q.value;q.value='';
        log.insertAdjacentHTML('beforeend','<div class="msg me"></div><div class="msg bot">...</div>');const b=log.lastChild;log.children[log.children.length-2].textContent=v;
        try{const r=await fetch(location.pathname+'/ask',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({q:v,l:l.value})});const j=await r.json();b.textContent=j.a||j.e}catch{b.textContent='تعذّر الاتصال'}};</script>` + foot));
    }

    // ================= بطاقة التلميذ: خاصة به فقط =================
    if ((m = /^\/c\/([^/]+)$/.exec(p))) {
      const t = decodeURIComponent(m[1]), s = studentOf(t, 'c'); if (!s) return invalid();
      if (req.method !== 'POST') return html(pinForm(s));
      const k = 'pc' + s.id;
      if (locked(k)) return html(pinForm(s, 'محاولات كثيرة. انتظر 10 دقائق.'), 429);
      if (!pinOk(s, f.pin || '')) { fail(k); return html(pinForm(s, 'الرمز غير صحيح'), 401); }
      delete fails[k];
      const qs = s.ask && s.ask.d === today() ? s.ask.n : 0;
      const bySub = {}; s.log.forEach(x => { bySub[x.s || 'أخرى'] = (bySub[x.s || 'أخرى'] || 0) + 1; });
      const subs = Object.entries(bySub).map(([k2, n]) => `<div class="row"><span>${esc(k2)}</span><b>${n}</b></div>`).join('');
      const rec = s.log.slice(-5).reverse().map(x => `<div class="tx"><span>${esc(x.l)}</span><span>${new Date(x.t).toLocaleDateString('fr-MA')}</span></div>`).join('') || '<p class="sub">لم تفتح أي درس بعد</p>';
      return html(page('بطاقتي', head({ t: 'بطاقتي ✓' }, esc(s.name) + ' • ' + esc(s.cls)) +
        `<a class="btn gold" href="/s/${encodeURIComponent(tokenOf(s.id, 's'))}">📚 دروسي</a><a class="btn gold" href="/a/${encodeURIComponent(tokenOf(s.id, 'a'))}">🤖 مساعد الدراسة</a>
         <h2>تقدّمي</h2><div class="row"><span>دروس فتحتها</span><b>${s.log.length}</b></div><div class="row"><span>أسئلتي اليوم</span><b>${qs}</b></div>${subs}<h2>آخر ما درست</h2>${rec}` + foot));
    }

    // ================= لوحة المدرسة =================
    if (p.startsWith('/admin')) {
      if (!admin) return go('/login');
      let msg = '';
      if (p === '/admin/add' && req.method === 'POST' && f.name && f.cls) {
        const id = rid(), pin = String(crypto.randomInt(1000, 10000));
        db.students[id] = { id, name: f.name.trim().slice(0, 60), cls: f.cls.trim().slice(0, 20), pin: mkPin(pin), log: [] }; save();
        msg = `<p class="ok">تمت إضافة ${esc(f.name)}. الرمز السري لبطاقته (يظهر مرة واحدة):</p><p class="pin">${pin}</p>`;
      }
      if (p === '/admin/lesson' && req.method === 'POST' && f.title && f.cls) {
        db.lessons.push({ id: rid(), cls: f.cls.trim(), subject: (f.subject || '').trim(), title: f.title.trim(), text: f.text || '', url: /^https?:\/\//.test(f.url || '') ? f.url : '' }); save();
        msg = `<p class="ok">تمت إضافة الدرس: ${esc(f.title)}</p>`;
      }
      const link = (s, k, label) => { const url = `${base}/${k}/${tokenOf(s.id, k)}`; return `<div style="display:flex;gap:8px;align-items:center;margin-bottom:6px"><img alt="QR" width="56" height="56" src="https://api.qrserver.com/v1/create-qr-code/?size=120x120&data=${encodeURIComponent(url)}"><div><b>${label}</b><br><small dir="ltr" style="word-break:break-all;color:#a0a0a0">${esc(url)}</small></div></div>`; };
      const rows = Object.values(db.students).map(s => `<tr><td><b>${esc(s.name)}</b><br><small>${esc(s.cls)}</small></td>
        <td>${link(s, 's', 'الكم الأيمن: الدروس')}${link(s, 'a', 'الكم الأيسر: المساعد')}${link(s, 'c', 'بطاقة التلميذ')}</td></tr>`).join('');
      const les = db.lessons.map(x => `<tr><td>${esc(x.cls)}</td><td>${esc(x.subject)}</td><td>${esc(x.title)}</td></tr>`).join('');
      return html(page('الإدارة', head({ t: 'لوحة المدرسة' }, esc(SCHOOL)) + msg +
        `<h2>إضافة تلميذ</h2><form method="post" action="/admin/add"><input name="name" placeholder="الاسم الكامل" required><input name="cls" placeholder="القسم (مثال: 1 باك)" required><button class="gold">إضافة</button></form>
         <h2>إضافة درس</h2><form method="post" action="/admin/lesson"><input name="cls" placeholder="القسم (نفس كتابة قسم التلميذ)" required><input name="subject" placeholder="المادة"><input name="title" placeholder="عنوان الدرس" required><textarea name="text" placeholder="نص الدرس أو ملخصه (يقرأه المساعد)"></textarea><input name="url" placeholder="رابط خارجي (اختياري)"><button class="gold">إضافة</button></form>
         <h2>التلاميذ (${Object.keys(db.students).length})</h2><div style="overflow-x:auto"><table>${rows || '<tr><td>لا يوجد تلاميذ بعد</td></tr>'}</table></div>
         <h2>الدروس (${db.lessons.length})</h2><table>${les || '<tr><td>لا توجد دروس بعد</td></tr>'}</table>
         <p class="sub">انسخ كل رابط إلى شريحته بتطبيق NFC Tools (Write ← URL).</p><a class="btn" href="/logout">خروج</a>`, true));
    }
    html(page('404', '<p class="err">الصفحة غير موجودة</p>'), 404);
  } catch (e) { console.error(e); html(page('خطأ', '<p class="err">خطأ في الخادم</p>'), 500); }
}).listen(PORT, () => console.log(`Smart Tablier → http://localhost:${PORT}  (assistant: ${API_KEY ? 'ON' : 'OFF'})`));
