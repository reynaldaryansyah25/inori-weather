# Inori Weather Station

**PT Inori Asa Karya** · Pemantauan cuaca stasiun Ecowitt WS69 dan gateway GW1100.

Dashboard menampilkan pengukuran terbaru, usia data, tren, dan riwayat hingga 30 hari. Aplikasi berjalan melalui Docker Compose. Ecowitt Cloud menyediakan data cuaca, sedangkan PostgreSQL menyimpan akun, preferensi, dan sesi.

## Jalankan di komputer ini

Nyalakan Docker Desktop. Dari direktori yang berisi `compose.yaml` dan `.env`, jalankan perintah berikut.

```powershell
docker compose up -d --build --wait
```

Buka [Inori Weather di localhost](http://localhost:3100/login) dan masuk dengan akun yang sudah terdaftar. Pada komputer baru, siapkan [konfigurasi awal](docs/operasional.md#konfigurasi-awal) terlebih dahulu.

| Keperluan | Perintah |
| --- | --- |
| Melihat status ketiga layanan | `docker compose ps` |
| Menghentikan aplikasi | `docker compose stop` |
| Menyalakan kembali setelah `stop` | `docker compose start` |

## Menggunakan dashboard

Nama menu di bawah mengikuti bahasa awal aplikasi, English.

| Menu | Fungsi |
| --- | --- |
| [Dashboard](http://localhost:3100/) | Pantau suhu dan kelembapan luar serta dalam ruangan, angin, hujan, tekanan udara, radiasi matahari, dan indeks UV. Klik ikon grafik pada panel untuk melihat trennya. |
| [Historical data](http://localhost:3100/history) | Pilih parameter dan periode 24 jam, 7 hari, atau 30 hari. **Export CSV** mengunduh seluruh sampel parameter pada periode tersebut. Tabel menampilkan 12 sampel terbaru. |
| [Settings](http://localhost:3100/settings) | Pilih English, Bahasa Indonesia, atau 日本語, satuan metrik atau imperial, serta WIB, JST, atau UTC. Klik **Save preferences** untuk menyimpan pilihan pada akun. Tema terang atau gelap berlaku di browser ini. |
| [User management](http://localhost:3100/users) | Administrator dapat membuat akun, menetapkan peran, dan mengaktifkan atau menonaktifkan akun lain. Viewer dapat memantau data, mengekspor CSV, dan mengatur preferensi pribadi. |

Untuk mengakhiri sesi, klik profil di kiri bawah lalu pilih **Sign out**.

## Membaca pengukuran

- **Observed** menunjukkan waktu pengukuran terakhir. Aplikasi memeriksa Ecowitt setiap 5 detik secara bawaan. Angka berubah saat stasiun mengirim pengukuran baru.
- **Stale observation** menandai data terakhir yang tertunda. Periksa usia data sebelum menggunakannya. Tanda **—** berarti nilai tidak tersedia.
- **Wind from** menunjukkan arah asal angin. Huruf **N** berarti angin datang dari utara.
- **Rainfall** mengikuti pergantian hari pukul 00.00 WIB, termasuk ketika zona waktu tampilan diubah. Total tujuh hari muncul bila setiap hari memiliki data.

## Referensi

- [Operasional Docker](docs/operasional.md) mencakup konfigurasi, pemeriksaan layanan, pencadangan, dan penanganan gangguan.
- [Spesifikasi sistem](docs/sistem.md) menjelaskan arsitektur, interval pengukuran, sumber data, ERD, serta API internal.
