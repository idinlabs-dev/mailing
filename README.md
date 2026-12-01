# Wadah Mail — inbox email pribadi (on-demand Colab)

Web inbox sederhana, tanpa build step, deploy statis ke Vercel.

## Fitur
- Buat alamat email (nama + domain, domain bisa diubah di Pengaturan — isi domain baru setelah dibeli)
- Inbox: simpan di localStorage, cari, filter per alamat, buka detail
- OTP otomatis terdeteksi (4–8 digit) dan bisa disalin dengan sekali ketuk
- Tombol "Kirim email tes" buat coba UI tanpa server
- Pengaturan server Colab: isi URL tunnel trycloudflare, tes koneksi `/health`, muat email dari server (`GET /emails`, poll tiap 15 detik)

## Arsitektur (on-demand)
- **Web (Vercel, selalu hidup):** UI inbox ini saja.
- **Server (Colab, on-demand):** wadah yang nampung email, lihat `server/app_email.py`.
  Alur email nanti: domain baru → Cloudflare Email Routing (akun Cloudflare BARU, terpisah dari idincoeg.my.id) → Worker → `POST {server}/inbound` → `GET /emails` dibaca web ini.
- Worker memakai header seperti dokumentasi setup idincoeg: `x-inbox-token`, `x-envelope-from`, `x-envelope-to`, body = raw email.

## Deploy
1. Push repo ini ke GitHub.
2. Vercel → Add New Project → Import repo → Deploy (tanpa build command, tanpa env).
3. Buka URL Vercel, buat alamat, klik "Kirim email tes".

## Batasan
- Colab bukan server 24 jam. Run dulu sebelum minta OTP, kalau server mati email yang masuk saat itu tidak ketampung.
- URL trycloudflare ganti tiap run — update URL server di Pengaturan tiap run, kecuali nanti pakai Named Tunnel dengan URL tetap di domain baru.
- Email tersimpan di localStorage browser + memori server Colab (maks 500 di server). Bukan untuk email penting jangka panjang.
