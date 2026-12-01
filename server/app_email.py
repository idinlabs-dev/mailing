"""
Wadah Mail — server email on-demand di Colab.
Jalanin di Colab (CPU cukup):
  !pip install -q fastapi uvicorn
  lalu jalankan cell yang menjalankan uvicorn app:app --port 8000
  dan tunnel cloudflared seperti di notebook Belajar Server.

Endpoint:
  GET  /            -> info server
  GET  /health      -> {"status": "ok"}
  POST /inbound     -> Worker Cloudflare kirim raw email ke sini.
                       Header: x-inbox-token, x-envelope-from, x-envelope-to
                       Body: raw email (atau JSON {from,to,subject,body})
  GET  /emails      -> daftar email yang ketampung (maks 500, terbaru terakhir)
  POST /test-email  -> bikin email tes (buat coba tanpa Cloudflare)
"""
import re
from datetime import datetime
from email import policy
from email.parser import BytesParser
from fastapi import FastAPI, Request

app = FastAPI(title="Wadah Mail Server")
EMAILS = []
MAX_EMAILS = 500
INBOX_TOKEN = ""  # isi di Colab dengan token yang sama seperti di Worker, kalau mau dikunci


def extract_otp(text: str):
    m = re.search(r"\b\d{4,8}\b", text or "")
    return m.group(0) if m else None


def store_email(from_, to_, subject, body):
    item = {
        "from": from_ or "",
        "to": to_ or "",
        "subject": subject or "",
        "body": body or "",
        "otp": extract_otp((body or "") + " " + (subject or "")),
        "date": datetime.now().isoformat(),
        "read": False,
    }
    EMAILS.append(item)
    if len(EMAILS) > MAX_EMAILS:
        del EMAILS[: len(EMAILS) - MAX_EMAILS]
    return item


@app.get("/")
def root():
    return {"pesan": "Wadah Mail hidup", "emails": len(EMAILS), "coba": ["/health", "/emails"]}


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/emails")
def list_emails():
    return {"emails": EMAILS}


@app.post("/inbound")
async def inbound(request: Request):
    token = request.headers.get("x-inbox-token", "")
    if INBOX_TOKEN and token != INBOX_TOKEN:
        return {"error": "token salah"}, 403
    raw = await request.body()
    from_ = request.headers.get("x-envelope-from", "")
    to_ = request.headers.get("x-envelope-to", "")
    subject, body = "", ""
    # Coba parse sebagai email mentah; kalau gagal, anggap JSON / teks biasa
    try:
        msg = BytesParser(policy=policy.default).parsebytes(raw)
        subject = str(msg.get("Subject", "") or "")
        from_ = from_ or str(msg.get("From", "") or "")
        to_ = to_ or str(msg.get("To", "") or "")
        if msg.is_multipart():
            parts = []
            for part in msg.walk():
                if part.get_content_type() == "text/plain":
                    try:
                        parts.append(part.get_content())
                    except Exception:
                        pass
            body = "\n".join(parts)
        else:
            try:
                body = msg.get_content()
            except Exception:
                body = raw.decode("utf-8", "ignore")
    except Exception:
        try:
            data = await request.json()
            from_ = from_ or data.get("from", "")
            to_ = to_ or data.get("to", "")
            subject = data.get("subject", "")
            body = data.get("body", "")
        except Exception:
            body = raw.decode("utf-8", "ignore")
    item = store_email(from_, to_, subject, body)
    return {"status": "ok", "otp": item["otp"]}


@app.post("/test-email")
async def test_email(request: Request):
    data = await request.json() if request.headers.get("content-type", "").startswith("application/json") else {}
    item = store_email(
        data.get("from", "noreply@contoh.com"),
        data.get("to", "tes@domain-baru.my.id"),
        data.get("subject", "Kode verifikasi lo"),
        data.get("body", "Halo, kode verifikasi lo adalah 482910. Jangan dibagikan ke siapa pun."),
    )
    return {"status": "ok", "email": item}
