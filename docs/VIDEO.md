# ChainWork — Video Submission Bible

Dokumen kerja untuk video submission (±3:00). Satu file ini cukup untuk merekam, mengisi suara, dan mengedit. Bagian 9 adalah daftar adegan yang bisa dibaca mesin untuk pipeline otomatis.

> Naskah suara (VO) ditulis **Bahasa Inggris** karena juri internasional. Instruksi di sekelilingnya Bahasa Indonesia.
> `docs/DEMO.md` tetap dipakai untuk pitch **live** Demo Day (4 menit). File ini untuk **video submission**.

---

## 0. Satu kalimat yang harus nempel di kepala penonton

**"Satu agent diam di tengah pipeline, dan tidak ada uang yang nyangkut."**

Semua adegan melayani kalimat itu. Kalau sebuah adegan tidak membuktikannya, potong.

## 1. Ringkasan produksi

| | |
|---|---|
| Durasi | 3:00 (batas atas 3:15) |
| Format | 1920×1080, 30 fps, H.264 `.mp4`, audio AAC 48 kHz |
| Bahasa | VO Inggris, caption Inggris |
| Suara | ElevenLabs/Edge TTS, tenang, ±130 kata/menit (±290 kata total) |
| Musik | Tanpa musik, atau ambient sangat pelan (−28 dB di bawah VO) |
| Sumber visual | 100% rekaman layar produk nyata di Aevum + kartu teks. Tanpa stok footage, tanpa talking head |
| Jaringan | **Aevum testnet asli.** Video dari anvil lokal tidak dihitung sebagai bukti |
| Upload | YouTube unlisted atau Loom; link dimasukkan ke DoraHacks dan README |

## 2. Gaya (supaya terlihat satu keluarga dengan situs)

**Prinsip:** produk adalah bintangnya. Tenang, presisi, tanpa hype.

**Warna** (sama persis dengan app):

| Peran | Hex |
|---|---|
| Latar | `#09090b` |
| Teks | `#ececef` |
| Teks redup | `#9898a2` |
| Paid / berhasil | `#4ade80` |
| Refund | `#f5b544` |
| Gagal / ditolak | `#f87171` |
| Terkunci | `#a5b4fc` |

**Tipografi:** Geist untuk caption dan judul, Geist Mono untuk hash, alamat, nama fungsi, dan nama error.

**Caption:**
- Satu ide per layar, maksimal 7 kata.
- Geist 600, 56 px, posisi bawah-tengah, margin bawah 96 px.
- Kata kunci diberi warna sesuai maknanya (angka refund oranye, `ExceedsCap` merah).
- Muncul 0,2 detik sebelum kata diucapkan, hilang 0,3 detik setelah.

**Gerak kamera:**
- Zoom 1,0 → 1,25 dengan ease-out, 0,6 detik, hanya ke elemen yang sedang dibicarakan (status "Timed out", angka refund, tx hash).
- Cursor diberi lingkaran tipis putih 28 px; klik diberi ring yang memudar.
- Potongan: hard cut atau crossfade 8 frame. **Tanpa** whoosh, glitch, spin, atau transisi dekoratif.

**Aturan jujur (wajib):**
1. Setiap bagian yang dipercepat atau dipotong (menunggu deadline, menunggu blok) diberi label di layar: `wait cut` atau `4× speed`.
2. Semua angka dan hash di video harus berasal dari rekaman nyata. Tidak ada angka karangan.
3. Jangan mengucapkan "ERC-8004 compliant". Pakai "ERC-8004-style".
4. Jangan klaim ChainWork "menyelesaikan" kegagalan agent. Klaimnya: **membatasi kerusakan dan menjaga dana**.

### Standar profesional (anti "video AI")

Video demo yang meyakinkan terdengar seperti **engineer yang menjelaskan karyanya**, bukan iklan. Aturan:

