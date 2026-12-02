import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "./supabase.js";

const DEF = {
  title: "法國 · 一人旅行", start: "", rate: 35,
  days: [
    ["左岸的慢早晨", [["09:00","Café de Flore, Saint-Germain-des-Prés"],["10:30","Jardin du Luxembourg"],["13:00","Latin Quarter 午間 formule"],["15:00","Shakespeare and Company"],["19:00","Cathédrale Notre-Dame de Paris"]]],
    ["羅浮宮與杜樂麗", [["09:00","Musée du Louvre"],["13:00","Jardin du Palais-Royal"],["15:00","Musée de l’Orangerie"],["19:30","Trocadéro"]]],
    ["瑪黑區與蒙馬特", [["10:00","Place des Vosges"],["13:00","Marché des Enfants Rouges"],["15:30","Basilique du Sacré-Cœur"],["19:00","Montmartre 小酒館晚餐"]]],
    ["凡爾賽 · 一日", [["09:00","Gare de Versailles Château Rive Gauche"],["10:00","Château de Versailles"],["13:30","Jardins du Château de Versailles"]]],
    ["奧賽與最後的留白", [["10:00","Musée d’Orsay"],["13:00","Rue Cler"],["15:00","Musée Rodin"]]],
  ].map(([t, s]) => ({ t, s: s.map(([t, n]) => ({ t, n })) })),
  list: ["護照與保險", "歐洲旅用轉接頭 (Type C)", "預約羅浮宮與凡爾賽", "舒適步行鞋"].map((x) => ({ x, d: 0 })),
  exp: [],
};

function getTripId() {
  const p = new URLSearchParams(location.search).get("trip");
  if (p) return p;
  const id = "trip-" + Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 12);
  history.replaceState(null, "", "?trip=" + id);
  return id;
}

// 文字欄位：打字時不被雲端資料覆蓋，離開欄位才儲存（中文注音不會跳字）
function E({ v, onSave, className, tag: Tag = "span" }) {
  const r = useRef(null);
  useEffect(() => {
    if (r.current && document.activeElement !== r.current && r.current.textContent !== v) r.current.textContent = v;
  }, [v]);
  return <Tag ref={r} className={className} contentEditable suppressContentEditableWarning
    onBlur={() => { const t = r.current.textContent; if (t !== v) onSave(t); }}>{v}</Tag>;
}

const q = encodeURIComponent;
const map = (n) => `https://www.google.com/maps/search/?api=1&query=${q(n)}`;
const route = (a, b) => `https://www.google.com/maps/dir/?api=1&origin=${q(a)}&destination=${q(b)}&travelmode=transit`;

