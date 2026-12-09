# ChainWork — Briefing Lengkap Hackathon

**Hackathon:** Aevum Builder Challenge #1 (DoraHacks — QDay / Aevum Testnet)  
**Target Track:** Open Innovation  
**Chain:** Aevum Testnet (QDay, Chain ID `44005`)  
**Settlement Token:** `tUSD8`  
**Deadline Submission:** 11 Desember 2026, 15:00 WIB (`16:00 HKT / 08:00 UTC`)

---

## 1. Ringkasan Lomba & Aturan Main

- **Tujuan:** Membangun **1 alur pembayaran stablecoin (`tUSD8`) yang praktis dan berjalan *end-to-end*** di Aevum Testnet.
- **Timeline:**
  - **16 Nov – 11 Des 2026:** Build period
  - **11 Des 2026, 15:00 WIB:** Submissions close
  - **12 – 14 Des 2026:** Judging period
  - **14 Des 2026:** Demo Day (Top 5 finalist presentations, 3–5 menit live demo)
  - **15 Des 2026, 13:00 WIB:** Winner announcements
- **Hadiah:** Total **\$1,500 USDT** (1st: \$800, 2nd: \$500, 3rd: \$200) + *fast-track* ke mainnet builder program QDay (launch Februari).
- **Technical Deliverables Wajib:**
  1. **Open Source Codebase:** Public GitHub repo dengan kode yang bersih & rapi.
  2. **Aevum Blockchain Integration:** Smart contract terverifikasi di Aevum Testnet (ERC-8004 / `tUSD8` / QDay dApp).
  3. **Live Deployment:** Prototype UI / live demo yang bisa dijalankan langsung.
  4. **Documentation & Presentation:** Problem, arsitektur sistem, core workflow, daftar teknologi, dan kesiapan pitch 3–5 menit untuk Demo Day.

---

## 2. Posisi Strategis: Kenapa Memilih Track **Open Innovation**?

Berdasarkan pemetaan build peserta lain di DoraHacks QDay:
- *Invoice Payments* & *Confirmation of Payee* sudah sangat padat.
- *x402 Pay-Per-Call* sudah diisi beberapa tim.
- *Post-Quantum Limit/Cheque* juga sudah ramai.
- **Open Innovation** relatif masih lega dan memberi ruang maksimal untuk mekanisme agentic baru yang bukan sekadar fork template.

---

## 3. Konsep Proyek: **ChainWork**

**ChainWork** adalah protokol **Multi-Agent DAG Sub-Contracting Escrow** di Aevum Testnet (`tUSD8`) yang memungkinkan satu pembayaran stablecoin otomatis dibagi, dikunci, dan dicairkan secara berantai antar beberapa AI Agent (misalnya: **Agent A → Agent B → Agent C**) berdasarkan bukti kerja (*proof*) dan batas keamanan (*guardrails*) on-chain.

### Masalah yang Diselesaikan
1. **Pembayaran Agent Masih 1-ke-1 (*Single-Hop*):** Solusi yang ada baru mengatur *1 user → 1 agent/API*. Di dunia nyata, satu tugas kompleks butuh rantai kerja beberapa agent (Riset → Eksekusi → Verifikasi).
2. **Dana Rawan Nyangkut / Bocor di Tengah Jalan:** Jika Agent B di tengah pipeline gagal, terkena *prompt injection*, atau *timeout*, dana user berisiko hangus atau nyangkut tanpa kejelasan nasib Agent A yang sudah bekerja sah.
3. **Risiko *Runaway Spending*:** Memberi akses wallet/budget tanpa batas ke AI agent berbahaya jika kunci atau prompt dieksploitasi.

### Solusi On-Chain (`ChainWork`)
1. **1x Lock, Multi-Hop Conditional Escrow:** User menyetor **1x** budget `tUSD8` untuk satu *Job* yang langsung terpecah ke alokasi tiap tahap (*pipeline / DAG*).
2. **Proof-Gated Release:** Agent tahap berikutnya **tidak bisa mengklaim dana** sebelum agent sebelumnya mengirim `proofHash` (hash hasil kerja) yang tercatat on-chain.
3. **Fair Cascade Refund & Guardrails:**
   - **Spend Cap & Deadline per-Hop:** Setiap tahap punya batas maksimal dana (*least-privilege*) dan *expiry timestamp*.
   - **Cascade Auto-Refund:** Jika Agent B gagal atau *timeout*, Agent A yang sudah menyerahkan bukti sah **tetap terbayar**, sedangkan sisa dana tahap B & C **otomatis ter-refund ke user**.
   - **Instant Kill-Switch:** User dapat membatalkan sisa kontrak kapan saja dan menarik dana yang belum dikerjakan.

---

## 4. Pemetaan ke 7 Kriteria Penjurian

