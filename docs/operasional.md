# Operasional Docker

[Beranda](../README.md) · [Spesifikasi sistem](sistem.md)

Jalankan perintah PowerShell dari direktori utama proyek. Docker Desktop harus aktif dengan Docker Compose v2 dan container Linux. Seluruh layanan menggunakan satu berkas `.env` di sebelah [compose.yaml](../compose.yaml).

## Konfigurasi awal

Pada instalasi baru, buat `.env` dari [templat](../.env.example). Perintah ini mempertahankan konfigurasi yang sudah ada.

```powershell
if (!(Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
```

| Variabel | Nilai yang diperlukan |
| --- | --- |
| `POSTGRES_PASSWORD` | Kata sandi pemilik database `postgres`. |
| `POSTGRES_APP_PASSWORD` | Kata sandi terpisah untuk akun aplikasi `inori_app`. |
| `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD` | Email administrator awal dan kata sandi 12–128 karakter yang berbeda dari email. |
| `ECOWITT_APPLICATION_KEY`, `ECOWITT_API_KEY`, `ECOWITT_MAC` | Kunci aplikasi, kunci API yang memiliki akses ke stasiun, dan alamat MAC perangkat terdaftar. |

| Pengaturan | Nilai pada templat | Keterangan |
| --- | --- | --- |
| `INORI_PORT` | `3100` | Port lokal untuk browser. |
| `SESSION_HOURS` | `12` | Durasi sesi dalam jam, antara 1 dan 168. |
| `SESSION_COOKIE_SECURE` | `false` | Gunakan `false` untuk HTTP lokal dan `true` untuk HTTPS. |
| `ECOWITT_BASE_URL` | `https://api.ecowitt.net/api/v3` | Alamat HTTPS tanpa kredensial, kueri, atau fragmen. |
| `ECOWITT_POLL_INTERVAL` | `5` | Jeda pemeriksaan dalam detik, antara 5 dan 3600. |

Simpan `.env` hanya di host. Bagikan akses pengguna melalui akun masing-masing. Administrator awal dibuat saat belum ada administrator aktif. Mengganti nilai `BOOTSTRAP_ADMIN_PASSWORD` tidak mengubah kata sandi akun yang sudah dibuat. Kata sandi PostgreSQL juga ditetapkan saat inisialisasi volume.

## Menjalankan dan memeriksa layanan

```powershell
docker compose config --quiet
docker compose up -d --build --wait
docker compose ps
```

1. Pastikan `db`, `backend`, dan `frontend` berstatus `healthy`.
2. Buka [halaman login](http://localhost:3100/login). Sesuaikan port jika `INORI_PORT` berubah.
3. Masuk sebagai Administrator. Periksa **Observed** pada dashboard dan **Station connection** di **Settings**. Status container hanya menunjukkan kesiapan layanan. Waktu pengukuran menunjukkan keterbaruan data stasiun.
4. Buka **User management → Add user**. Pilih **Viewer** untuk pengguna yang memantau dan mengekspor data.

Hanya frontend yang dipublikasikan pada `127.0.0.1`. Untuk akses melalui HTTPS, arahkan reverse proxy di host ke port tersebut dan aktifkan `SESSION_COOKIE_SECURE=true`. Terapkan perubahan `.env` dengan `docker compose up -d --wait`.

## Akun dan volume

Volume `postgres_data` mempertahankan akun dan sesi saat container dibuat ulang. Gunakan `docker compose stop` untuk menghentikan layanan. Opsi `down -v` menghapus volume dan data akun.

### Pencadangan

Contoh berikut menyimpan salinan database di direktori pengguna Windows. Nama berkas menyertakan waktu pencadangan. Lindungi hasilnya karena memuat profil, hash kata sandi, dan metadata sesi.

```powershell
$backup = "inori-accounts-$(Get-Date -Format yyyyMMdd-HHmmss).dump"
docker compose exec -T db pg_dump -U postgres -Fc -f "/tmp/$backup" inori_weather
docker compose exec -T db pg_restore --list "/tmp/$backup"
docker compose cp "db:/tmp/$backup" "$HOME/$backup"
```

### Kompatibilitas volume lama

Volume baru sudah memuat [skema akun](../database/schema.sql) dan [kolom bahasa](../database/migrations/02-user-language.sql). Hanya untuk volume lama yang belum memiliki `station_users.language`, cadangkan akun lalu jalankan migrasi berikut dengan layanan `db` aktif.

```powershell
Get-Content -Raw database/migrations/02-user-language.sql | docker compose exec -T db psql -X -v ON_ERROR_STOP=1 -U postgres -d inori_weather
```

## Diagnosis gangguan

| Gejala | Pemeriksaan |
| --- | --- |
| Halaman login tidak terbuka | Periksa Docker Desktop, status `frontend`, dan port di `.env`. |
| Login berulang kali gagal | Periksa email dan status akun. Setelah lima kegagalan dalam satu jendela 15 menit, tunggu hingga jendela tersebut berakhir. |
| Login berhasil lalu kembali ke halaman login | Cocokkan `SESSION_COOKIE_SECURE` dengan protokol HTTP atau HTTPS yang digunakan. |
| **No observation** | Periksa pesan di dashboard. Pastikan kedua kunci dan MAC sesuai dengan perangkat dan akses Ecowitt. |
| **Stale observation** | Bandingkan waktu **Last observed** dengan waktu unggahan gateway di Ecowitt. Periksa koneksi dan log backend. |
| **Ecowitt archive delayed** | Arsip belum tersedia. Grafik 24 jam dapat tetap menampilkan sampel yang tersimpan di memori. Periksa cakupan sebelum mengekspor. |
| Grafik kosong | Periksa apakah sensor aktif dan memiliki pengukuran pada periode yang dipilih. |

Gunakan log terakhir untuk mengidentifikasi layanan yang bermasalah.

```powershell
docker compose logs --tail 50 backend frontend db
```
