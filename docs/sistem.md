# Spesifikasi sistem

[Beranda](../README.md) · [Operasional Docker](operasional.md)

## Arsitektur

Satu instalasi memantau satu stasiun sesuai `ECOWITT_MAC`. Browser mengakses Next.js pada satu alamat. Next.js meneruskan permintaan `/api` ke FastAPI di jaringan internal Docker. Hanya backend yang menerima kredensial Ecowitt.

```mermaid
flowchart LR
    Browser[Browser] -->|localhost 3100| UI[Next.js]
    UI -->|API internal| API[FastAPI]
    API -->|Akun dan sesi| DB[(PostgreSQL 17)]
    API -->|HTTPS| Cloud[Ecowitt Cloud API v3]
    WS[WS69] --> GW[GW1100]
    GW -->|Unggahan stasiun| Cloud
```

| Komponen | Tanggung jawab |
| --- | --- |
| [Frontend](../frontend/) | Next.js, TypeScript, Tailwind CSS, dan Apache ECharts untuk antarmuka, konversi satuan, grafik, serta ekspor CSV. |
| [Backend](../backend/app/) | FastAPI untuk autentikasi, hak akses, pengambilan data Ecowitt, dan penyimpanan sementara di memori. |
| [Database](../database/) | PostgreSQL menyimpan akun, preferensi, serta sesi di volume `postgres_data`. |
| [Docker Compose](../compose.yaml) | Mengatur koneksi layanan, konfigurasi, volume, dan pemeriksaan kesehatan. |

## Pengukuran dan riwayat

[Klien Ecowitt](../backend/app/ecowitt.py) membaca `device/real_time` dan `device/history`. API internal menggunakan detik Unix dalam UTC dan satuan metrik. Waktu pengukuran setiap sensor tersedia pada `measured_at`. Waktu utama `at` mengikuti pengukuran valid yang paling baru.

| Kelompok | Parameter API | Satuan metrik |
| --- | --- | --- |
| Luar ruangan | `temperature`, `humidity`, `dew` | °C, %, °C |
| Dalam ruangan | `indoor`, `indoorHumidity` | °C, % |
| Angin | `wind`, `gust`, `direction` | km/h, km/h, ° |
| Hujan | `rain`, `rate` | mm, mm/jam |
| Tekanan relatif dan absolut | `pressure`, `absolute` | hPa |
| Radiasi matahari dan indeks UV | `solar`, `uv` | W/m², indeks tanpa satuan |

[Layanan cuaca](../backend/app/weather.py) memeriksa data terbaru setiap 5 detik secara bawaan. Browser menunggu hasil pemeriksaan berikutnya melalui `after_attempt`. Jika isi pengukuran berubah, `history_revision` memicu pembaruan grafik 24 jam. Semua pengguna berbagi hasil pemeriksaan pada proses backend yang sama.

| Periode | Resolusi arsip | Cakupan |
| --- | --- | --- |
| `24h` | 5 menit | Arsip dan sampel langsung sesuai waktu sensor. Sampel langsung menggantikan nilai arsip untuk parameter yang sama dalam interval terkait. |
| `7d` | 30 menit | Arsip tujuh hari dari Ecowitt. |
| `30d` | 4 jam | Arsip tiga puluh hari dari Ecowitt. |

Backend menyimpan arsip selama 60 detik dan sampel langsung hingga 24 jam di memori. Saat backend dimulai ulang, grafik mengambil kembali arsip Ecowitt. Sampel beresolusi lebih rapat terkumpul lagi sejak proses dimulai. PostgreSQL tidak menyimpan pengukuran cuaca.

### Keterbaruan data

| Status API | Arti |
| --- | --- |
| `empty` | Backend masih menunggu pengukuran pertama. |
| `fresh` | Pengukuran terakhir tersedia dan masih dalam batas usia. |
| `stale` | Pemeriksaan gagal setelah ada data valid, atau usia pengukuran melebihi batas yang lebih besar antara 10 menit dan tiga kali interval pemeriksaan. |
| `error` | Pemeriksaan gagal sebelum backend menerima data valid. |

