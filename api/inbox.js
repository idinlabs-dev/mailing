// Wadah Mail — penampung email di Vercel (kayak IdinMail-B).
// Satu function ini menangani semuanya supaya penyimpanan in-memory
// dipakai bersama oleh inbound (Worker) dan pembaca inbox (web).
// POST /api/inbox?action=inbound  <- Worker Cloudflare (raw email)
// GET  /api/inbox?action=emails   <- web, polling
// GET  /api/inbox?action=health   <- tes koneksi
// POST /api/inbox?action=test     <- tombol "Kirim email tes"
// Rewrite di vercel.json: /api/public/inbound -> /api/inbox?action=inbound
// (nama endpoint yang sama seperti IdinMail-B, biar Worker lama bisa dipakai ulang)
const MAX_EMAILS = 500;
const INBOX_TOKEN = process.env.INBOX_TOKEN || "";

function store() {
  if (!globalThis.__wadahEmails) globalThis.__wadahEmails = [];
  return globalThis.__wadahEmails;
}

function otpOf(text) {
  const m = (text || "").match(/\b\d{4,8}\b/);
  return m ? m[0] : null;
}

function addEmail(from, to, subject, body) {
  const list = store();
  const item = {
    from: from || "",
    to: to || "",
    subject: subject || "",
    body: body || "",
    otp: otpOf((body || "") + " " + (subject || "")),
    date: new Date().toISOString(),
    read: false,
  };
  list.push(item);
  if (list.length > MAX_EMAILS) list.splice(0, list.length - MAX_EMAILS);
  return item;
}

function readBody(req) {
  return new Promise((resolve) => {
    if (req.body !== undefined && req.body !== null) {
      if (typeof req.body === "string") return resolve(req.body);
      if (Buffer.isBuffer(req.body)) return resolve(req.body.toString("utf-8"));
      return resolve(JSON.stringify(req.body));
    }
    let data = "";
    req.on("data", (c) => { data += c; });
    req.on("end", () => resolve(data));
    req.on("error", () => resolve(data));
  });
}

// Parser MIME mentah yang sederhana: ambil header From/To/Subject + body text/plain.
function parseRaw(raw) {
  const text = raw || "";
  const headEnd = text.search(/\r?\n\r?\n/);
  const head = headEnd >= 0 ? text.slice(0, headEnd) : "";
  let body = headEnd >= 0 ? text.slice(headEnd).replace(/^\r?\n\r?\n/, "") : text;
  const header = (name) => {
    const m = head.match(new RegExp("^" + name + ":\\s*(.+)$", "im"));
    return m ? m[1].trim() : "";
  };
  // Kalau body multipart, ambil bagian text/plain pertama.
  if (/multipart\//i.test(head)) {
    const boundary = (head.match(/boundary="?([^";\r\n]+)"?/i) || [])[1];
    if (boundary) {
      const parts = body.split("--" + boundary);
      for (const p of parts) {
        if (/text\/plain/i.test(p)) {
          const i = p.search(/\r?\n\r?\n/);
          body = i >= 0 ? p.slice(i).replace(/^\r?\n\r?\n/, "") : p;
          break;
        }
      }
    }
  }
  // Bersihkan quoted-printable sederhana (=XX dan = di ujung baris).
  body = body.replace(/=\r?\n/g, "").replace(/=([0-9A-Fa-f]{2})/g, (_, h) => {
    try { return decodeURIComponent("%" + h); } catch (e) { return ""; }
  });
  return { from: header("From"), to: header("To"), subject: header("Subject"), body: body.trim() };
}

function cors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, x-inbox-token, x-envelope-from, x-envelope-to");
}

module.exports = async (req, res) => {
  cors(res);
  if (req.method === "OPTIONS") return res.status(200).end();
  const action = (req.query && req.query.action) || "";
  const url = req.url || "";

  if (req.method === "GET" && (action === "health" || url.includes("/health"))) {
    return res.status(200).json({ status: "ok", emails: store().length });
  }
  if (req.method === "GET" && (action === "emails" || url.includes("/emails"))) {
    return res.status(200).json({ emails: store() });
  }
  if (req.method === "POST" && action === "test") {
    const raw = await readBody(req);
    let data = {};
    try { data = raw ? JSON.parse(raw) : {}; } catch (e) { data = {}; }
    const item = addEmail(
      data.from || "noreply@contoh.com",
      data.to || "tes@wadahmail.is-a.dev",
      data.subject || "Kode verifikasi lo",
      data.body || "Halo, kode verifikasi lo adalah 482910. Jangan dibagikan ke siapa pun."
    );
    return res.status(200).json({ status: "ok", email: item });
  }
  if (req.method === "POST" && (action === "inbound" || url.includes("/inbound"))) {
    if (INBOX_TOKEN) {
      const token = req.headers["x-inbox-token"] || "";
      if (token !== INBOX_TOKEN) return res.status(403).json({ error: "token salah" });
    }
    const raw = await readBody(req);
    let from = req.headers["x-envelope-from"] || "";
    let to = req.headers["x-envelope-to"] || "";
    let subject = "";
    let body = "";
    const trimmed = (raw || "").trim();
    if (trimmed.startsWith("{")) {
      try {
        const data = JSON.parse(trimmed);
        from = from || data.from || "";
        to = to || data.to || "";
        subject = data.subject || "";
        body = data.body || "";
      } catch (e) { body = raw; }
    } else {
      const parsed = parseRaw(raw);
      from = from || parsed.from;
      to = to || parsed.to;
      subject = parsed.subject;
      body = parsed.body;
    }
    const item = addEmail(from, to, subject, body);
    return res.status(200).json({ status: "ok", otp: item.otp });
  }
  return res.status(404).json({ error: "tidak dikenal", coba: ["?action=health", "?action=emails", "?action=inbound", "?action=test"] });
};