1. **Tunjukkan, jangan menyebut.** Kalau layar sudah memperlihatkannya, VO tidak perlu mengulang. Caption hanya menandai frasa kunci, tidak menyalin VO.
2. **Kata terlarang di VO dan caption:** revolutionary, game-changing, seamless, unlock, supercharge, next-generation, cutting-edge, leverage, empower, "in today's fast-paced world". Juga tanda seru dan emoji.
3. **Jangan beruntun tiga-tiga** ("faster, cheaper, safer"). Kalimat ritmis yang terlalu rapi terdengar seperti dibuat mesin.
4. **Biarkan hening.** Setelah momen kunci (angka refund muncul, error ditolak) diamlah 0,5–1 detik. Narasi yang tidak pernah berhenti terasa seperti slideshow.
5. **Rekaman nyata, apa adanya.** Loading singkat dan toast konfirmasi boleh terlihat. Tidak ada animasi buatan yang menyamar sebagai UI, tidak ada gambar hasil generasi AI, tidak ada stok footage.
6. **Cursor bergerak seperti orang.** Tidak melompat; berhenti sebentar sebelum klik.
7. **Satu klaim = satu bukti di layar.** Setiap pernyataan ("refused", "paid", "on-chain") harus diikuti elemen UI atau explorer yang membuktikannya dalam 2 detik.
8. **Uji baca-keras.** Bacakan seluruh VO sendiri. Kalimat yang terasa canggung di mulut, ganti. Kalau Anda tidak akan mengucapkannya ke rekan kerja, hapus.
9. **Musik:** tanpa musik lebih baik daripada musik "inspiratif". Kalau pakai, ambient datar tanpa crescendo.

## 3. Angka yang dipakai di video

Semua dana memakai skala **1,00 tUSD8** karena jatah faucet kecil. Perbandingannya sama dengan ilustrasi 100 di landing page.

| Stage | Agent | Cap | Deadline |
|---|---|---|---|
| A | Researcher | 0,30 | 10 menit |
| B | Builder | 0,50 | 1 menit (demo timeout) |
| C | Auditor | 0,20 | 15 menit |

Total terkunci: **1,00 tUSD8**.

Hasil yang harus tampil di cold open (job timeout, pipeline): **0,30 paid · 0,70 back · 0,00 stuck**.

Placeholder yang diisi setelah deploy (jangan rekam sebelum semuanya terisi):

| Item | Nilai |
|---|---|
| ChainWorkEscrow | `0x…` |
| AgentRegistry | `0x…` |
| URL live | `https://…` |
| Job 1 (happy path) | `#…` + tx hash lock |
| Job 2 (timeout pipeline) | `#…` + tx hash `expireStage` |
| Job 3 (fan-out timeout) | `#…` |
| Reputasi registry | Researcher `… paid`, Builder `… missed` |

## 4. Data bersumber (tampil sebagai dua kartu)

Tulis sumber di kartu. Rentang angka dibiarkan sebagai rentang.

| # | Teks di kartu | Sumber di kartu |
|---|---|---|
| 1 | Over **40%** of agentic AI projects will be canceled by end of 2027. | Gartner, Jun 2025 |
| 2 | A prompt injection drained **≈ $150–200K** from an agent-linked wallet. **No keys stolen.** | OECD AI Incidents Monitor, May 2026 |

Penelitian Berkeley (MAST) sengaja **tidak** dipakai di video: klaimnya terlalu umum untuk dibaca dalam 6 detik. Dua fakta yang konkret lebih kuat dari tiga yang dangkal. Tautan lengkap ada di bagian 8. Catatan: Gartner menyebut kontrol risiko yang lemah sebagai salah satu alasan, bukan satu-satunya. Di VO selalu "one reason".

## 5. Alur cerita

