<div align="center">

# ⚡ Universal Media Converter

**A Swiss Army Knife for all your media processing needs.** <br />
Lightning-fast, highly secure, and privacy-focused. Convert, compress, protect, and manipulate images, videos, audio, and documents—directly in your browser or through our optimized backend engine.

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-15-black?style=for-the-badge&logo=next.js&logoColor=white" alt="Next.js" />
  <img src="https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/FFmpeg_WASM-007808?style=for-the-badge&logo=ffmpeg&logoColor=white" alt="FFmpeg WASM" />
  <img src="https://img.shields.io/badge/Express.js-404D59?style=for-the-badge" alt="Express" />
</p>

</div>

---

## 🌟 Features

Universal Media Converter uses a **Hybrid Architecture** (WebAssembly + Node.js Backend) to ensure you get the best of both worlds: extreme privacy by processing locally whenever possible, and raw power by offloading heavy tasks to the server.

### 🖼️ Image Tools
- **Format Converter**: Convert between JPG, PNG, WEBP, GIF, TIFF, BMP, and ICO.
- **HEIC Support**: Seamless drag-and-drop support for iPhone `.heic` photos (auto-converted locally).
- **Auto-Crop & Background Removal**: Intelligent AI background removal and smart aspect-ratio locking for precise cropping.
- **Image Compressor & Resizer**: Shrink file sizes effortlessly without losing quality.
- **OCR (Optical Character Recognition)**: Extract text directly from images (English & Indonesian).

### 📸 Pas Foto Generator
- Generate passport-sized print layouts (2x3, 3x4, 4x6, etc.) on standard paper sizes (A4, Letter, 4R).
- **AI Background Replace**: One-click to replace background with Blue, Red, or transparent colors.
- Adjust brightness and contrast natively.
- Direct-to-printer ready outputs!

### 🎬 Video & Audio Tools
- **Format Converter**: MP4, WEBM, MKV, AVI, MOV, GIF.
- **Video to MP3 Extractor**: Quickly extract high-quality audio tracks from video files.
- **Video Compressor**: Reduce bitrate efficiently utilizing FFmpeg's `crf` engines.

### 📄 Document & PDF Tools
- **PDF Compressor**: Reduce large PDF files drastically.
- **Protect PDF (Encryption)**: Password-protect your sensitive documents securely via Ghostscript AES.
- **Merge & Split PDF**: Combine multiple PDFs or extract specific pages.
- **PDF to PPTX / Images**: Convert documents into PowerPoint slides or extract all pages as a ZIP of images.
- **Watermark & Rotate**: Stamp your documents and fix orientations.

### 🌐 Extras
- **HTML/Website to PDF**: Enter any URL and get a high-quality PDF snapshot.
- **Barcode & QR Code Generator**: Instantly type to generate beautiful Code128 Barcodes and QR Codes.

---

## 🏗️ Architecture

1. **Frontend (Next.js 15, App Router)**: 
   Features a vibrant, neo-pop UI with Tailwind CSS v4. Powered by WebAssembly (`ffmpeg.wasm`, `@imgly/background-removal`, `pdf-lib`) for lightning-fast client-side conversions.
2. **Backend (Express, Prisma)**:
   Handles massive files, video compressions, website snapshots (`Puppeteer`), and PDF encryption (`Ghostscript`). Uses a WebSocket server to broadcast real-time progress. Includes an automated Cron-job to safely purge temporary files every 24 hours.

---

## 🚀 Getting Started

### Prerequisites
- [Node.js](https://nodejs.org/en/) 18+ or higher
- (Optional for Backend) `ffmpeg` and `ghostscript` installed natively on your OS for advanced server-side processing.

### 1. Clone the repository
```bash
git clone https://github.com/Fachrimardliana16/UniversalConverter.git
cd UniversalConverter
```

### 2. Setup the Backend
```bash
cd backend
npm install
npm run build
npm start
```
*Backend runs on port `8080`.*

### 3. Setup the Frontend
```bash
cd ../frontend
npm install
npm run build
npm run start
```
*Frontend runs on port `3000`.*

---

## 🎨 UI Aesthetic

Designed with a **Fresh & Pop** aesthetic, Universal Converter utilizes `Plus Jakarta Sans`, vibrant dynamic meshes, smooth framer-motion micro-animations, and glassmorphism cards to provide an extremely premium user experience.

---

<div align="center">
Made with ❤️ for limitless productivity.
</div>
