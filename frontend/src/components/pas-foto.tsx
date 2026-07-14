"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  UploadCloud,
  Printer,
  Eye,
  X,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Crop,
  CheckCircle2,
  Camera,
  Layers,
  Settings2,
  ChevronDown,
  Loader2,
  Scissors
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { removeBackground } from "@imgly/background-removal";
import ReactCrop, { type Crop as CropType } from "react-image-crop";
import "react-image-crop/dist/ReactCrop.css";

// ─── Constants ──────────────────────────────────────────────────────────────

const PHOTO_SIZES = [
  { id: "2x3",    label: "2 × 3 cm",          widthCm: 2,    heightCm: 3,    desc: "KTP, Rapor" },
  { id: "3x4",    label: "3 × 4 cm",          widthCm: 3,    heightCm: 4,    desc: "Ijazah, Lamaran" },
  { id: "4x6",    label: "4 × 6 cm",          widthCm: 4,    heightCm: 6,    desc: "Umum" },
  { id: "2x2",    label: "2 × 2 inch",        widthCm: 5.08, heightCm: 5.08, desc: "US Passport" },
  { id: "35x45",  label: "35 × 45 mm",        widthCm: 3.5,  heightCm: 4.5,  desc: "UK/EU Passport" },
  { id: "35x35",  label: "35 × 35 mm",        widthCm: 3.5,  heightCm: 3.5,  desc: "Visa" },
  { id: "4x5",    label: "4 × 5 cm",          widthCm: 4,    heightCm: 5,    desc: "SIM" },
  { id: "25x30",  label: "25 × 30 mm",        widthCm: 2.5,  heightCm: 3.0,  desc: "Paspor Indonesia" },
] as const;

const PAPER_SIZES = [
  { id: "a4",      label: "A4",        widthCm: 21,    heightCm: 29.7, desc: "210 × 297 mm" },
  { id: "4r",      label: "4R / 10×15",widthCm: 10,    heightCm: 15,   desc: "100 × 150 mm" },
  { id: "a3",      label: "A3",        widthCm: 29.7,  heightCm: 42,   desc: "297 × 420 mm" },
  { id: "letter",  label: "Letter",    widthCm: 21.59, heightCm: 27.94,desc: "216 × 279 mm" },
  { id: "5r",      label: "5R / 13×18",widthCm: 13,    heightCm: 18,   desc: "130 × 180 mm" },
  { id: "a6",      label: "A6",        widthCm: 10.5,  heightCm: 14.8, desc: "105 × 148 mm" },
] as const;

type PhotoSizeId = typeof PHOTO_SIZES[number]["id"];
type PaperSizeId = typeof PAPER_SIZES[number]["id"];

const MARGIN_CM = 0.5; // margin per side
const GAP_CM = 0.2;    // gap between photos
const DPI = 96;        // screen dpi (for canvas preview)
const PRINT_DPI = 300; // print resolution

function cmToPx(cm: number, dpi = DPI) {
  return (cm / 2.54) * dpi;
}

// ─── Sub-components ─────────────────────────────────────────────────────────

interface UploadAreaProps {
  onFile: (file: File) => void;
}

function UploadArea({ onFile }: UploadAreaProps) {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file && file.type.startsWith("image/")) {
      onFile(file);
    } else {
      toast.error("Hanya file gambar yang didukung!");
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) onFile(file);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className={`relative flex flex-col items-center justify-center gap-5 p-10 rounded-3xl border-2 border-dashed cursor-pointer transition-all duration-300 min-h-[260px]
        ${dragging
          ? "border-violet-500 bg-violet-500/10 shadow-[inset_0_0_40px_rgba(139,92,246,0.15)]"
          : "border-black/10 dark:border-white/10 bg-white/40 dark:bg-zinc-900/30 hover:border-violet-400/60 hover:bg-violet-50/30 dark:hover:bg-violet-900/10 hover:shadow-lg"
        }`}
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      onClick={() => inputRef.current?.click()}
    >
      <input ref={inputRef} type="file" className="hidden" accept="image/*" onChange={handleChange} />
      <div className={`p-5 rounded-full transition-all duration-300
        ${dragging ? "bg-violet-500/20 scale-110" : "bg-gradient-to-br from-violet-100 to-fuchsia-100 dark:from-violet-900/30 dark:to-fuchsia-900/20"}`}>
        <Camera className="w-10 h-10 text-violet-600 dark:text-violet-400" />
      </div>
      <div className="text-center">
        <h3 className="text-xl font-bold text-zinc-900 dark:text-white mb-1">Upload Foto</h3>
        <p className="text-sm text-zinc-500 dark:text-zinc-400">Drag & drop foto atau klik untuk browse</p>
        <p className="text-xs text-zinc-400 dark:text-zinc-500 mt-1">JPG, PNG, WEBP didukung</p>
      </div>
    </motion.div>
  );
}

