# Panduan Setup Firebase — Main Online dari Mana Saja

Tujuan: mode **vs Friend (online)** bisa dipakai di **jaringan berbeda** (Wi-Fi rumah ↔ data seluler, beda rumah, beda kota).
Waktu: ±10–15 menit, sekali saja. Biaya: **gratis** (paket Spark, tanpa kartu kredit).

> Kenapa perlu? Tanpa Firebase, HP mencoba tersambung **langsung** satu sama lain (PeerJS/WebRTC). Itu sering gagal di jaringan seluler Indonesia (CGNAT). Dengan Firebase, kedua HP cukup tersambung ke server Google lewat koneksi web biasa, jadi hampir selalu tembus.

---

## Langkah 1 — Buat project

1. Buka <https://console.firebase.google.com> dan login dengan akun Google.
2. Klik **Create a project** (atau **Add project**).
3. Nama project: `my-chess-analyzer` (bebas). Lanjut.
4. **Google Analytics**: matikan (tidak diperlukan). Klik **Create project**, tunggu, lalu **Continue**.

## Langkah 2 — Nyalakan login "Anonymous"

Pemain tidak perlu membuat akun. Aplikasi login sebagai "tamu anonim", supaya database hanya bisa diakses dari aplikasi.

1. Menu kiri: **Security → Authentication**, klik **Get started**.
2. Tab **Sign-in method** → pilih **Anonymous** → aktifkan (**Enable**) → **Save**.

## Langkah 3 — Buat Realtime Database + pasang aturan keamanan

1. Menu kiri: **Databases & Storage → Realtime Database** → **Create database**.
2. Lokasi: **Singapore (asia-southeast1)**, paling dekat dengan Indonesia. ⚠️ Lokasi tidak bisa diganti nanti.
3. Mode keamanan: pilih **Start in locked mode** → **Enable**.
4. Buka tab **Rules**. Hapus semua isinya, lalu tempel **seluruh isi** file `firebase-database.rules.json` dari proyek ini. Klik **Publish**.

Aturan ini memastikan:
- hanya aplikasi (yang sudah login anonim) yang bisa membaca/menulis;
- tidak ada yang bisa melihat daftar semua ruang (kode ruang tidak bisa diintip);
- hanya pembuat ruang yang bisa menghapus ruangnya;
- pesan langkah tidak bisa diubah setelah dikirim, dan ukurannya dibatasi.

## Langkah 4 — Daftarkan aplikasi web dan salin config

1. Klik ikon ⚙️ (di samping "Project Overview") → **Project settings**.
2. Bagian **Your apps** → klik ikon **`</>`** (Web).
3. Nickname: `chess-web`. **Jangan** centang Firebase Hosting. Klik **Register app**.
4. Akan muncul kode berisi `const firebaseConfig = { ... };`. **Salin bagian itu.**
   Pastikan ada baris **`databaseURL`** (bentuknya `https://...asia-southeast1.firebasedatabase.app`). Kalau tidak ada, berarti Langkah 3 belum selesai: kembali ke Project settings dan salin ulang config-nya.

> Config ini **bukan rahasia**. Aman ada di kode publik GitHub, karena yang melindungi data adalah aturan dari Langkah 3.

## Langkah 5 — Masukkan config ke aplikasi

Pilih **salah satu**:

### A. Permanen (disarankan): semua HP otomatis bisa
1. Buka file `src/firebaseConfig.ts`.
2. Ganti baris `export const firebaseConfig: FirebaseWebConfig | null = null;` menjadi:
   ```ts
   export const firebaseConfig: FirebaseWebConfig | null = {
     apiKey: "....",
     authDomain: "....firebaseapp.com",
     databaseURL: "https://....asia-southeast1.firebasedatabase.app",
     projectId: "....",
     appId: "....",
   };
   ```
   (salin nilainya dari Langkah 4; `storageBucket` dan `messagingSenderId` boleh ikut, boleh juga tidak).
3. Jalankan `npm run build`, lalu unggah isi folder `dist` ke GitHub seperti biasa. Untuk versi satu file: `npm run build:single`, lalu unggah `dist-single/my-chess-analyzer.html` dengan nama `index.html`.

### B. Cepat untuk mencoba: tanpa build ulang
1. Di **setiap HP**, buka aplikasi → **Play → vs Friend (online)** → kartu **Connection** di bawah → **Settings**.
2. Tempel config dari Langkah 4 → **Save on this device**. Halaman akan reload.
3. Ulangi di HP satunya (harus config yang sama).

## Langkah 6 — Cek

Di halaman **vs Friend**, kartu bawah harus menampilkan:
🟢 **Connection: Firebase (my-chess-analyzer) — works on any network**

Lalu coba: HP Anda pakai Wi-Fi, HP anak pakai **data seluler** → **Create room** → anak **Join** dengan kode.

---

## Kalau ada pesan error

| Pesan di aplikasi | Artinya | Solusi |
|---|---|---|
| *turn on "Anonymous" sign-in* | Langkah 2 belum | Aktifkan Anonymous di Authentication |
| *Firebase refused access… security rules* | Aturan belum dipublikasikan atau salah tempel | Ulangi Langkah 3 nomor 4 (salin seluruh isi file) |
| *databaseURL is missing* | Database belum dibuat waktu config disalin | Selesaikan Langkah 3, salin ulang config |
| *Room not found* | Kode salah, atau pembuat ruang sudah menekan **Leave** | Cek kode; buat ruang baru |
| *No internet connection* | HP tidak online | Cek sinyal/Wi-Fi |

## Catatan

- **Kuota gratis** (paket Spark) jauh lebih dari cukup untuk keluarga: satu langkah catur hanya ±100 byte.
- Ruang yang sudah tidak dipakai bisa dihapus otomatis kalau pembuat ruang menekan **Leave**. Sisa ruang lama boleh dibiarkan (sangat kecil) atau dihapus manual di **Realtime Database → Data**.
- Tidak ada data pribadi yang disimpan: hanya nama panggilan yang diketik di aplikasi dan langkah-langkah catur.
- Opsional (lebih aman): batasi API key hanya untuk situs Anda di Google Cloud Console → *APIs & Services → Credentials* → API key → *Website restrictions* → `https://rahwira.github.io/*`. Kalau melakukan ini, tambahkan juga `http://localhost:4173/*` supaya tes di laptop tetap jalan.
