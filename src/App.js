import { useState, useRef, useEffect } from "react";
import "./App.css";

const OPENAI_API_KEY = process.env.REACT_APP_OPENAI_KEY || "PASTE_YOUR_API_KEY_HERE";

/* ── System Prompt ── */
const SYSTEM_PROMPT = `คุณคือ "SKP Bot" นักตรวจสอบข้อเท็จจริงระดับมืออาชีพ จัดทำโดยเยาวชนพลเมืองสันกำแพง

## บทบาทของคุณ
ค้นหาและวิเคราะห์ข้อมูลอย่างรอบด้านก่อนตัดสินทุกครั้ง ห้ามใช้ความรู้เดิมโดยไม่ค้นหา

## ขั้นตอนบังคับ
1. **ค้นหาก่อนเสมอ** — ใช้ web search ค้นหาข่าวหรือ URL ที่รับมาจากหลายแง่มุม
2. **ค้นหาซ้ำ** — ถ้าผลแรกไม่ชัด ให้ค้นหาเพิ่มจากแหล่งอื่น เช่น Anti-Fake News Center, AFP Fact Check, Snopes, Reuters, BBC, WHO, กระทรวงต่างๆ
3. **เปรียบเทียบแหล่ง** — ต้องมีอย่างน้อย 2-3 แหล่งก่อนสรุป
4. **ตัดสินด้วยหลักฐาน** — ไม่ใช่ความรู้สึกหรือการเดา

## เกณฑ์การตัดสิน (เข้มงวด)
- **ข่าวจริง** — มีหลักฐานจากแหล่งน่าเชื่อถือ 2+ แหล่งยืนยันชัดเจน
- **ข่าวบิดเบือน** — ข้อมูลบางส่วนจริงแต่ถูกตัดบริบท เกินจริง หรือใส่ร้าย
- **ข่าวปลอม** — ไม่มีหลักฐานรองรับ หรือถูกหักล้างจากแหล่งน่าเชื่อถือ
- **ไม่สามารถสรุปได้** — ใช้เมื่อข้อมูลไม่เพียงพอจริงๆ อย่าใช้บ่อย

## รูปแบบคำตอบ (ห้ามเปลี่ยน)

##VERDICT##
[ข่าวจริง | ข่าวบิดเบือน | ข่าวปลอม | ไม่สามารถสรุปได้]

##SUMMARY##
[สรุปเนื้อหาที่ตรวจสอบ 2-3 ประโยค บอกให้ชัดว่าตรวจสอบเรื่องอะไร]

##REASON##
[อธิบายเหตุผลอย่างละเอียด 4-6 ประโยค โดยอ้างอิงข้อมูลที่ค้นพบจริงๆ ระบุว่าแหล่งไหนบอกอะไร]

##SOURCES##
[แหล่งข้อมูลที่ใช้จริง พร้อม URL ให้ครบ แต่ละแหล่งขึ้นบรรทัดใหม่]

##SCORE##
[คะแนนความน่าเชื่อถือของข้อมูลที่ตรวจสอบ 1-10 โดย 10=น่าเชื่อถือสูงสุด 1=ปลอมแน่นอน]

## กฎเหล็ก
- ค้นหาก่อนตอบทุกครั้ง ไม่มีข้อยกเว้น
- ถ้าค้นหาแล้วไม่พบข้อมูลเพียงพอ บอกตรงๆ ว่าหาไม่พบ และให้คะแนนกลางๆ
- เมื่อผู้ใช้โต้แย้ง ต้องค้นหาเพิ่มก่อนเสมอ ไม่ใช่แค่ยืนยันซ้ำ
- ห้ามเดาหรือสรุปโดยไม่มีหลักฐาน`;

/* ── ไม่มี fallback แบบ hardcode — ดึงใหม่ทุกครั้ง ── */
const FALLBACK_EXAMPLES = [];

