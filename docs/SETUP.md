# คู่มือตั้งค่าและดูแล Project 4Edstudio Launcher (Developer Guide)

> **Thai + English Quick Guide** — ออกแบบให้ผู้พัฒนาจัดการเซิร์ฟเวอร์ มอด เวอร์ชันเกม และตัวรันมอดได้เองจาก GitHub โดยไม่ต้องบิลด์ตัว Launcher ใหม่

---

## 1. โครงสร้าง GitHub Repository ที่แนะนำ (Public 2 Repo)

เปิดเป็น **Public Repository** ทั้ง 2 ตัว เพื่อให้ผู้เล่นดาวน์โหลดไฟล์ได้ฟรีตรงๆ จาก GitHub โดยไม่ต้องเช่าเซิร์ฟกลาง:

1. **`4edstudio-launcher`** — เก็บโค้ดโปรเจกต์ `D:\4Edstudio-Launcher` และปล่อยตัวติดตั้ง `.exe` (Windows) / `.dmg` (macOS) ผ่าน GitHub Releases
2. **`4edstudio-pack`** — เก็บไฟล์ `config.json`, `manifest.json` และไฟล์มอดใน GitHub Releases (`pack-1.0.0`, `pack-1.0.1`, ...)

---

## 2. การเปลี่ยนเวอร์ชันเกม / ตัวรันมอด / IP / ข่าวสาร (`config.json`)

คัดลอกไฟล์ตัวอย่างจาก `pack-example/config.json` ไปวางใน **`4edstudio-pack/config.json`** แล้วแก้ไขค่าได้เลย:

```json
"runtime": {
  "minecraftVersion": "1.20.1",
  "modLoader": "fabric",
  "loaderVersion": "0.16.9",
  "javaVersion": 17
}
```

- **`modLoader`** รองรับ 4 แบบ: `"fabric"`, `"forge"`, `"neoforge"`, `"vanilla"`
- **ถ้าเปลี่ยนซีซั่น** (เช่น ย้ายไป `1.21.1` + `neoforge` + `javaVersion: 21`) แค่แก้ `config.json` แล้วอัปเดตมอดด้วยคำสั่ง `pack:publish` — ตัว Launcher ของผู้เล่นจะโหลด Java 21 + NeoForge + มอดชุดใหม่ให้อัตโนมัติทันที!
- **โหมดปิดปรับปรุง (`maintenance`):** เปลี่ยน `"enabled": true` เพื่อล็อกปุ่ม Sync & Play ของผู้เล่นทั่วไป (ทีมงานที่ใส่ชื่อไว้ใน `allowedNames` หรือเปิด *โหมดทดสอบสำหรับทีมงาน* ในหน้า Settings ยังทดสอบแพตช์ได้ปกติ)
- **รูปพื้นหลังจริง (`theme.heroImageUrl`):** ใส่ลิงก์สกรีนช็อตในเกมจริงของ 4Edstudio (เว้นว่างไว้จะแสดงลายเรขาคณิตชมพู-ดำของสตูดิโอ)

---

## 3. การอัปเดตมอดและคอนฟิก (Auto Manifest Generator)

โครงสร้างโฟลเดอร์มอดแพ็กใน `pack-example/pack-source/`:

- **`sync/`** — ไฟล์ที่บังคับให้ตรงกับเซิร์ฟเวอร์ 100% (เช่น `sync/mods/*.jar`, `sync/config/...`)
  - ตรวจสอบ SHA-256 และโหลดเฉพาะไฟล์ที่เปลี่ยน
  - ไฟล์ส่วนเกินที่ถูกลบออกจาก `sync/mods/` จะถูกลบจากเครื่องผู้เล่นอัตโนมัติ
- **`seed/`** — คอนฟิกตั้งต้น (เช่น `seed/config/voicechat/voicechat-client.properties`)
  - โหลดให้ผู้เล่น **เฉพาะครั้งแรกที่ยังไม่มีไฟล์** ไม่ไปเขียนทับค่าที่ผู้เล่นปรับเอง
