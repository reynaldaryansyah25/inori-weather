# INORI Weather Station

Aplikasi monitoring cuaca internal PT Inori Asa Karya. Dashboard, histori, manajemen pengguna, dan preferensi memakai satu API FastAPI. Semua timestamp pada kontrak API memakai Unix seconds UTC. Antarmuka memakai bahasa Inggris.

## Menjalankan demo lokal

Gunakan Node.js 22 dan Python 3.12. Perintah PowerShell berikut dijalankan dari root proyek.

**Terminal backend**

```powershell
Copy-Item .env.example .env
py -3.12 -m venv backend/.venv
backend/.venv/Scripts/python.exe -m pip install -r backend/requirements.txt
backend/.venv/Scripts/python.exe backend/dev.py
```

Jika Python Launcher tidak terpasang, gunakan executable Python 3.12 untuk menggantikan `py -3.12`. Entry point `dev.py` mendengarkan pada loopback port 8000 dan membuat akun demo dalam RAM. Restart proses menghapus akun, sesi, dan preferensi demo.

**Terminal frontend**

```powershell
Set-Location frontend
Copy-Item .env.example .env.local
npm ci
npm run dev
```

Buka [aplikasi lokal](http://127.0.0.1:3000). Login development menyediakan email dan password administrator di formulir. Pilih **Light** atau **Dark** di halaman login atau di bagian bawah navigasi. Browser mengingat pilihan tema saat halaman dibuka kembali. Dashboard memeriksa pembaruan data setiap 60 detik.

| Akun development | Email | Password |
| --- | --- | --- |
| Administrator | `admin@inori.example` | `StationDemo01!` |
| Viewer | `viewer@inori.example` | `StationDemo01!` |

## Struktur

| Lokasi | Tanggung jawab |
| --- | --- |
| `frontend/app/` | Route Next.js untuk login, overview, history, users, settings |
| `frontend/components/` | Navigasi, instrumen cuaca dan visualisasi ECharts |
| `frontend/lib/` | Model TypeScript, klien internal, sesi, format waktu dan konversi satuan |
| `backend/app/main.py` | Kontrak HTTP, pemeriksaan profil aktif dan pembatasan administrator |
| `backend/app/weather.py` | Pemilihan data melalui antarmuka provider, polling, status dan cache RAM |
| `backend/app/ecowitt.py`, `mock.py` | Adapter API V3 dan simulasi deterministik dengan normalisasi yang sama |
| `backend/app/auth.py`, `demo.py` | Supabase Auth dan akun development |
| `database/schema.sql` | Profil PostgreSQL dan provisioning atomik saat akun Supabase dibuat |
| `docs/` | Blueprint, HTML referensi, dan screenshot dashboard |

Browser meminta `/api` pada origin frontend. Next.js meneruskan permintaan ke `BACKEND_URL`. Data yang dipakai grafik, statistik, tabel, dan CSV berasal dari respons histori yang sama. Nilai hilang ditampilkan sebagai dash dan kolom nilai kosong di CSV. Presisi serta satuan CSV mengikuti tampilan.

## Kontrak internal

Semua endpoint berikut memerlukan bearer token dan profil aktif. Spesifikasi OpenAPI beserta schema respons tersedia di [FastAPI docs lokal](http://127.0.0.1:8000/docs).

| Method dan path | Hasil / akses |
| --- | --- |
| `GET /api/weather/current` | `reading` dengan nilai metrik, timestamp per sensor, dan `status`. Nilai `reading` dapat null ketika cache kosong. |
| `GET /api/weather/history?period=24h` | `source`, `period`, `interval_minutes`, dan `rows[{at, values}]`. Periode yang tersedia adalah 24h, 7d, 30d. |
| `GET /api/weather/status` | Sumber, freshness, waktu pengukuran, percobaan poll terakhir, interval dan pesan gangguan. |
| `GET /api/users/me` | Identitas, role dan preferensi akun yang sedang masuk. |
| `GET /api/users` | Semua profil. Memerlukan administrator. |
| `POST /api/users` | Buat akun dari `full_name`, `email`, `password` dan `role`. Mengembalikan 201. Memerlukan administrator. |
| `PATCH /api/users/{id}` | Pengguna dapat mengubah `timezone` dan `units` sendiri. Administrator dapat mengatur `role` dan `is_active` akun lain. |

Suhu menggunakan °C, kelembapan %, angin km/h dan derajat dari utara, curah hujan mm, intensitas mm/h, tekanan hPa, serta radiasi W/m². “Wind from” di bawah kompas menunjukkan arah asal angin. Statistik arah angin memakai rata-rata sirkular.

Kunci `rain` adalah akumulasi sejak tengah malam stasiun. Grafik mencakup hari ini dan enam hari sebelumnya, masing-masing memakai nilai tertinggi yang teramati. Nama hari dan penanda **Today** mengikuti WIB pada semua pilihan zona waktu. Hari tanpa observasi ditandai dengan dash.

Jam WIB dan JST di header menunjukkan waktu saat ini. Di samping “Observed”, dashboard menampilkan usia pembacaan sejak waktu pengukuran. Untuk data terlambat, usia ditampilkan dengan warna amber.

## Mengaktifkan Supabase Auth

1. Pada proyek Supabase, nonaktifkan pendaftaran pengguna baru dari aplikasi publik di pengaturan Auth. Jalankan `database/schema.sql` satu kali pada PostgreSQL proyek. Tabel `public.profiles` hanya dapat diakses melalui backend dengan hak layanan. Trigger mengambil hak akses dari metadata administratif Supabase.
2. Buat akun admin pertama melalui Supabase Dashboard. Pada baris `public.profiles` dengan ID akun tersebut, set `role = 'admin'` dan `is_active = true`. Akun yang sudah ada saat migrasi mendapatkan profil awal nonaktif.
3. Isi `SUPABASE_URL` dan `SUPABASE_SERVICE_ROLE_KEY` di environment backend. Isi `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` pada frontend. Gunakan publishable/anon key untuk browser. Set `NEXT_PUBLIC_DEMO_SESSION=false` untuk memakai Supabase saat development.
4. Jalankan entry point backend produksi dari folder `backend`. Sesuaikan `BACKEND_URL` sebelum membangun frontend. Sajikan frontend melalui HTTPS pada deployment.

```powershell
Set-Location backend
.venv/Scripts/python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers 1
```

```powershell
Set-Location frontend
npm ci
npm run build
npm run start
```

Build produksi memakai Supabase untuk login. Endpoint login demo hanya dipasang oleh `backend/dev.py`. Backend produksi memverifikasi token ke Supabase Auth, lalu membaca profil pada setiap permintaan. Pengubahan status akun berlaku pada permintaan berikutnya. Administrator membuat akun dengan password awal melalui User management dan menyampaikannya kepada pemilik akun melalui kanal internal perusahaan.

## Deployment untuk tim

Gunakan branch `main` dari repo privat `reynaldaryansyah25/inori-weather` untuk kedua layanan. Siapkan Supabase terlebih dahulu agar frontend dan backend memakai proyek Auth yang sama.

1. **Supabase.** Buat proyek khusus `inori-weather`. Aktifkan Email dan matikan **Allow new users to sign up**. Pastikan Data API aktif dan skema `public` tersedia untuk PostgREST. Jalankan `database/schema.sql` satu kali di SQL Editor proyek baru. Di **Authentication → Users**, buat akun email/password administrator pertama dengan email terkonfirmasi. Salin UID akun tersebut dan jalankan perintah berikut setelah mengganti `<uid-admin>`. Pastikan hasilnya satu profil dengan email administrator yang benar.

   ```sql
   update public.profiles
   set role = 'admin', is_active = true
   where id = '<uid-admin>'::uuid
   returning email, role, is_active;
   ```

2. **Render.** Pilih **New → Blueprint**, hubungkan repo privat, lalu pilih branch `main`. Konfigurasi di `render.yaml` menjalankan FastAPI dari `backend/` pada paket Free di Singapura. Isi `SUPABASE_URL` dengan Project URL dan `SUPABASE_SERVICE_ROLE_KEY` dengan secret key server dari proyek Supabase. Simpan keduanya di Render. Blueprint sudah memilih `WEATHER_PROVIDER=mock`. Setelah status **Live**, salin URL HTTPS service. Akses tanpa sesi ke `/api/weather/current` harus mengembalikan HTTP 401.

3. **Frontend di Render.** Buat Blueprint kedua dari repo dan branch yang sama. Beri nama `inori-weather-frontend` dan isi **Blueprint Path** dengan `render-frontend.yaml`. Pada ringkasan, pastikan service yang akan dibuat adalah `inori-weather`. Isi `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` dengan publishable key dari proyek Supabase yang sama. Blueprint menjalankan Next.js sebagai Node web service di Singapura dengan health check `/login`. Perubahan konfigurasi frontend memerlukan build dan deploy ulang.

   Untuk deployment Vercel di kemudian hari, impor repo ke tim perusahaan, gunakan preset **Next.js**, Root Directory `frontend`, Node.js `22.x`, dan branch produksi `main`. Isi konfigurasi produksi yang sama.

   | Variabel frontend | Nilai |
   | --- | --- |
   | `BACKEND_URL` | URL HTTPS Render tanpa garis miring terakhir |
   | `NEXT_PUBLIC_SUPABASE_URL` | Project URL Supabase yang sama dengan Render |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key Supabase untuk browser |
   | `NEXT_PUBLIC_DEMO_SESSION` | `false` |

4. **Uji akses tim.** Buka `/login` pada domain frontend dan masuk sebagai administrator. Buat akun **Viewer** aktif di **User management**. Di jendela privat, masuk dengan akun Viewer dan periksa dashboard bertanda **DEMO DATA** serta grafik **Historical data**. Setelah logout, dashboard harus meminta login kembali. Kredensial Ecowitt dapat tetap kosong selama simulasi.

Referensi penyedia layanan tersedia di [Render Blueprints](https://render.com/docs/blueprint-spec), [Vercel monorepos](https://vercel.com/docs/monorepos), dan [Supabase API keys](https://supabase.com/docs/guides/getting-started/api-keys).

## Menghubungkan Ecowitt

Autentikasi dan sumber cuaca dikonfigurasi terpisah. `WEATHER_PROVIDER=mock` memakai simulasi lokal dan menampilkan **DEMO DATA**, termasuk pada CSV. Untuk memulai integrasi perangkat:

1. Konfirmasi model sensor, gateway, zona waktu perangkat dan channel yang tersedia. Identitas GW1100 / WS69 di dashboard mengikuti blueprint.
2. Isi `ECOWITT_APPLICATION_KEY`, `ECOWITT_API_KEY`, dan `ECOWITT_MAC` di environment backend. Gunakan `ECOWITT_BASE_URL=https://api.ecowitt.net/api/v3`. Nilai awal `ECOWITT_POLL_INTERVAL` adalah 60 detik.
3. Set `WEATHER_PROVIDER=ecowitt` dan restart FastAPI. Provider memeriksa kelengkapan kredensial sebelum melakukan request. Satu proses berbagi cache dan pembatas satu request per detik untuk polling serta histori.
4. Setelah login, bandingkan waktu pengukuran, unit, dan nilai dengan Ecowitt Cloud. Periksa periode 24h, 7d, dan 30d. Adapter memakai resolusi 5 menit, 30 menit, dan 4 jam sesuai batas History API. [Dokumentasi real-time](https://doctest.ecowitt.net/device-data-api/getting-device-real-time-data) · [Dokumentasi histori](https://doctest.ecowitt.net/device-data-api/getting-device-history-data)

Poll yang gagal mempertahankan observasi terakhir dan menandainya stale. Interval percobaan berikutnya bertambah hingga delapan kali interval normal. Observasi juga menjadi stale jika usianya melewati nilai terbesar antara sepuluh menit dan tiga interval poll. Riwayat disimpan sementara per periode dalam RAM dan dimuat saat diperlukan. Saat provider riil gagal, API menyampaikan gangguan. PostgreSQL menyimpan data pengguna saja.

## Validasi

```powershell
Set-Location frontend
npm run lint
npm run typecheck
npm run build
```

```powershell
Set-Location backend
.venv/Scripts/python.exe -m unittest discover -s tests -v
.venv/Scripts/python.exe -m pip install ruff
.venv/Scripts/ruff.exe check .
```

Pengujian backend mencakup otorisasi, pencabutan akses, session logout, kontrak histori, cache, timestamp simulasi, parameter hilang, serta konfigurasi Ecowitt kosong. Screenshot dashboard hasil Playwright tersedia di `docs/screenshots/`. Pengujian perangkat dan proyek Supabase perusahaan memerlukan kredensial perusahaan.
