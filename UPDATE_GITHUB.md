# Cara update GitHub (kode + situs web sekaligus)

Repo: https://github.com/rahwira/my-chess-analyzer · Situs: https://rahwira.github.io/my-chess-analyzer/

## Sekali saja (pertama kali)
1. Buka repo di GitHub → **Settings → Pages**.
2. Di **Build and deployment → Source**, pilih **GitHub Actions**.

## Setiap kali update
1. Di halaman repo: **Add file → Upload files**.
2. Seret **semua isi** folder ini ke sana (termasuk folder `.github`), lalu klik **Commit changes** ke `main`.
3. Buka tab **Actions**: tunggu "Deploy to GitHub Pages" sampai centang hijau (±2 menit).
4. Situs langsung terbarui. Di HP yang sudah memasang aplikasinya: tutup lalu buka lagi (kadang 2x).

GitHub akan otomatis: memasang paket, mengambil mesin Stockfish, menjalankan tes, membangun aplikasi, lalu menerbitkannya.
Kalau tes gagal, situs lama tetap tayang (tidak rusak).

## Catatan
- Folder `.github` tidak terlihat di Mac Finder: tekan **Cmd+Shift+.** untuk menampilkannya.
- Jangan unggah folder `node_modules` atau `dist` (sudah diatur di `.gitignore`).
- File hasil build lama di repo (misalnya folder `assets/`, `stockfish/`, `sw.js`, `workbox-*.js`, `manifest.webmanifest`, `my-chess-analyzer.html`) boleh dihapus; setelah memakai GitHub Actions, file itu tidak dipakai lagi.