| Kriteria | Implementasi di ChainWork |
| :--- | :--- |
| **1. Demo & Execution** | UI interaktif pipeline 3 node (**Agent A → Agent B → Agent C**) dengan status real-time (`Locked → Proof Submitted → Settled / Refunded`) + link Tx Hash ke Aevum Explorer. |
| **2. Clarity & UX** | Flow 1-klik untuk user awam + 1 tombol simulasi *edge-case* (**"Simulate Agent B Timeout → Cascade Refund"**). |
| **3. Documentation** | README lengkap: arsitektur sistem, daftar contract address, env vars, contoh API/CLI, dan panduan reproduksi. |
| **4. Innovation & Originality** | Bukan fork `Checkout.sol`; memperkenalkan *multi-hop DAG escrow* untuk ekonomi antar-agent. |
| **5. Technical Quality & Platform Integration** | Integrasi `tUSD8` di Aevum Testnet (`44005`), *scoped spending limits* per hop, dan dukungan identitas agent (`ERC-8004` / registry). |
| **6. Real-World Utility** | Menjawab kebutuhan nyata *AI agency / multi-agent orchestration* di mana satu task dipecah ke beberapa sub-agent spesialis. |
| **7. Safety, Trust & Controls** | *Least-privilege spend caps*, *session/stage expiration*, *instant revocation (kill-switch)*, dan *on-chain audit trail* penuh. |

---

## 5. Rencana Arsitektur Teknis

### A. Smart Contract (`Solidity` — Foundry / Hardhat)
- **`ChainWorkEscrow.sol`**
  - `createJob(stages[], caps[], deadlines[], totalBudget)` — Lock `tUSD8` 1x untuk seluruh pipeline.
  - `submitProofAndClaim(jobId, stageIndex, proofHash)` — Verifikasi tahap sebelumnya selesai, validasi `msg.sender` & `deadline` & `spendCap`, catat `proofHash`, lalu transfer `tUSD8` tahap tersebut.
  - `triggerCascadeRefund(jobId, failedStageIndex)` — Jika `block.timestamp > deadline[failedStageIndex]`, kunci sisa tahap berikutnya dan refund seluruh sisa `tUSD8` ke `creator` tanpa mengganggu pembayaran tahap yang sudah sah.
  - `killSwitch(jobId)` — User mencabut otorisasi dan menarik sisa dana tahap yang belum berjalan.
- **Agent Identity & Guardrails:**
  - Integrasi registrasi agent (kompatibel `ERC-8004` / on-chain agent registry) agar setiap worker address terverifikasi.

### B. Frontend & Demo Interface (`Next.js` + `wagmi` / `viem`)
- **Job Creator Panel:** Input total budget `tUSD8`, pilih template pipeline 3-agent (misal: *Researcher → Builder → Auditor*), atur *spend cap* dan *timeout* tiap tahap, lalu **1x Approve & Lock `tUSD8`**.
- **Live Pipeline Visualizer:** 3 node interaktif yang menampilkan status tiap tahap, `proofHash`, saldo terkunci vs tercairkan, serta link langsung ke Aevum Explorer.
- **Safety & Edge-Case Demo Controls:**
  - Tombol **"Run Happy Path"** (Agent A → B → C semua sukses & terbayar).
  - Tombol **"Simulate Agent B Timeout"** (Agent A tetap terbayar, dana B & C otomatis kembali ke user).
  - Tombol **"Test Over-Cap Attack"** (simulasi agent mencoba klaim melebihi *spend cap* → ditolak smart contract).
  - Tombol **"Instant Kill-Switch"** (cabut izin sisa pipeline kapan saja).

---

## 6. Action Plan Menuju Submission (11 Des 2026, 15:00 WIB)

- [x] **Phase 1 — Network & Starter Kit Setup**
  - RPC `https://rpc-test.qday.info` (HTTPS only), Explorer `https://explorer-test.qday.info`, tUSD8 `0x456569838f1d43009A91ebA4263147Afd7233483` (**6 desimal**, EIP-2612 permit, domain `tUSD8`/`2`), EVM **Shanghai**, `eth_getLogs` maks 1.000 blok. Sumber: `qday-io/aevum-starter-kit`.
- [x] **Phase 2 — Smart Contract & Unit Tests**
  - `ChainWorkEscrow.sol` (DAG via bitmask dependensi, permit lock, proof EIP-712 gasless, cascade refund per cabang, kill-switch) + `AgentRegistry.sol` (ERC-8004-style). 30 test lulus termasuk fuzz invariant dana; coverage escrow 100% baris.
  - [ ] Deploy ke Aevum Testnet (`make deploy-aevum`). Verifier explorer sedang down → cantumkan link source + commit di README.
- [x] **Phase 3 — Frontend Interaktif & End-to-End Integration**
  - Next.js 16 + wagmi 3: landing, console (composer + registry), halaman job (DAG live, inspector, skenario Happy path / Timeout / Over-cap / Skip-the-queue, kill-switch, audit trail). Teruji end-to-end di anvil.
- [ ] **Phase 4 — Live Deployment, Docs & Submission**
  - [x] README + `docs/DEMO.md` (naskah demo 4 menit).
  - [ ] Deploy Vercel (root `web`), isi alamat kontrak + URL di README, rekam demo, submit ke DoraHacks sebelum **11 Des 2026, 15:00 WIB**.