// ─── Layout Calculator ───────────────────────────────────────────────────────

function calcLayout(photoW: number, photoH: number, paperW: number, paperH: number) {
  const usableW = paperW - MARGIN_CM * 2;
  const usableH = paperH - MARGIN_CM * 2;

  const cols = Math.floor((usableW + GAP_CM) / (photoW + GAP_CM));
  const rows = Math.floor((usableH + GAP_CM) / (photoH + GAP_CM));

  return {
    cols: Math.max(1, cols),
    rows: Math.max(1, rows),
    total: Math.max(1, cols) * Math.max(1, rows),
  };
}

// ─── Preview Canvas ──────────────────────────────────────────────────────────

interface PreviewCanvasProps {
  imageUrl: string;
  photoSize: typeof PHOTO_SIZES[number];
  paperSize: typeof PAPER_SIZES[number];
  cols: number;
  rows: number;
  brightness: number;
  contrast: number;
  bgColor: string;
}

function PreviewCanvas({ imageUrl, photoSize, paperSize, cols, rows, brightness, contrast, bgColor }: PreviewCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const SCALE = 3; // preview scale factor for crisp rendering

    const paperW = cmToPx(paperSize.widthCm) * SCALE;
    const paperH = cmToPx(paperSize.heightCm) * SCALE;

    canvas.width = paperW;
    canvas.height = paperH;

    // Background
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, paperW, paperH);

    // Draw subtle margin lines
    ctx.strokeStyle = "#e5e7eb";
    ctx.lineWidth = 1;
    const marginPx = cmToPx(MARGIN_CM) * SCALE;
    ctx.strokeRect(marginPx, marginPx, paperW - marginPx * 2, paperH - marginPx * 2);

    const img = new Image();
    img.onload = () => {
      ctx.filter = `brightness(${brightness}%) contrast(${contrast}%)`;

      const photoPxW = cmToPx(photoSize.widthCm) * SCALE;
      const photoPxH = cmToPx(photoSize.heightCm) * SCALE;
      const gapPx = cmToPx(GAP_CM) * SCALE;

      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x = marginPx + c * (photoPxW + gapPx);
          const y = marginPx + r * (photoPxH + gapPx);

          // Shadow
          ctx.save();
          ctx.shadowColor = "rgba(0,0,0,0.08)";
          ctx.shadowBlur = 6 * SCALE;
          ctx.fillStyle = bgColor === "transparent" ? "#fff" : bgColor;
          ctx.fillRect(x, y, photoPxW, photoPxH);
          ctx.restore();

          // Photo (cover crop)
          const imgRatio = img.width / img.height;
          const boxRatio = photoPxW / photoPxH;
          let sx = 0, sy = 0, sw = img.width, sh = img.height;

          if (imgRatio > boxRatio) {
            sw = img.height * boxRatio;
            sx = (img.width - sw) / 2;
          } else {
            sh = img.width / boxRatio;
            sy = (img.height - sh) / 2;
          }

          ctx.filter = `brightness(${brightness}%) contrast(${contrast}%)`;
          ctx.drawImage(img, sx, sy, sw, sh, x, y, photoPxW, photoPxH);

          // Border
          ctx.filter = "none";
          ctx.strokeStyle = "rgba(0,0,0,0.12)";
          ctx.lineWidth = 1;
          ctx.strokeRect(x, y, photoPxW, photoPxH);
        }
      }

      // Paper border
      ctx.strokeStyle = "#d1d5db";
      ctx.lineWidth = 2;
      ctx.strokeRect(0, 0, paperW, paperH);

      // Watermark label
      ctx.filter = "none";
      ctx.fillStyle = "rgba(139, 92, 246, 0.15)";
      ctx.font = `bold ${14 * SCALE}px Inter, sans-serif`;
      ctx.textAlign = "right";
      ctx.fillText(`${paperSize.label} · ${cols}×${rows} = ${cols * rows} foto`, paperW - marginPx, paperH - 10);
    };
    img.src = imageUrl;
  }, [imageUrl, photoSize, paperSize, cols, rows, brightness, contrast, bgColor]);

  return (
    <canvas
      ref={canvasRef}
      className="w-full h-auto rounded-2xl shadow-lg border border-black/5 dark:border-white/5"
      style={{ maxHeight: "420px", objectFit: "contain" }}
    />
  );
}