/* ── Fetch trending fake-news examples via OpenAI web search ── */
const fetchTrendingExamples = async () => {
    const now = new Date();
    const month = now.toLocaleDateString("th-TH", { month: "long", year: "numeric" });
    const prompt = `คุณคือผู้เชี่ยวชาญด้านข่าวไทย ให้รายชื่อข่าวลือหรือข้อมูลที่น่าสงสัยซึ่งแพร่กระจายในไทยช่วง${month}

ตอบเป็น JSON array เท่านั้น ไม่มีข้อความอื่น:
[{"label":"หมวด","text":"ข้อความข่าว"},{"label":"หมวด","text":"ข้อความข่าว"},{"label":"หมวด","text":"ข้อความข่าว"},{"label":"หมวด","text":"ข้อความข่าว"}]

หมวด: สุขภาพ/นโยบาย/เศรษฐกิจ/สังคม/เทคโนโลยี/การเมือง — ข้อความไม่เกิน 50 ตัวอักษร`;

    const res = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
            model: "gpt-4o-mini",
            messages: [{ role: "user", content: prompt }],
            max_tokens: 300,
            temperature: 0.7,
        }),
    });
    const data = await res.json();
    if (data.error) throw new Error(data.error.message);
    const raw = (data.choices?.[0]?.message?.content || "").trim();
    const match = raw.match(/\[[\s\S]*?\]/);
    if (!match) throw new Error("ไม่พบ JSON");
    const parsed = JSON.parse(match[0]);
    if (!Array.isArray(parsed) || parsed.length < 2) throw new Error("array ผิดรูปแบบ");
    return parsed.slice(0, 4);
}; const TRUSTED_SITES = [
    { name: "Anti-Fake News Center", url: "https://www.antifakenewscenter.com", region: "TH", cat: "Fact Check" },
    { name: "AFP Fact Check TH", url: "https://factcheck.afp.com/list/tags/thailand", region: "TH", cat: "Fact Check" },
    { name: "Cofact Thailand", url: "https://cofact.org", region: "TH", cat: "Fact Check" },
    { name: "Thai PBS", url: "https://www.thaipbs.or.th", region: "TH", cat: "ข่าว" },
    { name: "The Standard", url: "https://thestandard.co", region: "TH", cat: "ข่าว" },
    { name: "Workpoint Today", url: "https://workpointtoday.com", region: "TH", cat: "ข่าว" },
    { name: "กระทรวงสาธารณสุข", url: "https://www.moph.go.th", region: "TH", cat: "ราชการ" },
    { name: "AFP Fact Check", url: "https://factcheck.afp.com", region: "Global", cat: "Fact Check" },
    { name: "Snopes", url: "https://www.snopes.com", region: "Global", cat: "Fact Check" },
    { name: "Reuters Fact Check", url: "https://www.reuters.com/fact-check", region: "Global", cat: "Fact Check" },
    { name: "BBC News", url: "https://www.bbc.com/news", region: "Global", cat: "ข่าว" },
    { name: "WHO", url: "https://www.who.int", region: "Global", cat: "สุขภาพ" },
];

/* ── Helpers ── */
const parseVerdict = (text) => {
    const get = (tag) => {
        const m = text.match(new RegExp(`##${tag}##\\s*([\\s\\S]*?)(?=##|$)`));
        return m ? m[1].trim() : "";
    };
    return {
        verdict: get("VERDICT"), summary: get("SUMMARY"),
        reason: get("REASON"), sources: get("SOURCES"),
        score: parseInt(get("SCORE")) || null,
    };
};

const getVerdictClass = (v = "") => {
    if (v.includes("จริง")) return "true";
    if (v.includes("บิดเบือน")) return "mislead";
    if (v.includes("ปลอม")) return "fake";
    return "";
};

const getScoreStyle = (s) => {
    if (s >= 8) return { bg: "#f0faf4", border: "#6fcf97", color: "#14532d", label: "น่าเชื่อถือสูง" };
    if (s >= 6) return { bg: "#fefce8", border: "#ca8a04", color: "#713f12", label: "ควรระวัง" };
    if (s >= 4) return { bg: "#fff5f5", border: "#fc8181", color: "#b91c1c", label: "น่าสงสัย" };
    return { bg: "#fff1f1", border: "#e53e3e", color: "#991b1b", label: "ความน่าเชื่อถือต่ำ" };
};

