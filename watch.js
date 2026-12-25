// Pemantau sinyal: menjalankan logika index.html di browser tanpa layar, kirim ke ntfy.
const { chromium } = require('playwright');
const env = process.env;
const TOPIC = env.NTFY_TOPIC;
const SYMBOLS = (env.SYMBOLS || 'BTCUSDT,ETHUSDT,XAU/USD').split(',');
const TF = env.TF || '15m';
const RUN_MIN = +(env.RUN_MIN || 350);
if (!TOPIC) { console.error('Secret NTFY_TOPIC belum diisi'); process.exit(1); }

const send = async (title, body) => {
  const r = await fetch('https://ntfy.sh/' + encodeURIComponent(TOPIC), { method: 'POST', body, headers: { Title: title, Priority: 'high' } });
  if (!r.ok) throw new Error('ntfy HTTP ' + r.status);
};

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto(env.APP_URL || 'http://127.0.0.1:8080/index.html');
  const sent = new Set(), fails = {};
  await send('SMC watcher aktif', SYMBOLS.join(', ') + ' ' + TF);
  const end = Date.now() + RUN_MIN * 60000;
  do {
    for (const s of SYMBOLS) {
      try {
        const g = await page.evaluate(async ([s, tf]) => {
          C.tf = tf;
          const a = await get(s, tf);
          K = a; I = indicators(a); M = smc(a); // sinkron: tidak bisa disela refresh halaman
          if (a.length <= 205) return null;
          const x = evaluate(a.length - 2), age = Date.now() - (x.t + MS[tf]);
          return x.dir && age < 180000 ? { dir: x.dir, t: x.t, entry: x.entry, sl: x.sl, tp: x.tp, flow: x.flow, src: SRC } : null;
        }, [s, TF]);
        fails[s] = 0;
        if (g && !sent.has(s + g.t)) {
          const n = v => +v.toPrecision(7);
          await send(`${g.dir > 0 ? 'BUY' : 'SELL'} ${s} ${TF}`, `Entry ${n(g.entry)} | SL ${n(g.sl)} | TP ${n(g.tp)}\nSumber: ${g.src}${g.flow ? '' : ' (tanpa order flow)'}`);
          sent.add(s + g.t);
        }
      } catch (e) {
        console.log(s, e.message.slice(0, 200));
        fails[s] = (fails[s] || 0) + 1;
        if (fails[s] === 10) await send('SMC: data gagal', s + ' gagal 10 kali berturut-turut').catch(() => {});
      }
    }
    if (Date.now() < end) await new Promise(r => setTimeout(r, 45000));
  } while (Date.now() < end);
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