// ─── Print Function ──────────────────────────────────────────────────────────

function generatePrintHTML(
  imageUrl: string,
  photoSize: typeof PHOTO_SIZES[number],
  paperSize: typeof PAPER_SIZES[number],
  cols: number,
  rows: number,
  brightness: number,
  contrast: number,
  bgColor: string,
): string {
  const total = cols * rows;
  const photoItems = Array.from({ length: total }, (_, i) => `
    <div class="photo-cell" style="width:${photoSize.widthCm}cm;height:${photoSize.heightCm}cm;background-color:${bgColor === 'transparent' ? '#fff' : bgColor};">
      <img src="${imageUrl}" style="width:100%;height:100%;object-fit:cover;filter:brightness(${brightness}%) contrast(${contrast}%);" />
    </div>
  `).join("");

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Cetak Pas Foto — ${photoSize.label}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      background: white;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    @page {
      size: ${paperSize.widthCm}cm ${paperSize.heightCm}cm;
      margin: ${MARGIN_CM}cm;
    }
    .grid {
      display: flex;
      flex-wrap: wrap;
      gap: ${GAP_CM}cm;
      width: 100%;
    }
    .photo-cell {
      overflow: hidden;
      border: 0.5px solid rgba(0,0,0,0.1);
      flex-shrink: 0;
      page-break-inside: avoid;
    }
    .photo-cell img {
      display: block;
    }
  </style>
</head>
<body>
  <div class="grid">${photoItems}</div>
  <script>window.onload = () => { window.print(); window.onafterprint = () => window.close(); }<\/script>
</body>
</html>`;
}

// ─── Main Component ──────────────────────────────────────────────────────────

export function PasFoto() {
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [selectedPhotoId, setSelectedPhotoId] = useState<PhotoSizeId>("3x4");
  const [selectedPaperId, setSelectedPaperId] = useState<PaperSizeId>("a4");
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [showSettings, setShowSettings] = useState(false);
  const [bgColor, setBgColor] = useState<string>("transparent");
  const [isRemovingBg, setIsRemovingBg] = useState(false);
  const [isCropping, setIsCropping] = useState(false);
  const [crop, setCrop] = useState<CropType>();
  const [completedCrop, setCompletedCrop] = useState<any>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  const photoSize = PHOTO_SIZES.find((p) => p.id === selectedPhotoId)!;
  const paperSize = PAPER_SIZES.find((p) => p.id === selectedPaperId)!;
  const { cols, rows, total } = calcLayout(photoSize.widthCm, photoSize.heightCm, paperSize.widthCm, paperSize.heightCm);

  const handleFile = useCallback((file: File) => {
    const url = URL.createObjectURL(file);
    setImageFile(file);
    setImageUrl(url);
    setBgColor("transparent");
    toast.success("Foto berhasil diupload!");
  }, []);

  const handlePrint = () => {
    if (!imageUrl) return;
    const html = generatePrintHTML(imageUrl, photoSize, paperSize, cols, rows, brightness, contrast, bgColor);
    const win = window.open("", "_blank", "width=800,height=600");
    if (!win) {
      toast.error("Popup diblokir browser! Izinkan popup untuk mencetak.");
      return;
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    toast.success(`Membuka dialog cetak — ${total} foto di kertas ${paperSize.label}`);
  };

  const handleReset = () => {
    setImageFile(null);
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    setImageUrl(null);
    setBrightness(100);
    setContrast(100);
    setBgColor("transparent");
  };

  const handleRemoveBg = async () => {
    if (!imageFile) return;
    setIsRemovingBg(true);
    toast.info("Menghapus background dengan AI...", { duration: 4000 });
    try {
      const blob = await removeBackground(imageFile);
      const url = URL.createObjectURL(blob);
      setImageUrl(url);
      setBgColor("#005bb5"); // Default ke Biru Pasfoto
      toast.success("Background berhasil dihapus!");
    } catch (error) {
      console.error(error);
      toast.error("Gagal menghapus background");
    } finally {
      setIsRemovingBg(false);
    }
  };

  const applyCrop = async () => {
    if (!completedCrop || !imgRef.current) return;
    const canvas = document.createElement("canvas");
    const image = imgRef.current;
    const scaleX = image.naturalWidth / image.width;
    const scaleY = image.naturalHeight / image.height;
    
    canvas.width = completedCrop.width * scaleX;
    canvas.height = completedCrop.height * scaleY;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    
    ctx.drawImage(
      image,
      completedCrop.x * scaleX,
      completedCrop.y * scaleY,
      completedCrop.width * scaleX,
      completedCrop.height * scaleY,
      0,
      0,
      completedCrop.width * scaleX,
      completedCrop.height * scaleY
    );
    
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      setImageUrl(url);
      setIsCropping(false);
      toast.success("Foto berhasil di-crop");
    }, "image/png");
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      className="flex-1 min-h-0 overflow-y-auto"
    >
      <div className="max-w-4xl mx-auto space-y-6 py-2 pb-6">

        {/* Header Info */}
        <div className="flex items-center gap-3 px-1">
          <div className="p-2 rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-600 shadow-lg shadow-violet-500/20">
            <Printer className="w-5 h-5 text-white" />
          </div>
          <div>
            <h3 className="font-bold text-zinc-900 dark:text-white text-base">Cetak Pas Foto</h3>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">Upload foto → pilih ukuran → preview → cetak</p>
          </div>
        </div>

        {!imageUrl ? (
          <UploadArea onFile={handleFile} />
        ) : (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="grid grid-cols-1 lg:grid-cols-5 gap-5"
          >
            {/* ── Left Panel: Controls ── */}
            <div className="lg:col-span-2 space-y-4">

              {/* Source Photo */}
              <div className="rounded-2xl overflow-hidden bg-white/50 dark:bg-zinc-900/40 border border-black/5 dark:border-white/5 p-3 relative">
                <div className="aspect-[3/4] relative rounded-xl overflow-hidden bg-zinc-100 dark:bg-zinc-800 checkerboard-bg">
                  <img
                    src={imageUrl}
                    alt="Foto sumber"
                    className="w-full h-full object-contain"
                    style={{ filter: `brightness(${brightness}%) contrast(${contrast}%)`, backgroundColor: bgColor === 'transparent' ? 'transparent' : bgColor }}
                  />
                </div>
                <button
                  onClick={handleReset}
                  className="absolute top-5 right-5 p-1.5 rounded-full bg-white/80 dark:bg-zinc-800/80 text-zinc-600 dark:text-zinc-300 hover:text-red-500 dark:hover:text-red-400 shadow-sm transition-colors z-10"
                >
                  <X className="w-4 h-4" />
                </button>
                <div className="flex gap-2 mt-3">
                  <Button variant="outline" size="sm" onClick={() => setIsCropping(true)} className="flex-1 h-8 text-xs bg-white dark:bg-zinc-950 hover:text-blue-500">
                    <Crop className="w-3 h-3 mr-1" /> Crop
                  </Button>
                  <Button variant="outline" size="sm" onClick={handleRemoveBg} disabled={isRemovingBg} className="flex-1 h-8 text-xs bg-white dark:bg-zinc-950 hover:text-pink-500">
                    {isRemovingBg ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <Scissors className="w-3 h-3 mr-1" />} Hapus BG
                  </Button>
                </div>
              </div>

              {/* Photo Size Selection */}
              <div className="rounded-2xl bg-white/50 dark:bg-zinc-900/40 border border-black/5 dark:border-white/5 p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Crop className="w-4 h-4 text-violet-500" />
                  <span className="text-sm font-semibold text-zinc-700 dark:text-zinc-200">Ukuran Foto</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {PHOTO_SIZES.map((ps) => (
                    <button
                      key={ps.id}
                      onClick={() => setSelectedPhotoId(ps.id)}
                      className={`p-2.5 rounded-xl border text-left transition-all duration-200 ${
                        selectedPhotoId === ps.id
                          ? "bg-violet-500 border-violet-500 text-white shadow-md shadow-violet-500/20"
                          : "bg-white/60 dark:bg-zinc-800/60 border-black/5 dark:border-white/5 text-zinc-700 dark:text-zinc-300 hover:border-violet-300 dark:hover:border-violet-600"
                      }`}
                    >
                      <div className="text-xs font-bold">{ps.label}</div>
                      <div className={`text-[10px] mt-0.5 ${selectedPhotoId === ps.id ? "text-violet-100" : "text-zinc-400"}`}>{ps.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Paper Size Selection */}
              <div className="rounded-2xl bg-white/50 dark:bg-zinc-900/40 border border-black/5 dark:border-white/5 p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-fuchsia-500" />
                  <span className="text-sm font-semibold text-zinc-700 dark:text-zinc-200">Ukuran Kertas</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {PAPER_SIZES.map((pp) => (
                    <button
                      key={pp.id}
                      onClick={() => setSelectedPaperId(pp.id)}
                      className={`p-2.5 rounded-xl border text-left transition-all duration-200 ${
                        selectedPaperId === pp.id
                          ? "bg-fuchsia-500 border-fuchsia-500 text-white shadow-md shadow-fuchsia-500/20"
                          : "bg-white/60 dark:bg-zinc-800/60 border-black/5 dark:border-white/5 text-zinc-700 dark:text-zinc-300 hover:border-fuchsia-300 dark:hover:border-fuchsia-600"
                      }`}
                    >
                      <div className="text-xs font-bold">{pp.label}</div>
                      <div className={`text-[10px] mt-0.5 ${selectedPaperId === pp.id ? "text-fuchsia-100" : "text-zinc-400"}`}>{pp.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Advanced Settings */}
              <div className="rounded-2xl bg-white/50 dark:bg-zinc-900/40 border border-black/5 dark:border-white/5 overflow-hidden">
                <button
                  onClick={() => setShowSettings(!showSettings)}
                  className="w-full flex items-center justify-between p-4 hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                >
                  <div className="flex items-center gap-2">
                    <Settings2 className="w-4 h-4 text-zinc-400" />
                    <span className="text-sm font-semibold text-zinc-700 dark:text-zinc-200">Penyesuaian Foto</span>
                  </div>
                  <ChevronDown className={`w-4 h-4 text-zinc-400 transition-transform ${showSettings ? "rotate-180" : ""}`} />
                </button>
                <AnimatePresence>
                  {showSettings && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="px-4 pb-4 space-y-4">
                        <div>
                          <div className="flex justify-between text-xs text-zinc-500 mb-2">
                            <span>Kecerahan</span>
                            <span className="font-mono font-medium text-zinc-700 dark:text-zinc-300">{brightness}%</span>
                          </div>
                          <input
                            type="range" min="50" max="150" value={brightness}
                            onChange={(e) => setBrightness(+e.target.value)}
                            className="w-full h-2 rounded-full appearance-none cursor-pointer accent-violet-500 bg-zinc-200 dark:bg-zinc-700"
                          />
                        </div>
                        <div>
                          <div className="flex justify-between text-xs text-zinc-500 mb-2">
                            <span>Kontras</span>
                            <span className="font-mono font-medium text-zinc-700 dark:text-zinc-300">{contrast}%</span>
                          </div>
                          <input
                            type="range" min="50" max="150" value={contrast}
                            onChange={(e) => setContrast(+e.target.value)}
                            className="w-full h-2 rounded-full appearance-none cursor-pointer accent-violet-500 bg-zinc-200 dark:bg-zinc-700"
                          />
                        </div>
                        <div>
                          <div className="flex justify-between text-xs text-zinc-500 mb-2">
                            <span>Warna Background</span>
                          </div>
                          <div className="flex gap-2">
                            {[
                              { id: "transparent", color: "transparent", border: "border-zinc-300 dark:border-zinc-700 border-dashed" },
                              { id: "#005bb5", color: "#005bb5", border: "border-blue-700" },
                              { id: "#c21807", color: "#c21807", border: "border-red-700" },
                            ].map(bg => (
                              <button
                                key={bg.id}
                                onClick={() => setBgColor(bg.id)}
                                className={`w-8 h-8 rounded-full border-2 transition-all ${bgColor === bg.id ? 'ring-2 ring-violet-500 ring-offset-2 dark:ring-offset-zinc-900 scale-110' : ''} ${bg.border}`}
                                style={{ backgroundColor: bg.id === 'transparent' ? '#fff' : bg.color }}
                                title={bg.id}
                              />
                            ))}
                          </div>
                        </div>
                        <button
                          onClick={() => { setBrightness(100); setContrast(100); setBgColor("transparent"); }}
                          className="text-xs text-violet-500 hover:underline"
                        >
                          Reset ke default
                        </button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

            </div>

            {/* ── Right Panel: Preview ── */}
            <div className="lg:col-span-3 space-y-4">

              {/* Stats Bar */}
              <div className="grid grid-cols-3 gap-3">
                {[
                  { label: "Foto", value: `${total} lembar`, icon: <Camera className="w-4 h-4" />, color: "text-violet-600 dark:text-violet-400" },
                  { label: "Layout", value: `${cols} × ${rows}`, icon: <Layers className="w-4 h-4" />, color: "text-fuchsia-600 dark:text-fuchsia-400" },
                  { label: "Kertas", value: paperSize.label, icon: <Printer className="w-4 h-4" />, color: "text-blue-600 dark:text-blue-400" },
                ].map((stat) => (
                  <div key={stat.label} className="rounded-xl bg-white/60 dark:bg-zinc-900/40 border border-black/5 dark:border-white/5 p-3 flex flex-col items-center text-center gap-1">
                    <div className={stat.color}>{stat.icon}</div>
                    <div className="text-base font-bold text-zinc-900 dark:text-white">{stat.value}</div>
                    <div className="text-[10px] text-zinc-400">{stat.label}</div>
                  </div>
                ))}
              </div>

              {/* Preview */}
              <div className="rounded-2xl bg-white/50 dark:bg-zinc-900/40 border border-black/5 dark:border-white/5 p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <Eye className="w-4 h-4 text-blue-500" />
                  <span className="text-sm font-semibold text-zinc-700 dark:text-zinc-200">Preview Cetakan</span>
                  <span className="ml-auto text-[10px] text-zinc-400 bg-zinc-100 dark:bg-zinc-800 px-2 py-0.5 rounded-full">
                    {photoSize.label} di {paperSize.label}
                  </span>
                </div>
                <PreviewCanvas
                  imageUrl={imageUrl}
                  photoSize={photoSize}
                  paperSize={paperSize}
                  cols={cols}
                  rows={rows}
                  brightness={brightness}
                  contrast={contrast}
                  bgColor={bgColor}
                />
              </div>

              {/* Print Button */}
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={handlePrint}
                className="w-full py-4 rounded-2xl bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-700 hover:to-fuchsia-700 text-white font-bold text-base shadow-xl shadow-violet-500/25 flex items-center justify-center gap-3 transition-all"
              >
                <Printer className="w-5 h-5" />
                Cetak {total} Pas Foto — Kertas {paperSize.label}
              </motion.button>

              {/* Print Tips */}
              <div className="rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200/50 dark:border-amber-500/20 p-3 flex gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
                <div className="text-xs text-amber-700 dark:text-amber-300 space-y-1">
                  <p className="font-semibold">Tips Cetak:</p>
                  <p>• Pastikan skala cetak <strong>100%</strong> (jangan &quot;Fit to page&quot;)</p>
                  <p>• Pilih <strong>Actual Size</strong> di dialog cetak printer</p>
                  <p>• Gunakan kertas foto glossy untuk hasil terbaik</p>
                  <p>• Set ukuran kertas sesuai pilihan (<strong>{paperSize.label}</strong>)</p>
                </div>
              </div>

              {/* Crop Dialog */}
              <Dialog open={isCropping} onOpenChange={setIsCropping}>
                <DialogContent className="sm:max-w-xl">
                  <DialogHeader>
                    <DialogTitle>Crop Foto ({photoSize.label})</DialogTitle>
                  </DialogHeader>
                  <div className="relative w-full max-h-[60vh] overflow-auto flex justify-center bg-zinc-100 dark:bg-zinc-900 rounded-lg checkerboard-bg">
                    <ReactCrop
                      crop={crop}
                      onChange={(_, percentCrop) => setCrop(percentCrop)}
                      onComplete={(c) => setCompletedCrop(c)}
                      aspect={photoSize.widthCm / photoSize.heightCm}
                      className="max-h-full"
                    >
                      <img
                        ref={imgRef}
                        alt="Crop target"
                        src={imageUrl}
                        className="max-w-full object-contain"
                        style={{ filter: `brightness(${brightness}%) contrast(${contrast}%)`, backgroundColor: bgColor === 'transparent' ? 'transparent' : bgColor }}
                      />
                    </ReactCrop>
                  </div>
                  <div className="flex justify-end gap-2 mt-4">
                    <Button variant="outline" onClick={() => setIsCropping(false)}>Batal</Button>
                    <Button onClick={applyCrop} disabled={!completedCrop?.width || !completedCrop?.height}>Terapkan Crop</Button>
                  </div>
                </DialogContent>
              </Dialog>
            </div>
          </motion.div>
        )}
      </div>
    </motion.div>
  );
}