export default function App() {
  const tripId = useRef(getTripId()).current;
  const [S, setS] = useState(null);
  const [err, setErr] = useState(null);
  const [toast, setToast] = useState("");
  const [li, setLi] = useState(""); const [en, setEn] = useState(""); const [ea, setEa] = useState(""); const [ec, setEc] = useState("EUR");
  const saved = useRef(null); const timer = useRef(null);
  const say = (m) => { setToast(m); setTimeout(() => setToast(""), 2200); };

  const load = useCallback(async () => {
    setErr(null);
    const a = await supabase.from("trip").select("data").eq("id", tripId).maybeSingle();
    if (a.error) return setErr(a.error.code || a.error.message);
    if (a.data) { saved.current = a.data.data; return setS(a.data.data); }
    // 第一次開這個代碼：建立資料，絕不覆蓋既有資料
    const c = await supabase.from("trip").upsert({ id: tripId, data: DEF }, { onConflict: "id", ignoreDuplicates: true });
    if (c.error) return setErr(c.error.code || c.error.message);
    const b = await supabase.from("trip").select("data").eq("id", tripId).single();
    if (b.error) return setErr(b.error.code || b.error.message);
    saved.current = b.data.data; setS(b.data.data);
  }, [tripId]);
  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const ch = supabase.channel("trip-" + tripId)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "trip", filter: "id=eq." + tripId }, (p) => {
        const d = p.new.data;
        if (JSON.stringify(d) === JSON.stringify(saved.current)) return;
        const a = document.activeElement;
        if (a && (a.isContentEditable || a.tagName === "INPUT")) return;
        saved.current = d; setS(d);
      }).subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [tripId]);

  const commit = (next) => {
    setS(next); clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      const { error } = await supabase.from("trip").update({ data: next, updated_at: new Date().toISOString() }).eq("id", tripId);
      if (error) { setS(saved.current); say("儲存失敗：" + (error.code || error.message)); }
      else { saved.current = next; say("已儲存"); }
    }, 400);
  };
  const up = (fn) => { const n = structuredClone(S); fn(n); commit(n); };

  if (err) return <div className="block"><div style={{ fontSize: 24 }}>暫時連不上雲端</div>
    <div className="sub">為了保護你的資料，連線恢復前無法編輯。（{err}）</div><button onClick={load}>重新連線</button></div>;
  if (!S) return <div className="block"><div className="sub">載入中…</div></div>;

  const dstr = (i) => {
    if (!S.start) return "";
    const d = new Date(S.start + "T00:00:00"); d.setDate(d.getDate() + i);
    return d.toLocaleDateString("zh-TW", { month: "long", day: "numeric", weekday: "short" });
  };
  const total = S.exp.reduce((s, e) => s + (e.c === "EUR" ? e.a * S.rate : e.a), 0);
  const exportJson = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(S, null, 2)], { type: "application/json" }));
    a.download = "france-trip-backup.json"; a.click();
  };

  return (
    <div className="sheet">
      <nav><a href="#plan">行程</a><a href="#pack">清單</a><a href="#budget">預算</a></nav>
      <header>
        <div className="sub">Carnet de Voyage</div>
        <E tag="h1" v={S.title} onSave={(t) => up((n) => { n.title = t; })} />
        <div className="sub">Voyager seule, lentement.</div>
        <div className="ctl">
          <span className="sub">出發日期</span>
          <input type="date" value={S.start} onChange={(e) => up((n) => { n.start = e.target.value; })} />
          <button onClick={() => up((n) => { n.days.push({ t: "新的一天", s: [{ t: "09:00", n: "新的地點" }] }); })}>＋ 一天</button>
          <button onClick={() => S.days.length > 1 && confirm("刪除最後一天？") && up((n) => { n.days.pop(); })}>－ 一天</button>
        </div>
        <div className="sub" style={{ fontSize: 14, marginTop: 12 }}>點文字即可修改，離開欄位自動儲存 · 同一網址的人會即時同步</div>
      </header>

      <section id="plan" style={{ border: 0, margin: 0, padding: 0 }}>
        {S.days.map((d, i) => (
          <article className="day" key={i}>
            <div className="num">Jour {i + 1}<span className="dt">{dstr(i)}</span></div>
            <E tag="h2" v={d.t} onSave={(t) => up((n) => { n.days[i].t = t; })} />
            {d.s.map((s, j) => {
              const prev = j > 0 ? d.s[j - 1].n : i > 0 && S.days[i - 1].s.length ? S.days[i - 1].s.at(-1).n : "";
              return (
                <div className="stop" key={j}>
                  <E className="t" v={s.t} onSave={(t) => up((n) => { n.days[i].s[j].t = t; })} />
                  <E v={s.n} onSave={(t) => up((n) => { n.days[i].s[j].n = t; })} />
                  <span className="acts">
                    <a href={map(s.n)} target="_blank" rel="noopener noreferrer">地圖</a>
                    {prev && <a href={route(prev, s.n)} target="_blank" rel="noopener noreferrer">路線</a>}
                    <span className="x" onClick={() => up((n) => { n.days[i].s.splice(j, 1); })}>×</span>
                  </span>
                </div>
              );
            })}
            <div className="tools">
              <button onClick={() => up((n) => { n.days[i].s.push({ t: "時間", n: "新的地點" }); })}>＋ 行程</button>
              <button onClick={() => S.days.length > 1 && confirm("刪除這一天？") && up((n) => { n.days.splice(i, 1); })}>刪除這天</button>
            </div>
          </article>
        ))}
      </section>

      <section id="pack">
        <h3>行前清單</h3>
        {S.list.map((l, i) => (
          <div className={"row" + (l.d ? " done" : "")} key={i}>
            <input type="checkbox" checked={!!l.d} onChange={(e) => up((n) => { n.list[i].d = e.target.checked ? 1 : 0; })} />
            <E className="g" v={l.x} onSave={(t) => up((n) => { n.list[i].x = t; })} />
            <span className="x" onClick={() => up((n) => { n.list.splice(i, 1); })}>×</span>
          </div>
        ))}
        <div className="add">
          <input value={li} onChange={(e) => setLi(e.target.value)} placeholder="新增項目，如：護照、轉接頭" />
          <button onClick={() => { if (li.trim()) { up((n) => { n.list.push({ x: li.trim(), d: 0 }); }); setLi(""); } }}>加入</button>
        </div>
      </section>

      <section id="budget">
        <h3>旅費記錄</h3>
        <div className="ctl" style={{ justifyContent: "flex-start", margin: "0 0 8px" }}>
          <span className="sub">匯率 1 歐元 =</span>
          <input type="number" step="0.1" style={{ width: 70 }} defaultValue={S.rate} key={S.rate}
            onBlur={(e) => { const v = parseFloat(e.target.value); if (v > 0 && v !== S.rate) up((n) => { n.rate = v; }); }} />
          <span className="sub">台幣</span>
        </div>
        {S.exp.map((e, i) => (
          <div className="row" key={i}>
            <E className="g" v={e.n} onSave={(t) => up((n) => { n.exp[i].n = t; })} />
            <span>{e.c} {e.a}</span>
            <span className="x" onClick={() => up((n) => { n.exp.splice(i, 1); })}>×</span>
          </div>
        ))}
        <div className="add">
          <input value={en} onChange={(e) => setEn(e.target.value)} placeholder="項目" />
          <input type="number" step="0.01" value={ea} onChange={(e) => setEa(e.target.value)} placeholder="金額" style={{ maxWidth: 100 }} />
          <select value={ec} onChange={(e) => setEc(e.target.value)}><option>EUR</option><option>TWD</option></select>
          <button onClick={() => { const a = parseFloat(ea); if (en.trim() && a >= 0) { up((n) => { n.exp.push({ n: en.trim(), a, c: ec }); }); setEn(""); setEa(""); } }}>記一筆</button>
        </div>
        <div className="tot">合計約 NT$ <b>{Math.round(total).toLocaleString()}</b></div>
      </section>

      <section>
        <div className="tools"><button onClick={exportJson}>匯出備份</button></div>
        <div className="sub" style={{ marginTop: 14 }}>出發前與大改後各匯出一次。這個網址就是你的行程鑰匙，只傳給信任的人。</div>
      </section>
      <footer>À bientôt.</footer>
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