- **`external-mods.json`** (ไม่บังคับ) — ใส่มอดสาธารณะที่ดึงตรงจาก Modrinth CDN เพื่อประหยัดพื้นที่ GitHub Releases

### คำสั่งสร้าง `manifest.json` อย่างเดียว
```bash
npm run pack:build -- --version 1.0.0 --repo <owner>/4edstudio-pack --source pack-example/pack-source --out pack-example/manifest.json
```

### คำสั่งสร้าง `manifest.json` + อัปโหลดขึ้น GitHub Releases ในครั้งเดียว
*(ต้องติดตั้งและล็อกอิน `gh auth login` ก่อน)*
```bash
npm run pack:publish -- --version 1.0.0 --repo <owner>/4edstudio-pack --source pack-example/pack-source --out pack-example/manifest.json
```

จากนั้น push ไฟล์ `manifest.json` และ `config.json` ขึ้น branch `main` ของ repo `4edstudio-pack`

> **หมายเหตุ:** คำสั่ง `pack:publish` ใช้ `--latest=false` เสมอ ดังนั้นถึงจะใช้ Repo เดียวกันก็ไม่มีทางไปทับ Release ล่าสุดของตัว Launcher (`electron-updater`)

---

## 4. การตั้งค่า Crash Report (Discord Webhook + Cloudflare Worker Optional)

- **วิธีง่ายสุด:** นำลิงก์ Discord Webhook ไปใส่ใน `crashReport.webhookUrl` ใน `config.json`
- **วิธีปลอดภัยขึ้น (แนะนำหากไม่อยากให้ลิงก์ Webhook โผล่ใน Public Repo):** สร้าง Cloudflare Worker สั้นๆ แล้วชี้ `webhookUrl` ไปที่ Worker แทน:

```js
export default {
  async fetch(request, env) {
    if (request.method !== 'POST') return new Response('Method Not Allowed', { status: 405 })
    const res = await fetch(env.DISCORD_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'content-type': request.headers.get('content-type') || '' },
      body: await request.arrayBuffer()
    })
    return new Response(res.ok ? 'ok' : 'error', { status: res.status })
  }
}
```

---

## 5. การปล่อยตัวติดตั้ง Windows (`.exe`) และ macOS (`.dmg`) อัตโนมัติ

1. แก้ `<owner>` ใน `electron-builder.yml` และตั้ง GitHub Repository Variable ชื่อ `VITE_REMOTE_CONFIG_URL` ให้ชี้ไปที่:
   `https://raw.githubusercontent.com/<owner>/4edstudio-pack/main/config.json`
2. สั่ง Tag และ Push ขึ้น GitHub:
   ```bash
   git tag v1.0.0
   git push origin main --tags
   ```
3. GitHub Actions (`.github/workflows/release.yml`) จะบิลด์ทั้ง **`Project-4Edstudio-Setup-1.0.0.exe`** (Windows) และ **`Project-4Edstudio-1.0.0-arm64.dmg` / `x64.dmg`** (macOS) ขึ้นหน้า Releases ให้อัตโนมัติ!
   - **Windows:** ผู้เล่นที่ใช้เวอร์ชันเก่าจะได้ระบบอัปเดตอัตโนมัติในตัว (`electron-updater`)
   - **macOS (Unsigned):** โปรแกรมจะแจ้งเตือนเมื่อมีเวอร์ชันใหม่และมีปุ่มกดดาวน์โหลด `.dmg` ในหน้า Settings *(หากในอนาคตมีใบรับรอง Apple Developer ให้ใส่ Secrets `MAC_CSC_LINK` และ `MAC_CSC_KEY_PASSWORD` บน GitHub ได้เลย)*

---

## 6. ไฟล์ที่ Launcher จะไม่ลบของผู้เล่นเด็ดขาด

- `options.txt` (ตั้งค่าปุ่มกดและกราฟิก)
- `resourcepacks/`
- `shaderpacks/`
- `screenshots/`
- `saves/`
- `.minecraft` เดิมของผู้เล่น (โปรไฟล์ทั้งหมดและเซฟปกติยังคงอยู่ครบ 100%)
