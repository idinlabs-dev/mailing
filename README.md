# Wadah Mail — inbox email pribadi (100% gratis, penampung di Vercel)

Web inbox sederhana, tanpa build step, deploy ke Vercel (statis + 1 serverless function).

## Fitur
- Buat alamat email (nama + domain, default `wadahmail.is-a.dev`)
- Inbox: cari, filter per alamat, buka detail
- OTP otomatis terdeteksi (4–8 digit) dan bisa disalin dengan sekali ketuk
- Tombol "Kirim email tes" — lewat penampung Vercel, OTP 482910
- Pengaturan penampung: URL Vercel, tes koneksi, muat email dari server (poll tiap 30 detik)

## Arsitektur (penampung di Vercel, kayak IdinMail-B)
- **Web + penampung (Vercel, selalu hidup):** UI inbox ini + `api/inbox.js` (satu function: `?action=health` / `?action=emails` / `?action=inbound` / `?action=test`, simpan in-memory maks 500).
- **Cloudflare (jembatan, selalu hidup):** domain `wadahmail.is-a.dev` (klaim gratis via PR is-a-dev/register #63729, NS ke Cloudflare) → Email Routing → Worker → `POST https://mailing-lovat.vercel.app/api/public/inbound` (rewrite ke `api/inbox?action=inbound`) → web baca lewat `?action=emails`.
- Worker memakai header seperti dokumentasi setup idincoeg: `x-inbox-token`, `x-envelope-from`, `x-envelope-to`, body = raw email.
- **Colab TIDAK dipakai lagi sebagai penampung** (diputuskan user 1 Des 2026 19:29 WIB). Colab cuma dipakai belajar server; folder `server/app_email.py` + notebook `Wadah_Mail_Server_Colab.ipynb` disimpan sebagai arsip belajar. Catatan: tunnel trycloudflare anonim sempat gagal provisioning 5x (429) saat dicoba — alasan lain pindah ke Vercel.

## Deploy
1. Push repo ini ke GitHub.
2. Vercel → Add New Project → Import repo → Deploy (tanpa build command, tanpa env; `INBOX_TOKEN` opsional).
3. Buka URL Vercel, buat alamat, klik "Kirim email tes".

## Batasan
- Penyimpanan penampung in-memory (maks 500, hilang kalau instance Vercel dingin/restart). Email juga disalin ke localStorage browser saat dimuat. Bukan untuk email penting jangka panjang.
- Domain `wadahmail.is-a.dev` menunggu PR #63729 di-merge (NS butuh special review, bisa beberapa jam s.d. 3 hari, bisa ditolak).