Setelah kegagalan berturut-turut, jeda pemeriksaan naik menjadi 2, 4, lalu 8 kali interval normal. Setelah berhasil, jeda kembali normal. Ketika arsip 24 jam gagal dimuat, `archive_error` menjelaskan gangguan jika sampel langsung masih tersedia.

### Statistik dan ekspor

Sebagian besar parameter menampilkan minimum, rata-rata, dan maksimum dari nilai valid. Arah angin menggunakan rata-rata melingkar agar 359° dan 1° terbaca dekat utara. Untuk hujan kumulatif, ringkasan memuat nilai terendah, terbaru, dan puncak akumulasi.

CSV memuat waktu UTC dalam format ISO 8601, waktu lokal, kode parameter, nilai, satuan pilihan akun, dan sumber. Kolom nilai kosong menunjukkan data yang tidak tersedia. Nama kolom dan titik desimal tetap sama saat bahasa berubah.

## ERD PostgreSQL

Satu akun dapat memiliki nol atau lebih sesi. Setiap sesi terkait tepat satu akun melalui `station_sessions.user_id`. Sumber skema adalah [schema.sql](../database/schema.sql) dan [migrasi bahasa](../database/migrations/02-user-language.sql).

```mermaid
erDiagram
    station_users ||--o{ station_sessions : memiliki
    station_users {
        uuid id PK
        text email UK
        text password_hash
        text full_name
        text role
        boolean is_active
        text timezone
        text units
        text language
        integer failed_logins
        timestamptz login_window_at
        timestamptz created_at
    }
    station_sessions {
        bytea token_digest PK
        uuid user_id FK
        timestamptz expires_at
    }
```

| Preferensi akun | Nilai awal | Pilihan |
| --- | --- | --- |
| `language` | `en` | `en`, `id`, `ja` |
| `timezone` | `Asia/Jakarta` | `Asia/Jakarta`, `Asia/Tokyo`, `UTC` |
| `units` | `metric` | `metric`, `imperial` |

Tema tersimpan pada cookie `inori-theme` di browser. Preferensi akun mengikuti pengguna ketika masuk dari perangkat lain.

## Akses dan API internal

[FastAPI](../backend/app/main.py) menggunakan [model permintaan dan respons](../backend/app/models.py) serta [layanan akun](../backend/app/auth.py). Kata sandi disimpan sebagai hash Argon2id. Browser menerima cookie sesi `inori_session` dengan `HttpOnly`, `SameSite=Strict`, dan cakupan `/api`. Database menyimpan digest SHA-256 token sesi.

Semua permintaan `POST` dan `PATCH` menyertakan header `X-Requested-With: XMLHttpRequest`. Endpoint cuaca dan akun memerlukan sesi aktif.

| Metode dan rute | Perilaku |
| --- | --- |
| `POST /api/auth/login` | Memeriksa `email` dan `password`, menetapkan cookie, lalu mengembalikan profil. |
| `POST /api/auth/logout` | Mengakhiri sesi browser dan menghapus cookie. Respons `204`. |
| `GET /api/users/me` | Mengembalikan profil, peran, dan preferensi akun aktif. |
| `GET /api/users` | Daftar pengguna untuk Administrator. |
| `POST /api/users` | Administrator membuat akun dengan `email`, `full_name`, `password`, dan `role`. Peran awal `viewer`. Respons `201`. |
| `PATCH /api/users/{id}` | Pengguna memperbarui preferensi sendiri. Administrator dapat mengubah peran dan status akun lain. |
| `GET /api/weather/current` | Pembacaan, status, dan versi riwayat. Bila `after_attempt` sama dengan `last_attempt`, permintaan menunggu pemeriksaan berikutnya hingga 20 detik. |
| `GET /api/weather/status` | Status, waktu pengamatan, percobaan terakhir, interval, dan pesan gangguan. |
| `GET /api/weather/history` | `period` menerima `24h` sebagai nilai awal, `7d`, atau `30d`. Hasil berisi baris pengukuran berurutan, resolusi arsip, dan waktu awal sampel langsung bila tersedia. |

Menonaktifkan akun mengakhiri seluruh sesinya. Administrator tidak dapat menonaktifkan atau mengubah perannya sendiri. Sistem mempertahankan setidaknya satu administrator aktif.