```
0:00  COLD OPEN   hasil dulu: 0,30 paid, 0,70 back, 0 stuck
0:08  MASALAH     2 kartu bersumber  →  sebelum / sesudah
0:35  KONSEP      animasi 4 langkah
0:55  LOCK        1 signature, 1 transaksi, di Aevum
1:15  HAPPY PATH  3 agent dibayar berurutan, hash cocok
1:40  GAGAL       over-cap → skip queue → timeout → refund
2:25  BUKTI       audit trail, registry, invariant, explorer
2:45  PENUTUP     kartu rubrik + link
```

## 6. Storyboard per adegan

Format: **durasi · visual · VO · caption**. Jumlah kata VO dihitung supaya muat di durasinya (±2,5 kata/detik).

### S1 · Cold open (0:00–0:08)
- **Visual:** Halaman job timeout. Bar dana penuh hijau (0,30) dan oranye (0,70). Zoom ke tiga angka "Paid / Refunded / Still locked" (`0,30 · 0,70 · 0,00`). Stage B berstatus **Timed out**.
- **VO (11 kata):** "The builder agent went silent. Nobody lost money. Here's how."
- **Caption:** `0.00 stuck.` (hijau, besar, di akhir)

### S2 · Masalah (0:08–0:35)
- **Visual (urutan):**
  1. Kartu Gartner (0:08–0:17)
  2. Kartu insiden (0:17–0:26)
  3. Layar terbelah **Sebelum | Sesudah** (0:26–0:35):
     - Kiri, "Today": satu panah dari Anda ke satu agent berlabel *"hand over the whole budget"* dan tiga tanda dollar manual berlabel *"or pay by hand"*.
     - Kanan, "ChainWork": satu kunci → tiga stage berkap dan berdeadline.
- **VO (±52 kata):** "Gartner expects over forty percent of agentic AI projects to be canceled by 2027, and weak risk controls are one reason. One prompt injection drained roughly a hundred and fifty to two hundred thousand dollars from an agent's wallet. No keys were stolen. Today, you pay agents by hand, or hand one agent the whole budget."
- **Caption:** `One reason: weak risk controls` · `No keys stolen` · `By hand, or trust one agent`

### S3 · Konsep (0:35–0:55)
- **Visual:** Animasi empat langkah di atas diagram tiga node, ±5 detik tiap langkah. Pakai gaya DAG yang sama dengan app.
  1. **Lock once** — satu kotak "1.00" terbagi tiga allowance berkap.
  2. **Release on proof** — garis A→B menyala hanya setelah ikon "proof" tiba.
  3. **Refund the branch** — B redup dan merah, cap B dan C mengalir kembali ke dompet pembuat (oranye).
  4. **Revoke anytime** — tombol kill-switch menarik semua sisa.
- **VO (±42 kata):** "ChainWork locks one budget. Each agent gets a capped, timed allowance, and is paid only after the work it depends on is proven on-chain. If a stage stalls, its branch is refunded. And you can revoke everything, any time."
- **Caption:** `Lock once` · `Release on proof` · `Refund the branch` · `Revoke anytime`

### S4 · Lock di Aevum (0:55–1:15)
- **Visual:** Rekaman layar nyata. Console → template Pipeline → sorot caps 0,30 / 0,50 / 0,20 dan deadline → klik **Lock 1.00 tUSD8** → toast "Confirmed" → halaman job terbuka. Zoom ke badge jaringan "Aevum testnet" dan ke hash transaksi.
- **VO (±38 kata):** "Here it is, live on Aevum testnet. One permit signature, one transaction, and one tUSD8 is split into three stages: thirty, fifty, and twenty cents. Every agent is registered, and every stage has a deadline."
- **Caption:** `Live on Aevum · chain 44005` · `1 signature · 1 transaction`