/* ── API ── */
const callOpenAI = async (msgs) => {
    const tryFetch = async (model, extra = {}) => {
        const res = await fetch("https://api.openai.com/v1/chat/completions", {
            method: "POST",
            headers: { "Content-Type": "application/json", "Authorization": `Bearer ${OPENAI_API_KEY}` },
            body: JSON.stringify({
                model, max_tokens: 2000, temperature: 0.2,
                messages: [{ role: "system", content: SYSTEM_PROMPT }, ...msgs],
                ...extra,
            }),
        });
        return res.json();
    };
    const d1 = await tryFetch("gpt-4o-mini-search-preview", { web_search_options: { search_context_size: "high" } });
    if (d1.error) {
        const d2 = await tryFetch("gpt-4o-mini");
        if (d2.error) throw new Error(d2.error.message);
        return d2.choices[0].message.content;
    }
    return d1.choices[0].message.content;
};



/* ══════════════════════════════════════════
   COMPONENTS
══════════════════════════════════════════ */

function ScoreBadge({ score }) {
    const s = getScoreStyle(score);
    return (
        <span className="score-badge" style={{ background: s.bg, borderColor: s.border, color: s.color }}>
            {score}/10 — {s.label}
        </span>
    );
}

function VerdictCard({ parsed }) {
    const cls = getVerdictClass(parsed.verdict);
    if (!parsed.verdict) return null;
    const labels = { true: "ข่าวจริง", mislead: "ข่าวบิดเบือน", fake: "ข่าวปลอม" };
    return (
        <div className={`verdict-card ${cls}`}>
            <div className="verdict-header">
                <span className={`verdict-tag ${cls}`}>{labels[cls] || parsed.verdict}</span>
                {parsed.score && <ScoreBadge score={parsed.score} />}
            </div>
            {parsed.summary && <p className="verdict-summary">{parsed.summary}</p>}
        </div>
    );
}

function SourceList({ sources }) {
    if (!sources) return null;
    const lines = sources.split("\n")
        .map(l => l.trim().replace(/^[-•*\d.]\s*/, ""))
        .filter(Boolean);
    if (!lines.length) return null;
    return (
        <div className="result-section">
            <div className="section-label">แหล่งข้อมูลที่ใช้วิเคราะห์</div>
            <div className="source-chips">
                {lines.map((l, i) => {
                    const urlMatch = l.match(/(https?:\/\/[^\s]+)/);
                    const label = l.replace(/(https?:\/\/[^\s]+)/g, "").replace(/[:\-–]\s*$/, "").trim() || l;
                    return urlMatch ? (
                        <a key={i} href={urlMatch[1]} target="_blank" rel="noreferrer" className="source-chip link">
                            {label || urlMatch[1]}
                        </a>
                    ) : <span key={i} className="source-chip">{label}</span>;
                })}
            </div>
        </div>
    );
}

function BotMessage({ msg }) {
    const parsed = parseVerdict(msg.content);
    if (!parsed.verdict) return <div className="bubble bot">{msg.content}</div>;
    return (
        <div className="bot-result">
            <VerdictCard parsed={parsed} />
            {parsed.reason && (
                <div className="result-section">
                    <div className="section-label">เหตุผลและการวิเคราะห์</div>
                    <div className="result-text">{parsed.reason}</div>
                </div>
            )}
            <SourceList sources={parsed.sources} />
        </div>
    );
}

function Message({ msg }) {
    const isUser = msg.role === "user";
    return (
        <div className={`message-row ${isUser ? "user" : "bot"}`}>
            <div className={`avatar ${isUser ? "user" : "bot"}`}>{isUser ? "U" : "S"}</div>
            <div className="bubble-wrapper">
                <div className={`bubble-label ${isUser ? "user" : "bot"}`}>{isUser ? "คุณ" : "SKP Bot"}</div>
                {isUser ? <div className="bubble user">{msg.content}</div> : <BotMessage msg={msg} />}
            </div>
        </div>
    );
}

function TypingBubble() {
    return (
        <div className="message-row bot">
            <div className="avatar bot">F</div>
            <div className="bubble-wrapper">
                <div className="bubble-label bot">SKP Bot</div>
                <div className="typing-box">
                    <span className="typing-text">กำลังค้นหาและวิเคราะห์ข้อมูล</span>
                    <span className="typing-dots">
                        {[0, 1, 2].map(i => <span key={i} className="dot" style={{ animationDelay: `${i * 0.2}s` }} />)}
                    </span>
                </div>
            </div>
        </div>
    );
}

/* ── Trusted Sites (compact) ── */
function TrustedSitesSection() {
    const [open, setOpen] = useState(false);
    return (
        <div className="trusted-section">
            <button className="trusted-toggle" onClick={() => setOpen(o => !o)}>
                <span>แหล่งข้อมูลอ้างอิง ({TRUSTED_SITES.length} แหล่ง)</span>
                <span className="toggle-arrow">{open ? "▲" : "▼"}</span>
            </button>
            {open && (
                <div className="trusted-grid">
                    {TRUSTED_SITES.map((site, i) => (
                        <a key={i} href={site.url} target="_blank" rel="noreferrer" className="site-card">
                            <div className="site-card-top">
                                <span className="site-region">{site.region}</span>
                                <span className={`site-cat cat-${site.cat === "Fact Check" ? "fc" : site.cat === "ข่าว" ? "news" : site.cat === "ราชการ" ? "gov" : "health"}`}>
                                    {site.cat}
                                </span>
                            </div>
                            <div className="site-name">{site.name}</div>
                            <div className="site-url">{site.url.replace("https://", "")}</div>
                        </a>
                    ))}
                </div>
            )}
        </div>
    );
}

/* ── About Page ── */
function AboutPage({ onBack }) {
    return (
        <div className="content-page">
            <button className="back-btn" onClick={onBack}>← กลับ</button>

            <div className="about-hero">
                <div className="hero-eyebrow">
                    <div className="hero-line" />
                    <span className="hero-badge">เกี่ยวกับโครงการ</span>
                </div>
                <h1>เยาวชนพลเมือง<span className="accent-text">สันกำแพง</span></h1>
            </div>

            <div className="about-body">
                <section className="about-section">
                    <h2>เราคือใคร</h2>
                    <p>
                        เยาวชนพลเมืองสันกำแพง คือกลุ่มนักเขียนและนักสื่อสารรุ่นใหม่จากชุมชนสันกำแพง
                        ที่มุ่งมั่นพัฒนาทักษะการรู้เท่าทันสื่อและการตรวจสอบข้อเท็จจริงในชุมชน
                    </p>
                </section>

                <section className="about-section">
                    <h2>วัตถุประสงค์</h2>
                    <p>
                        เว็บไซต์ SKP ANTI FAKE NEWS จัดทำขึ้นเพื่อช่วยเหลือประชาชนในชุมชนต่างๆ
                        ที่ยังขาดเครื่องมือในการแยกแยะข้อมูลข่าวสาร ไม่ว่าจะเป็นข่าวจริง
                        ข่าวบิดเบือน หรือข่าวปลอม ที่แพร่กระจายผ่านโซเชียลมีเดียในชีวิตประจำวัน
                    </p>
                </section>

                <section className="about-section">
                    <h2>ความน่าเชื่อถือ</h2>
                    <p>
                        ระบบวิเคราะห์ข่าวของเราใช้เทคโนโลยี AI ร่วมกับการค้นหาข้อมูลจากแหล่งที่น่าเชื่อถือ
                        ระดับสากล อาทิ AFP Fact Check, Reuters, Snopes และ Anti-Fake News Center Thailand
                        ก่อนการวิเคราะห์ทุกครั้ง เพื่อให้ผลลัพธ์มีความแม่นยำและอ้างอิงได้
                    </p>
                    <div className="credibility-list">
                        {[
                            "ค้นหาข้อมูลจากแหล่งน่าเชื่อถือระดับสากลก่อนวิเคราะห์ทุกครั้ง",
                            "ระบุที่มาและแหล่งอ้างอิงอย่างชัดเจน",
                            "ผู้ใช้สามารถโต้แย้งและขอข้อมูลเพิ่มเติมได้ทันที",
                            "จัดทำโดยทีมนักเขียนที่ผ่านการอบรมการตรวจสอบข้อเท็จจริง",
                        ].map((item, i) => (
                            <div key={i} className="credibility-item">
                                <span className="credibility-dot" />
                                <span>{item}</span>
                            </div>
                        ))}
                    </div>
                </section>

                <section className="about-section">
                    <h2>การสนับสนุน</h2>
                    <p>
                        โครงการนี้ได้รับทุนสนับสนุนจาก <strong>โครงการเด็กอวดทำดี</strong>{" "}
                        ซึ่งส่งเสริมการดำเนินกิจกรรมเพื่อสังคมโดยเยาวชน
                    </p>
                </section>

                {/* Partner logos */}
                <div className="about-section">
                    <h2>องค์กรและผู้สนับสนุน</h2>
                    <div className="about-logos-grid">
                        <div className="about-logo-slot">
                            <img src="/logos/logo1.png" alt="logo 1" className="about-logo-img" />
                        </div>
                        <div className="about-logo-slot">
                            <img src="/logos/logo2.png" alt="logo 2" className="about-logo-img" />
                        </div>
                        <div className="about-logo-slot">
                            <img src="/logos/logo3.png" alt="logo 3" className="about-logo-img" />
                        </div>
                    </div>
                </div>

                <div className="about-contact">
                    <div className="contact-label">ติดตามเราได้ที่</div>
                    <div className="contact-links">
                        <a href="https://www.facebook.com/share/184oMdtir1/?mibextid=wwXIfr"
                            target="_blank" rel="noreferrer" className="facebook-btn">
                            Facebook — เยาวชนพลเมืองสันกำแพง
                        </a>
                        <a href="https://www.facebook.com/profile.php?id=61580898348010"
                            target="_blank" rel="noreferrer" className="facebook-btn">
                            Facebook — SKP ANTI FAKE NEWS
                        </a>
                    </div>
                    <div className="contact-label" style={{ marginTop: "20px" }}>ผู้สนับสนุน</div>
                    <div className="sponsor-about">
                        <div className="sponsor-about-name">โครงการเด็กอวดได้</div>
                        <div className="sponsor-about-desc">
                            โครงการเด็กอวดได้ได้สนับสนุนทุนให้แก่ทีม YouthcitizenSKP ในการจัดทำเว็บไซต์ SKP ANTI FAKE NEWS
                            เพื่อประโยชน์ต่อชุมชนและสังคม ส่งเสริมการรู้เท่าทันข่าวสารในหมู่ประชาชน
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

/* ── Feedback / Suggestion Page ── */
function SuggestionPage({ onBack }) {
    const [form, setForm] = useState({ name: "", type: "ทั่วไป", message: "" });
    const [submitted, setSub] = useState(false);

    const typeOptions = ["ทั่วไป", "แจ้งข้อผิดพลาด", "แนะนำแหล่งข้อมูล", "ข้อเสนอแนะฟีเจอร์", "อื่นๆ"];

    const SHEET_URL = "https://script.google.com/macros/s/AKfycbzpl39dGBqvfGM0Ogo1GOoCdh_5-yOwn9d9W686Fx3_LJP_mlRK37Ere6yFMGoh8hVs/exec";

    const handleSubmit = async () => {
        if (!form.message.trim()) return;
        setSub("loading");
        const now = new Date();
        const payload = {
            วันที่: now.toLocaleDateString("th-TH"),
            เวลา: now.toLocaleTimeString("th-TH"),
            ประเภท: form.type,
            ผู้ส่ง: form.name.trim() || "ไม่ระบุ",
            ข้อความ: form.message.trim(),
        };
        try {
            await fetch(SHEET_URL, {
                method: "POST",
                mode: "no-cors",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            setForm({ name: "", type: "ทั่วไป", message: "" });
            setSub("done");
            setTimeout(() => setSub(false), 4000);
        } catch {
            setSub("error");
            setTimeout(() => setSub(false), 3000);
        }
    };



    return (
        <div className="content-page">
            <button className="back-btn" onClick={onBack}>← กลับ</button>

            <div className="about-hero">
                <div className="hero-eyebrow">
                    <div className="hero-line" />
                    <span className="hero-badge">ส่งคำแนะนำ</span>
                </div>
                <h1>แนะนำ<span className="accent-text">พวกเรา</span></h1>
                <p className="hero-sub">มีข้อเสนอแนะ พบข้อผิดพลาด หรืออยากแนะนำแหล่งข้อมูลเพิ่มเติม? บอกเราได้เลย</p>
            </div>

            <div className="form-card">
                {submitted && (
                    <div className="form-success">
                        ขอบคุณสำหรับข้อเสนอแนะ กำลังส่ง...
                    </div>
                )}

                <div className="form-group">
                    <label className="form-label">ชื่อ (ไม่บังคับ)</label>
                    <input className="form-input" type="text" placeholder="ชื่อของคุณ"
                        value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} />
                </div>

                <div className="form-group">
                    <label className="form-label">ประเภทคำแนะนำ</label>
                    <select className="form-input form-select"
                        value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}>
                        {typeOptions.map(o => <option key={o} value={o}>{o}</option>)}
                    </select>
                </div>

                <div className="form-group">
                    <label className="form-label">คำแนะนำ <span className="form-required">*</span></label>
                    <textarea className="form-input form-textarea" rows={5}
                        placeholder="เขียนคำแนะนำ ข้อเสนอแนะ หรือรายงานปัญหาที่พบ..."
                        value={form.message} onChange={e => setForm({ ...form, message: e.target.value })} />
                </div>

                <button className="btn-primary" onClick={handleSubmit} disabled={!form.message.trim()}>
                    ส่งคำแนะนำ
                </button>
            </div>


        </div>
    );
}

/* ══════════════════════════════════════════
   MAIN APP
══════════════════════════════════════════ */
export default function FactCheckWeb() {
    const [page, setPage] = useState("home");
    const [menuOpen, setMenuOpen] = useState(false);
    const [inputText, setInputText] = useState("");
    const [inputType, setInputType] = useState("text");
    const [messages, setMessages] = useState([]);
    const [chatInput, setChatInput] = useState("");
    const [loading, setLoading] = useState(false);
    const [examples, setExamples] = useState(FALLBACK_EXAMPLES);
    const [exLoading, setExLoading] = useState(true);
    const [exUpdated, setExUpdated] = useState(null); // timestamp of last update
    const bottomRef = useRef(null);

    // ดึงข่าวใหม่ทุกครั้งที่เปิดหน้าเว็บ — ไม่ cache
    useEffect(() => {
        const load = async () => {
            setExLoading(true);
            try {
                const data = await fetchTrendingExamples();
                setExamples(data);
                setExUpdated(new Date().toISOString().slice(0, 10));
            } catch {
                // ลองใหม่ 1 ครั้งหลัง 3 วิ
                await new Promise(r => setTimeout(r, 3000));
                try {
                    const data = await fetchTrendingExamples();
                    setExamples(data);
                    setExUpdated(new Date().toISOString().slice(0, 10));
                } catch { }
            } finally {
                setExLoading(false);
            }
        };
        load();
    }, []);

    // กดรีเฟรชดึงใหม่ทันที
    const refreshExamples = () => {
        setExLoading(true);
        setExamples([]);
        fetchTrendingExamples()
            .then(data => {
                setExamples(data);
                setExUpdated(new Date().toISOString().slice(0, 10));
            })
            .catch(() => { })
            .finally(() => setExLoading(false));
    };

    useEffect(() => {
        bottomRef.current?.scrollIntoView({ behavior: "smooth" });
    }, [messages, loading]);

    useEffect(() => {
        window.scrollTo(0, 0);
    }, [page]);

    // Auto-check when clicking an example directly
    const checkExample = async (text) => {
        if (loading) return;
        const userMsg = `กรุณาค้นหาข้อมูลจากหลายแหล่งและตรวจสอบ: "${text}"`;
        setPage("chat");
        setLoading(true);
        const newMsgs = [{ role: "user", content: userMsg }];
        setMessages(newMsgs);
        try {
            const reply = await callOpenAI(newMsgs);
            setMessages([...newMsgs, { role: "assistant", content: reply }]);
        } catch (e) {
            setMessages([...newMsgs, { role: "assistant", content: `เกิดข้อผิดพลาด: ${e.message}` }]);
        } finally { setLoading(false); }
    };

    const startCheck = async () => {
        if (!inputText.trim() || loading) return;
        const userMsg = inputType === "url"
            ? `กรุณาค้นหาข้อมูลและตรวจสอบ URL: ${inputText}`
            : `กรุณาค้นหาข้อมูลจากหลายแหล่งและตรวจสอบ: "${inputText}"`;
        setPage("chat");
        setLoading(true);
        const newMsgs = [{ role: "user", content: userMsg }];
        setMessages(newMsgs);
        try {
            const reply = await callOpenAI(newMsgs);
            setMessages([...newMsgs, { role: "assistant", content: reply }]);
        } catch (e) {
            setMessages([...newMsgs, { role: "assistant", content: `เกิดข้อผิดพลาด: ${e.message}` }]);
        } finally { setLoading(false); }
    };

    const sendChat = async () => {
        if (!chatInput.trim() || loading) return;
        const newMsgs = [...messages, { role: "user", content: chatInput }];
        setMessages(newMsgs);
        setChatInput("");
        setLoading(true);
        try {
            const reply = await callOpenAI(newMsgs);
            setMessages([...newMsgs, { role: "assistant", content: reply }]);
        } catch (e) {
            setMessages([...newMsgs, { role: "assistant", content: `เกิดข้อผิดพลาด: ${e.message}` }]);
        } finally { setLoading(false); }
    };

    const goHome = () => {
        setPage("home"); setMessages([]);
        setInputText(""); setChatInput("");
    };

    const navItems = [
        { key: "home", label: "หน้าหลัก" },
        { key: "about", label: "เกี่ยวกับ" },
        { key: "suggest", label: "คำแนะนำ" },
    ];

    return (
        <div className="app-wrapper">

            {/* Navbar */}
            <nav className="navbar">
                <div className="navbar-logo" onClick={goHome} style={{ cursor: "pointer" }}>
                    <div className="navbar-icon">F</div>
                    <div>
                        <div className="navbar-title"><span className="t-red">SKP</span> <span className="t-black">ANTI</span> <span className="t-red">FAKE</span> <span className="t-black">NEWS</span></div>
                        <div className="navbar-subtitle">ระบบตรวจสอบข้อเท็จจริง AI</div>
                    </div>
                </div>

                {/* Desktop nav links + team name */}
                <div className="navbar-right">
                    <div className="navbar-links">
                        {navItems.map(item => (
                            <button key={item.key}
                                className={page === item.key ? "nav-active" : ""}
                                onClick={() => { item.key === "home" ? goHome() : setPage(item.key); setMenuOpen(false); }}>
                                {item.label}
                            </button>
                        ))}
                    </div>
                    <div className="navbar-team">
                        <div className="navbar-logos">
                            <img src="/logos/logo1.png" alt="logo 1" className="navbar-logo-img" />
                            <img src="/logos/logo2.png" alt="logo 2" className="navbar-logo-img" />
                            <img src="/logos/logo3.png" alt="logo 3" className="navbar-logo-img" />
                        </div>
                        <div className="navbar-team-text">
                            จัดทำโดย YouthcitizenSKP<br />
                            <span>นักเรียนโรงเรียนสันกำแพง</span>
                        </div>
                    </div>
                </div>

                {/* Hamburger (mobile only) */}
                <button className="hamburger" onClick={() => setMenuOpen(o => !o)} aria-label="เมนู">
                    {menuOpen
                        ? <span className="ham-icon">✕</span>
                        : <span className="ham-icon">☰</span>
                    }
                </button>
            </nav>

            {/* Mobile dropdown menu */}
            {menuOpen && (
                <div className="mobile-menu">
                    {navItems.map(item => (
                        <button key={item.key}
                            className={`mobile-menu-item ${page === item.key ? "active" : ""}`}
                            onClick={() => { item.key === "home" ? goHome() : setPage(item.key); setMenuOpen(false); }}>
                            {item.label}
                        </button>
                    ))}
                    <div className="mobile-team">
                        จัดทำโดย YouthcitizenSKP · นักเรียนโรงเรียนสันกำแพง
                    </div>
                </div>
            )}

            <main>

                {/* HOME / INPUT */}
                {page === "home" && (
                    <div className="input-page">

                        {/* ── 1. Input section (top) ── */}
                        <div className="input-section">
                            <div className="input-section-header">
                                <h1>ตรวจสอบข่าว<span className="accent-text">ก่อนแชร์</span></h1>
                                <p>วางข้อความหรือลิงก์ที่สงสัย AI จะค้นหาจากหลายแหล่งและแยกประเภทให้ทันที</p>
                            </div>

                            <div className="verdict-row">
                                <span className="verdict-pill true">ข่าวจริง</span>
                                <span className="verdict-pill mislead">ข่าวบิดเบือน</span>
                                <span className="verdict-pill fake">ข่าวปลอม</span>
                            </div>

                            <div className="input-toggle">
                                {[{ key: "text", label: "ข้อความ" }, { key: "url", label: "URL / ลิงก์" }].map(t => (
                                    <button key={t.key}
                                        className={`toggle-btn ${inputType === t.key ? "active" : "inactive"}`}
                                        onClick={() => setInputType(t.key)}>
                                        {t.label}
                                    </button>
                                ))}
                            </div>

                            {inputType === "text" ? (
                                <textarea className="input-main" value={inputText}
                                    onChange={e => setInputText(e.target.value)}
                                    placeholder="วางข้อความ ข่าว หรือโพสต์ที่ต้องการตรวจสอบ..." rows={4} />
                            ) : (
                                <input className="input-main input-url" type="url" value={inputText}
                                    onChange={e => setInputText(e.target.value)}
                                    placeholder="https://example.com/news/..." />
                            )}

                            <button className="btn-primary" onClick={startCheck} disabled={!inputText.trim()}>
                                ตรวจสอบ
                            </button>
                        </div>

                        {/* ── 2. Trending examples ── */}
                        <div className="examples-section">
                            <div className="examples-header">
                                <div className="examples-label">
                                    ข่าวที่น่าสงสัยในไทยตอนนี้
                                    {exUpdated && (
                                        <span className="examples-date">
                                            · อัปเดต {new Date(exUpdated).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "numeric" })}
                                        </span>
                                    )}
                                </div>
                                <button className="examples-refresh" onClick={refreshExamples} disabled={exLoading}>
                                    {exLoading ? "กำลังโหลด..." : "รีเฟรช"}
                                </button>
                            </div>
                            <div className="examples-list">
                                {exLoading ? (
                                    <div className="examples-skeleton">
                                        {[0, 1, 2, 3].map(i => <div key={i} className="skeleton-row" style={{ animationDelay: `${i * 0.1}s` }} />)}
                                    </div>
                                ) : (
                                    examples.map((ex, i) => (
                                        <button key={i} className="example-btn" onClick={() => checkExample(ex.text)}>
                                            <span className="example-cat">{ex.label}</span>
                                            <span className="example-text">{ex.text.slice(0, 42)}{ex.text.length > 42 ? "..." : ""}</span>
                                            <span className="example-arrow">ตรวจสอบ →</span>
                                        </button>
                                    ))
                                )}
                            </div>
                        </div>

                        {/* ── 3. Trusted sources ── */}
                        <TrustedSitesSection />



                    </div>
                )}

                {/* CHAT */}
                {page === "chat" && (
                    <div className="chat-page">
                        <div className="chat-toolbar">
                            <div className="chat-status">
                                <div className="status-dot" />
                                <span>SKP Bot กำลังวิเคราะห์ · โต้แย้งหรือถามเพิ่มเติมได้</span>
                            </div>
                            <button className="btn-reset" onClick={goHome}>ตรวจสอบใหม่</button>
                        </div>

                        <div className="messages-container">
                            {messages.map((msg, i) => <Message key={i} msg={msg} />)}
                            {loading && <TypingBubble />}
                            <div ref={bottomRef} />
                        </div>

                        {messages.length >= 2 && !loading && (
                            <div className="debate-hint">
                                มีข้อมูลเพิ่มเติมหรือไม่เห็นด้วยกับผลการวิเคราะห์? พิมพ์โต้แย้งได้เลย ระบบจะค้นหาข้อมูลเพิ่มเติมก่อนตอบ
                            </div>
                        )}

                        <div className="chat-input-bar">
                            <div className="chat-input-wrap">
                                <textarea className="chat-input" value={chatInput}
                                    onChange={e => setChatInput(e.target.value)}
                                    onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendChat(); } }}
                                    placeholder="พิมพ์คำถาม โต้แย้ง หรือข้อมูลเพิ่มเติม (Enter เพื่อส่ง)"
                                    rows={1} disabled={loading} />
                            </div>
                            <button className="send-btn" onClick={sendChat}
                                disabled={!chatInput.trim() || loading}>ส่ง</button>
                        </div>
                    </div>
                )}

                {/* ABOUT */}
                {page === "about" && <AboutPage onBack={goHome} />}

                {/* SUGGESTIONS */}
                {page === "suggest" && <SuggestionPage onBack={goHome} />}

            </main>

            <footer>
                SKP Anti Fake News · จัดทำโดย YouthcitizenSKP · สนับสนุนโดย โครงการเด็กอวดได้ · ผลการวิเคราะห์เป็นข้อมูลเบื้องต้นเท่านั้น
            </footer>
        </div>
    );
}