### S5 · Happy path (1:15–1:40)
- **Visual:** Job 1. Klik **Happy path → Run**, 4× speed dengan label. Node berubah Locked → Ready → Paid satu per satu, garis menyala, bar dana terisi hijau. Akhir: pilih stage C → **Verify hash** → chip "keccak256 matches on-chain proof".
- **VO (±38 kata):** "Each agent reads its inputs from the chain, does the work, and signs a proof of it. I relay the signatures, so agents never need gas. The builder can't be paid before the researcher's proof lands."
- **Caption:** `Agents need no gas` · `Proof before payment` · `Hash matches on-chain`

### S6 · Saat segalanya salah (1:40–2:25)
Tiga beat pada job yang masih aktif (Job 2, A sudah dibayar). Bagian menunggu deadline dipotong dengan label `wait cut`.

**6a · Over-cap (1:40–1:50)**
- **Visual:** Klik **Over-cap claim → Try**. Audit trail menambah baris oranye: *Blocked: Builder tried to claim 0.75 against a 0.50 cap* + `revert ExceedsCap(...)`. Zoom ke nama error (merah, mono).
- **VO (±20 kata):** "Now, a bad claim. The builder signs for more than its cap. The contract refuses: ExceedsCap. That was a dry run, nothing moved."

**6b · Skip the queue (1:50–1:58)**
- **Visual:** Klik **Skip the queue → Try**. Baris baru `revert DependencyNotPaid`.
- **VO (±17 kata):** "The auditor tries to get paid before its inputs are proven. Refused: DependencyNotPaid."

**6c · Timeout dan refund (1:58–2:25)**
- **Visual:** Stage B menampilkan hitung mundur deadline → `wait cut` → status **Overdue** → klik **Expire and refund** (atau skenario *B times out → Run*) → B **Timed out**, C **Refunded** (oranye), bar dana jadi hijau 0,30 + oranye 0,70. Zoom ke baris audit `StageExpired` dan `StageCascadeRefunded`. Terakhir, sisipan 6 detik **Job 3 (fan-out)**: B timeout, C **tetap Paid**.
- **VO (±46 kata):** "Now the builder goes silent. Its deadline passes, and anyone can expire the stage. The builder's fifty cents and the auditor's twenty come back to me in one transaction. The researcher keeps its thirty. In a fan-out job, an independent branch still gets paid."
- **Caption:** `Deadline passed` · `Branch refunded` · `Researcher keeps 0.30` · `Independent branch still paid`

### S7 · Bukti (2:25–2:45)
- **Visual:** Montase cepat (±4 detik per potong):
  1. Audit trail penuh, scroll pelan.
  2. Buka satu tx di Aevum Explorer (tab baru), zoom ke hash dan status Success.
  3. Panel Agent registry: Researcher `1 paid`, Builder `1 missed`.
  4. Kartu teks hening 3 detik (tanpa VO): `budget = released + refunded + locked` dan `30 tests · 256 fuzz runs`. Kill-switch cukup disorot 2 detik di akhir.
- **VO (±30 kata):** "Everything is on the audit trail, read straight from the chain, and every transaction is on the Aevum explorer. Reputation lives in a registry that only the escrow can write."
- **Caption:** `Audit trail from the chain` · `Reputation only the escrow writes`

### S8 · Penutup (2:45–3:00)
- **Visual:** Latar polos `#09090b`, logo ChainWork. Empat centang berurutan: **Open source · Contracts on Aevum · Live demo · Docs**. Di bawah: `github.com/Babyhex7/chainwork` dan URL live. Fade out.
- **VO (±18 kata):** "ChainWork. Escrow for agent supply chains. Open source, deployed on Aevum, live now."
- **Caption:** `Escrow for agent supply chains`

## 7. Persiapan rekaman (checklist)

**Akun dan data**
- [ ] Deployer terisi tQDAY + tUSD8 (minimal 3 tUSD8 supaya cukup untuk tiga job)
- [ ] Kontrak ter-deploy di Aevum, tiga agent ter-register
- [ ] `.env` Vercel/lokal berisi alamat Aevum, `NEXT_PUBLIC_NETWORK=aevum`
- [ ] Alamat dan URL di bagian 3 sudah terisi

**Job yang disiapkan sebelum merekam**
- [ ] **Job 1** (Pipeline): sudah dibuat, belum dijalankan (direkam di S4–S5)
- [ ] **Job 2** (Pipeline): dibuat 2 menit sebelum S6; stage A sudah dibayar, B hampir overdue
- [ ] **Job 3** (Fan-out): sudah selesai (B timeout, C paid), hanya untuk sisipan
- [ ] Satu job timeout lain yang sudah selesai untuk cold open (S1)

**Tampilan**
- [ ] Browser 1920×1080, zoom 100%, mode gelap, bookmark bar disembunyikan
- [ ] Hanya satu tab aplikasi + satu tab explorer
- [ ] Notifikasi OS dimatikan; badge dev Next.js tidak muncul (rekam dari build produksi, bukan `dev`)
- [ ] Tutup semua yang menampilkan data pribadi (email, saldo wallet lain)

**Audio**
- [ ] VO dihasilkan dari teks bagian 6, bukan dari ingatan
- [ ] Dengarkan setiap klip: tidak ada angka salah ucap (30 → "thirty", 0,50 → "fifty cents")

## 8. Sumber untuk deskripsi video dan README

- [Gartner: over 40% of agentic AI projects will be canceled by end of 2027](https://www.gartner.com/en/newsroom/press-releases/2025-06-25-gartner-predicts-over-40-percent-of-agentic-ai-projects-will-be-canceled-by-end-of-2027)
- [OECD AI Incidents Monitor: Grok-linked wallet drained via prompt injection](https://oecd.ai/en/incidents/2026-05-04-4a73)
- [Cointelegraph: Grok × Bankr wallet prompt injection](https://cointelegraph.com/magazine/grok-bankr-wallet-free-nft-prompt-injection)

Template deskripsi video:

```
ChainWork: escrow for work that passes through many AI agents, on QDay Aevum testnet (tUSD8).

Lock one budget. Each agent is paid only after the work it depends on is proven on-chain.
If an agent goes silent, its branch is refunded; paid agents keep their pay.

Live demo: <URL>
Source:    https://github.com/Babyhex7/chainwork
Contracts: ChainWorkEscrow <addr> · AgentRegistry <addr> (chain 44005)

Sources: Gartner (Jun 2025), OECD AI Incidents Monitor (May 2026)
Aevum Builder Challenge #1 · Open Innovation
```

## 9. Daftar adegan untuk pipeline otomatis

Dipakai untuk menghasilkan suara, rekaman, dan editing secara otomatis. Waktu dalam detik.

```yaml
video:
  width: 1920
  height: 1080
  fps: 30
  background: "#09090b"
scenes:
  - id: S1
    start: 0
    end: 8
    vo: "The builder agent went silent. Nobody lost money. Here's how."
    captions: ["0.00 stuck."]
    capture: job-timeout-result
  - id: S2
    start: 8
    end: 35
    vo: "Gartner expects over forty percent of agentic AI projects to be canceled by 2027, and weak risk controls are one reason. One prompt injection drained roughly a hundred and fifty to two hundred thousand dollars from an agent's wallet. No keys were stolen. Today, you pay agents by hand, or hand one agent the whole budget."
    captions: ["One reason: weak risk controls", "No keys stolen", "By hand, or trust one agent"]
    cards: [gartner, bankr, before-after]
  - id: S3
    start: 35
    end: 55
    vo: "ChainWork locks one budget. Each agent gets a capped, timed allowance, and is paid only after the work it depends on is proven on-chain. If a stage stalls, its branch is refunded. And you can revoke everything, any time."
    captions: ["Lock once", "Release on proof", "Refund the branch", "Revoke anytime"]
    animation: four-steps
  - id: S4
    start: 55
    end: 75
    vo: "Here it is, live on Aevum testnet. One permit signature, one transaction, and one tUSD8 is split into three stages: thirty, fifty, and twenty cents. Every agent is registered, and every stage has a deadline."
    captions: ["Live on Aevum · chain 44005", "1 signature · 1 transaction"]
    capture: console-lock
  - id: S5
    start: 75
    end: 100
    vo: "Each agent reads its inputs from the chain, does the work, and signs a proof of it. I relay the signatures, so agents never need gas. The builder can't be paid before the researcher's proof lands."
    captions: ["Agents need no gas", "Proof before payment", "Hash matches on-chain"]
    capture: job-happy-path
    speed: 4
  - id: S6
    start: 100
    end: 145
    vo: "Now, a bad claim. The builder signs for more than its cap. The contract refuses: ExceedsCap. That was a dry run, nothing moved. The auditor tries to get paid before its inputs are proven. Refused: DependencyNotPaid. Now the builder goes silent. Its deadline passes, and anyone can expire the stage. The builder's fifty cents and the auditor's twenty come back to me in one transaction. The researcher keeps its thirty. In a fan-out job, an independent branch still gets paid."
    captions: ["ExceedsCap", "DependencyNotPaid", "Deadline passed", "Branch refunded", "Independent branch still paid"]
    capture: [over-cap, skip-queue, timeout-refund, fanout-result]
    cuts: ["wait cut"]
  - id: S7
    start: 145
    end: 165
    vo: "Everything is on the audit trail, read straight from the chain, and every transaction is on the Aevum explorer. Reputation lives in a registry that only the escrow can write."
    captions: ["Audit trail from the chain", "Reputation only the escrow writes"]
    capture: [audit-trail, explorer-tx, registry, invariant-card, kill-switch]
  - id: S8
    start: 165
    end: 180
    vo: "ChainWork. Escrow for agent supply chains. Open source, deployed on Aevum, live now."
    captions: ["Escrow for agent supply chains"]
    card: closing-rubric
```

## 10. Jawaban cepat kalau juri bertanya

| Pertanyaan | Jawaban |
|---|---|
| Siapa yang menilai kualitas hasil kerja? | Kontrak menjamin *siapa dibayar, kapan, berapa, dan urutannya*, bukan mutu hasil. Mutu dinilai stage hilir, misalnya auditor yang baru bisa dibayar setelah input yang ia periksa terbukti. Jendela sengketa adalah pengembangan berikutnya. |
| Kenapa tidak cukup x402? | x402 membayar satu hop per panggilan. ChainWork mengelola banyak hop dalam satu pekerjaan: dana terkunci sekali, dilepas per bukti, dan dikembalikan per cabang. Keduanya melengkapi. |
| Apa yang mencegah agent mengambil lebih? | Cap per stage di kontrak, deadline, dan syarat dependensi. Over-cap dan klaim sebelum waktunya ditolak kontrak, dan itu ditunjukkan di video. |
| Apakah ini ERC-8004? | Registry-nya *ERC-8004-style*: identitas + reputasi terpisah, reputasi hanya ditulis escrow. Bukan klaim kepatuhan penuh. |
| Kunci agent disimpan di mana? | Di environment server demo; hanya menandatangani, tidak punya dana. Agent produksi memegang kuncinya sendiri. Ini tertulis di README. |
| Kenapa tUSD8 jumlahnya kecil di demo? | Jatah faucet 5 tUSD8. Rasionya sama dengan skema 100/30/50/20 di landing page. |

## 11. Kesalahan yang harus dihindari

- Merekam sebelum alamat Aevum terisi, lalu mengganti angka di editing.
- Menyisipkan angka pasar tanpa sumber di layar.
- Memotong tanpa label bagian yang menunggu.
- VO lebih cepat dari 170 kata/menit, atau lebih dari 8 kata di satu caption.
- Menampilkan saldo wallet pribadi atau tab yang tidak relevan.
- Menyebut "ERC-8004 compliant" atau "menyelesaikan prompt injection".
