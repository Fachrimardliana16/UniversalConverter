"use client";

import { useState, useRef, useEffect } from "react";
import { Scissors, RotateCw, Droplets, Minimize, Maximize, Loader2, Sparkles, Presentation, Archive, Crop as CropIcon, Shield, LayoutGrid } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { PDFDocument, rgb, degrees } from "pdf-lib";
import imageCompression from "browser-image-compression";
import { removeBackground } from "@imgly/background-removal";
import Tesseract from "tesseract.js";
import { getPalette } from "colorthief";
import jsQR from "jsqr";

// Phase 3 Imports
import Upscaler from "upscaler";
import ReactCrop, { type Crop } from "react-image-crop";
import "react-image-crop/dist/ReactCrop.css";
import pptxgen from "pptxgenjs";
import JSZip from "jszip";
import * as pdfjsLib from "pdfjs-dist";

// Setup PDF.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.mjs`;

interface MediaToolsProps {
  file: File;
}

export function MediaTools({ file }: MediaToolsProps) {
  const isPdf = file.type.includes("pdf") || file.name.toLowerCase().endsWith(".pdf");
  const isImage = file.type.startsWith("image/");
  const isVideo = file.type.startsWith("video/");

  const [isLoading, setIsLoading] = useState(false);
  const [activeDialog, setActiveDialog] = useState<string | null>(null);

  // Tool States
  const [splitPages, setSplitPages] = useState("");
  const [rotateAngle, setRotateAngle] = useState("90");
  const [watermarkText, setWatermarkText] = useState("");
  const [compressSize, setCompressSize] = useState("1");
  const [resizeDimension, setResizeDimension] = useState("1920");
  const [ocrLang, setOcrLang] = useState("eng");
  const [passwordPdf, setPasswordPdf] = useState("");

  const [palette, setPalette] = useState<any>(null);
  const [scannedQr, setScannedQr] = useState<string | null>(null);

  // Crop States
  const [crop, setCrop] = useState<Crop>();
  const [completedCrop, setCompletedCrop] = useState<any>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const [imageSrc, setImageSrc] = useState<string>("");

  useEffect(() => {
    if (activeDialog === 'crop' && isImage) {
      const url = URL.createObjectURL(file);
      setImageSrc(url);
      return () => URL.revokeObjectURL(url);
    }
  }, [activeDialog, file, isImage]);

  const triggerDownload = (blob: Blob, suffix: string, ext: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${file.name.split('.')[0]}_${suffix}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
    setActiveDialog(null);
  };

  // --- PDF TOOLS (PHASE 1 & 2) ---
  const handleSplitPdf = async () => {
    if (!splitPages) return;
    setIsLoading(true);
    try {
      const arrayBuffer = await file.arrayBuffer();
      const pdfDoc = await PDFDocument.load(arrayBuffer);
      const newPdf = await PDFDocument.create();

      const pages = splitPages.split(",").map(s => parseInt(s.trim()) - 1).filter(n => !isNaN(n) && n >= 0 && n < pdfDoc.getPageCount());
      if (pages.length === 0) throw new Error("Invalid page numbers");

      const copiedPages = await newPdf.copyPages(pdfDoc, pages);
      copiedPages.forEach(page => newPdf.addPage(page));

      const pdfBytes = await newPdf.save();
      triggerDownload(new Blob([pdfBytes as any], { type: "application/pdf" }), "split", "pdf");
      toast.success("PDF split successful!");
    } catch (e: any) {
      toast.error(e.message || "Failed to split PDF");
    } finally {
      setIsLoading(false);
    }
  };

  const handleRotatePdf = async () => {
    setIsLoading(true);
    try {
      const arrayBuffer = await file.arrayBuffer();
      const pdfDoc = await PDFDocument.load(arrayBuffer);
      const pages = pdfDoc.getPages();
      const angle = parseInt(rotateAngle);

      pages.forEach(page => {
        page.setRotation(degrees(page.getRotation().angle + angle));
      });

      const pdfBytes = await pdfDoc.save();
      triggerDownload(new Blob([pdfBytes.buffer as ArrayBuffer], { type: "application/pdf" }), "rotated", "pdf");
      toast.success("PDF rotated successful!");
    } catch (e: any) {
      toast.error("Failed to rotate PDF");
    } finally {
      setIsLoading(false);
    }
  };

  const handleWatermarkPdf = async () => {
    if (!watermarkText) return;
    setIsLoading(true);
    try {
      const arrayBuffer = await file.arrayBuffer();
      const pdfDoc = await PDFDocument.load(arrayBuffer);
      const pages = pdfDoc.getPages();

      pages.forEach(page => {
        const { width, height } = page.getSize();
        page.drawText(watermarkText, {
          x: width / 4,
          y: height / 2,
          size: 50,
          color: rgb(0.75, 0.75, 0.75),
          opacity: 0.5,
          rotate: degrees(45),
        });
      });

      const pdfBytes = await pdfDoc.save();
      triggerDownload(new Blob([pdfBytes.buffer as ArrayBuffer], { type: "application/pdf" }), "watermarked", "pdf");
      toast.success("Watermark added!");
    } catch (e: any) {
      toast.error("Failed to add watermark");
    } finally {
      setIsLoading(false);
    }
  };

  const handleCompressPdf = async () => {
    setIsLoading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("http://localhost:8080/api/compress-pdf", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) throw new Error("Compression failed");
      
      const blob = await res.blob();
      triggerDownload(blob, "compressed", "pdf");
      toast.success("PDF compressed successfully!");
    } catch (error: any) {
      console.error("Compress PDF error:", error);
      toast.error("Failed to compress PDF");
    } finally {
      setIsLoading(false);
    }
  };

  const handleProtectPdf = async () => {
    if (!passwordPdf) return;
    setIsLoading(true);
    toast.info("Protecting PDF...");
    const formData = new FormData();
    formData.append("file", file);
    formData.append("password", passwordPdf);

    try {
      const res = await fetch("http://localhost:8080/api/protect-pdf", {
        method: "POST",
        body: formData,
      });
      if (!res.ok) throw new Error("Server failed to protect PDF");
      const blob = await res.blob();
      triggerDownload(blob, "protected", "pdf");
      toast.success("PDF Protected successfully!");
    } catch (error: any) {
      console.error("Protect PDF error:", error);
      toast.error("Failed to protect PDF");
    } finally {
      setIsLoading(false);
    }
  };

  // --- PDF TOOLS (PHASE 3) ---
  const extractPdfPagesAsImages = async (): Promise<string[]> => {
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    const images: string[] = [];
    const scale = 2.0;

    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      canvas.height = viewport.height;
      canvas.width = viewport.width;

      if (ctx) {
        await page.render({ canvasContext: ctx, canvas, viewport } as any).promise;
        images.push(canvas.toDataURL("image/jpeg", 0.9));
      }
    }
    return images;
  };

  const handlePdfToImagesZip = async () => {
    setIsLoading(true);
    toast.info("Extracting pages... this might take a moment.");
    try {
      const images = await extractPdfPagesAsImages();
      const zip = new JSZip();
      
      images.forEach((dataUrl, index) => {
        const base64 = dataUrl.split(',')[1];
        zip.file(`page_${index + 1}.jpg`, base64, { base64: true });
      });

      const blob = await zip.generateAsync({ type: "blob" });
      triggerDownload(blob, "pages", "zip");
      toast.success("Images extracted to ZIP!");
    } catch (error) {
      console.error(error);
      toast.error("Failed to extract images");
    } finally {
      setIsLoading(false);
    }
  };

  const handlePdfToPptx = async () => {
    setIsLoading(true);
    toast.info("Generating Presentation...");
    try {
      const images = await extractPdfPagesAsImages();
      const pptx = new pptxgen();

      images.forEach((dataUrl) => {
        const slide = pptx.addSlide();
        slide.addImage({ data: dataUrl, w: "100%", h: "100%", x: 0, y: 0 });
      });

      const blob = await pptx.write({ outputType: "blob" });
      triggerDownload(blob as Blob, "presentation", "pptx");
      toast.success("PowerPoint generated!");
    } catch (error) {
      console.error(error);
      toast.error("Failed to convert to PPTX");
    } finally {
      setIsLoading(false);
    }
  };


  // --- IMAGE TOOLS (PHASE 1 & 2) ---
  const handleCompressImage = async () => {
    setIsLoading(true);
    try {
      const options = {
        maxSizeMB: parseFloat(compressSize),
        maxWidthOrHeight: 4096,
        useWebWorker: true
      };
      const compressedFile = await imageCompression(file, options);
      triggerDownload(compressedFile, "compressed", file.name.split('.').pop() || "jpg");
      toast.success("Image compressed!");
    } catch (error) {
      toast.error("Failed to compress image");
    } finally {
      setIsLoading(false);
    }
  };

  const handleResizeImage = async () => {
    setIsLoading(true);
    try {
      const options = {
        maxSizeMB: 10,
        maxWidthOrHeight: parseInt(resizeDimension),
        useWebWorker: true
      };
      const resizedFile = await imageCompression(file, options);
      triggerDownload(resizedFile, "resized", file.name.split('.').pop() || "jpg");
      toast.success("Image resized!");
    } catch (error) {
      toast.error("Failed to resize image");
    } finally {
      setIsLoading(false);
    }
  };

  const handleRemoveBg = async () => {
    setIsLoading(true);
    toast.info("AI is analyzing background...");
    try {
      const blob = await removeBackground(file);
      triggerDownload(blob, "nobg", "png");
      toast.success("Background removed!");
    } catch (error) {
      console.error(error);
      toast.error("Failed to remove background");
    } finally {
      setIsLoading(false);
    }
  };

  const handleOcr = async () => {
    setIsLoading(true);
    toast.info("Analyzing text. This may take a moment...");
    try {
      const result = await Tesseract.recognize(file, ocrLang);
      const textBlob = new Blob([result.data.text], { type: "text/plain" });
      triggerDownload(textBlob, "ocr", "txt");
      toast.success("Text extracted!");
    } catch (error) {
      toast.error("Failed to extract text");
    } finally {
      setIsLoading(false);
    }
  };

  // --- IMAGE TOOLS (PHASE 3 & EXTRAS) ---
  const handleExifStrip = async () => {
    setIsLoading(true);
    toast.info("Stripping EXIF and Metadata...");
    try {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.src = url;
      await new Promise(r => img.onload = r);

      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(img, 0, 0);
        // Exporting from canvas inherently strips EXIF data because it only saves pixel data
        canvas.toBlob((blob) => {
          if (blob) {
            triggerDownload(blob, "stripped", "jpg");
            toast.success("Metadata completely removed!");
          }
        }, "image/jpeg", 1.0); // 100% quality to prevent loss
      }
      URL.revokeObjectURL(url);
    } catch (error) {
      toast.error("Failed to strip metadata");
    } finally {
      setIsLoading(false);
    }
  };

  const handleFaviconGen = async () => {
    setIsLoading(true);
    toast.info("Generating Favicon package...");
    try {
      const sizes = [
        { name: "favicon-16x16.png", size: 16 },
        { name: "favicon-32x32.png", size: 32 },
        { name: "apple-touch-icon.png", size: 180 },
        { name: "android-chrome-192x192.png", size: 192 },
        { name: "android-chrome-512x512.png", size: 512 }
      ];

      const url = URL.createObjectURL(file);
      const img = new Image();
      img.src = url;
      await new Promise(r => img.onload = r);

      const zip = new JSZip();

      for (const s of sizes) {
        const canvas = document.createElement("canvas");
        canvas.width = s.size;
        canvas.height = s.size;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(img, 0, 0, s.size, s.size);
          
          const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/png"));
          if (blob) {
            zip.file(s.name, blob);
          }
        }
      }

      // Add a basic site.webmanifest
      const manifest = {
        name: "My App",
        short_name: "App",
        icons: [
          { src: "/android-chrome-192x192.png", sizes: "192x192", type: "image/png" },
          { src: "/android-chrome-512x512.png", sizes: "512x512", type: "image/png" }
        ],
        theme_color: "#ffffff",
        background_color: "#ffffff",
        display: "standalone"
      };
      zip.file("site.webmanifest", JSON.stringify(manifest, null, 2));

      const zipBlob = await zip.generateAsync({ type: "blob" });
      triggerDownload(zipBlob, "favicons", "zip");
      toast.success("Favicon package generated!");
      URL.revokeObjectURL(url);
    } catch (error) {
      toast.error("Failed to generate favicons");
    } finally {
      setIsLoading(false);
    }
  };

  const handleExtractPalette = async () => {
    setIsLoading(true);
    toast.info("Extracting colors...");
    try {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.crossOrigin = "Anonymous";
      img.src = url;
      await new Promise(r => img.onload = r);
      
      const p = await (getPalette as any)(img, 5) as number[][];
      
      const rgbToHex = (r: number, g: number, b: number) => 
        "#" + (1 << 24 | r << 16 | g << 8 | b).toString(16).slice(1).toUpperCase();

      const paletteObj = {
        "Dominant": { hex: rgbToHex(p[0][0], p[0][1], p[0][2]) },
        "Palette 1": { hex: rgbToHex(p[1][0], p[1][1], p[1][2]) },
        "Palette 2": { hex: rgbToHex(p[2][0], p[2][1], p[2][2]) },
        "Palette 3": { hex: rgbToHex(p[3][0], p[3][1], p[3][2]) },
        "Palette 4": { hex: rgbToHex(p[4][0], p[4][1], p[4][2]) },
      };

      setPalette(paletteObj);
      setActiveDialog('palette');
      URL.revokeObjectURL(url);
    } catch (error) {
      toast.error("Failed to extract palette");
    } finally {
      setIsLoading(false);
    }
  };

  const handleScanQr = async () => {
    setIsLoading(true);
    toast.info("Scanning for QR code...");
    try {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.src = url;
      await new Promise(r => img.onload = r);
      
      const canvas = document.createElement("canvas");
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(img, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imageData.data, imageData.width, imageData.height);
        if (code) {
          setScannedQr(code.data);
          setActiveDialog('qr_result');
        } else {
          toast.error("No QR code found in this image.");
        }
      }
      URL.revokeObjectURL(url);
    } catch (error) {
      toast.error("Failed to scan image");
    } finally {
      setIsLoading(false);
    }
  };

  const handleUpscaleImage = async () => {
    setIsLoading(true);
    toast.info("Upscaling image... Your Mac is working hard!");
    try {
      const upscaler = new Upscaler();
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.src = url;
      await new Promise(r => img.onload = r);
      
      const upscaledSrc = await upscaler.upscale(img);
      const res = await fetch(upscaledSrc);
      const blob = await res.blob();
      
      triggerDownload(blob, "upscaled", "png");
      toast.success("Image upscaled!");
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error(error);
      toast.error("Failed to upscale image. Might be out of memory.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleCropImage = () => {
    if (!completedCrop || !imgRef.current) return;
    try {
      const canvas = document.createElement("canvas");
      const scaleX = imgRef.current.naturalWidth / imgRef.current.width;
      const scaleY = imgRef.current.naturalHeight / imgRef.current.height;
      const ctx = canvas.getContext("2d");
      
      if (!ctx) return;

      const pixelRatio = window.devicePixelRatio;
      canvas.width = Math.floor(completedCrop.width * scaleX * pixelRatio);
      canvas.height = Math.floor(completedCrop.height * scaleY * pixelRatio);

      ctx.scale(pixelRatio, pixelRatio);
      ctx.imageSmoothingQuality = "high";

      const cropX = completedCrop.x * scaleX;
      const cropY = completedCrop.y * scaleY;
      const cropWidth = completedCrop.width * scaleX;
      const cropHeight = completedCrop.height * scaleY;

      ctx.drawImage(imgRef.current, cropX, cropY, cropWidth, cropHeight, 0, 0, cropWidth, cropHeight);

      canvas.toBlob((blob) => {
        if (blob) {
          triggerDownload(blob, "cropped", "png");
          toast.success("Image cropped!");
        }
      }, "image/png", 1);
    } catch (e) {
      toast.error("Failed to crop image");
    }
  };

  if (!isPdf && !isImage) return null;

  return (
    <div className="flex gap-2 mt-2 pt-3 border-t border-zinc-100 dark:border-zinc-800 overflow-x-auto pb-4 hide-scrollbar">
      <span className="text-xs text-zinc-400 font-medium my-auto mr-2 shrink-0">Tools:</span>
      
      {isPdf && (
        <div className="flex gap-2 shrink-0">
          <Button variant="outline" size="sm" onClick={() => setActiveDialog('split')} className="h-7 text-xs rounded-full px-3 bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-blue-500"><Scissors className="w-3 h-3 mr-1" /> Split</Button>
          <Dialog open={activeDialog === 'split'} onOpenChange={(open) => setActiveDialog(open ? 'split' : null)}>
            <DialogContent className="sm:max-w-md"><DialogHeader><DialogTitle>Split PDF</DialogTitle></DialogHeader><Input value={splitPages} onChange={(e) => setSplitPages(e.target.value)} placeholder="1, 2, 3" /><Button onClick={handleSplitPdf} disabled={isLoading || !splitPages} className="w-full">{isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Execute</Button></DialogContent>
          </Dialog>

          <Button variant="outline" size="sm" onClick={() => setActiveDialog('rotate')} className="h-7 text-xs rounded-full px-3 bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-green-500"><RotateCw className="w-3 h-3 mr-1" /> Rotate</Button>
          <Dialog open={activeDialog === 'rotate'} onOpenChange={(open) => setActiveDialog(open ? 'rotate' : null)}>
            <DialogContent className="sm:max-w-md"><DialogHeader><DialogTitle>Rotate PDF</DialogTitle></DialogHeader>
              <Select value={rotateAngle} onValueChange={(v) => v && setRotateAngle(v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="90">90 Deg</SelectItem><SelectItem value="180">180 Deg</SelectItem><SelectItem value="270">270 Deg</SelectItem></SelectContent>
              </Select>
            <Button onClick={handleRotatePdf} disabled={isLoading} className="w-full">{isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Execute</Button></DialogContent>
          </Dialog>

          <Button variant="outline" size="sm" onClick={() => setActiveDialog('watermark')} className="h-7 text-xs rounded-full px-3 bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-purple-500"><Droplets className="w-3 h-3 mr-1" /> Watermark</Button>
          <Dialog open={activeDialog === 'watermark'} onOpenChange={(open) => setActiveDialog(open ? 'watermark' : null)}>
            <DialogContent className="sm:max-w-md"><DialogHeader><DialogTitle>Add Watermark</DialogTitle></DialogHeader><Input value={watermarkText} onChange={(e) => setWatermarkText(e.target.value)} placeholder="CONFIDENTIAL" /><Button onClick={handleWatermarkPdf} disabled={isLoading || !watermarkText} className="w-full">{isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Execute</Button></DialogContent>
          </Dialog>

          <Button variant="outline" size="sm" onClick={handleCompressPdf} disabled={isLoading} className="h-7 text-xs rounded-full px-3 bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-orange-500">
            {isLoading ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <Minimize className="w-3 h-3 mr-1" />} Compress
          </Button>

          {/* PHASE 3 PDF TOOLS */}
          <Button variant="outline" size="sm" onClick={handlePdfToImagesZip} disabled={isLoading} className="h-7 text-xs rounded-full px-3 bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-red-500">
            {isLoading ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <Archive className="w-3 h-3 mr-1" />} To Images (ZIP)
          </Button>

          <Button variant="outline" size="sm" onClick={handlePdfToPptx} disabled={isLoading} className="h-7 text-xs rounded-full px-3 bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-orange-600">
            {isLoading ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <Presentation className="w-3 h-3 mr-1" />} To PPTX
          </Button>

          <Button variant="outline" size="sm" onClick={() => setActiveDialog('protect')} className="h-7 text-xs rounded-full px-3 bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-red-500"><Shield className="w-3 h-3 mr-1" /> Protect</Button>
          <Dialog open={activeDialog === 'protect'} onOpenChange={(open) => setActiveDialog(open ? 'protect' : null)}>
            <DialogContent className="sm:max-w-md"><DialogHeader><DialogTitle>Protect PDF</DialogTitle></DialogHeader><Input type="password" value={passwordPdf} onChange={(e) => setPasswordPdf(e.target.value)} placeholder="Enter password" /><Button onClick={handleProtectPdf} disabled={isLoading || !passwordPdf} className="w-full">{isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Execute</Button></DialogContent>
          </Dialog>
        </div>
      )}

      {isImage && (
        <div className="flex gap-2 shrink-0">
          <Button variant="outline" size="sm" onClick={() => setActiveDialog('compress')} className="h-7 text-xs rounded-full px-3"><Minimize className="w-3 h-3 mr-1" /> Compress</Button>
          <Dialog open={activeDialog === 'compress'} onOpenChange={(open) => setActiveDialog(open ? 'compress' : null)}>
            <DialogContent className="sm:max-w-md"><DialogHeader><DialogTitle>Compress Image</DialogTitle></DialogHeader><Input type="number" step="0.1" value={compressSize} onChange={(e) => setCompressSize(e.target.value)} /><Button onClick={handleCompressImage} disabled={isLoading} className="w-full">Execute</Button></DialogContent>
          </Dialog>

          <Button variant="outline" size="sm" onClick={() => setActiveDialog('resize')} className="h-7 text-xs rounded-full px-3"><Maximize className="w-3 h-3 mr-1" /> Resize</Button>
          <Dialog open={activeDialog === 'resize'} onOpenChange={(open) => setActiveDialog(open ? 'resize' : null)}>
            <DialogContent className="sm:max-w-md"><DialogHeader><DialogTitle>Resize Image</DialogTitle></DialogHeader><Input type="number" step="100" value={resizeDimension} onChange={(e) => setResizeDimension(e.target.value)} /><Button onClick={handleResizeImage} disabled={isLoading} className="w-full">Execute</Button></DialogContent>
          </Dialog>

          <Button variant="outline" size="sm" onClick={handleRemoveBg} disabled={isLoading} className="h-7 text-xs rounded-full px-3 hover:text-pink-500">
            {isLoading ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <Scissors className="w-3 h-3 mr-1" />} Remove BG
          </Button>

          <Button variant="outline" size="sm" onClick={() => setActiveDialog('ocr')} className="h-7 text-xs rounded-full px-3 hover:text-cyan-500">OCR Text</Button>
          <Dialog open={activeDialog === 'ocr'} onOpenChange={(open) => setActiveDialog(open ? 'ocr' : null)}>
            <DialogContent className="sm:max-w-md"><DialogHeader><DialogTitle>Extract Text</DialogTitle></DialogHeader>
              <Select value={ocrLang} onValueChange={(v) => v && setOcrLang(v)}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="eng">English</SelectItem><SelectItem value="ind">Indonesian</SelectItem></SelectContent></Select>
              <Button onClick={handleOcr} disabled={isLoading} className="w-full">Extract Text</Button>
            </DialogContent>
          </Dialog>

          {/* PHASE 3 IMAGE TOOLS */}
          <Button variant="outline" size="sm" onClick={handleUpscaleImage} disabled={isLoading} className="h-7 text-xs rounded-full px-3 bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-indigo-500">
            {isLoading ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <Sparkles className="w-3 h-3 mr-1" />} Upscale (AI)
          </Button>

          <Button variant="outline" size="sm" onClick={handleExtractPalette} disabled={isLoading} className="h-7 text-xs rounded-full px-3 bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-purple-500">
            Palette
          </Button>
          
          <Button variant="outline" size="sm" onClick={handleScanQr} disabled={isLoading} className="h-7 text-xs rounded-full px-3 bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-green-500">
            Scan QR
          </Button>

          <Button variant="outline" size="sm" onClick={handleExifStrip} disabled={isLoading} className="h-7 text-xs rounded-full px-3 bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-red-500">
            {isLoading ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <Shield className="w-3 h-3 mr-1" />} Strip EXIF
          </Button>

          <Button variant="outline" size="sm" onClick={handleFaviconGen} disabled={isLoading} className="h-7 text-xs rounded-full px-3 bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-fuchsia-500">
            {isLoading ? <Loader2 className="w-3 h-3 mr-1 animate-spin" /> : <LayoutGrid className="w-3 h-3 mr-1" />} Favicon Gen
          </Button>

          <Button variant="outline" size="sm" onClick={() => setActiveDialog('crop')} className="h-7 text-xs rounded-full px-3 bg-zinc-50 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400 hover:text-emerald-500"><CropIcon className="w-3 h-3 mr-1" /> Crop</Button>
          <Dialog open={activeDialog === 'crop'} onOpenChange={(open) => setActiveDialog(open ? 'crop' : null)}>
            <DialogContent className="sm:max-w-xl">
              <DialogHeader><DialogTitle>Crop Image</DialogTitle><DialogDescription>Drag to select area.</DialogDescription></DialogHeader>
              <div className="flex justify-center bg-black/5 rounded-lg overflow-hidden max-h-[60vh]">
                {imageSrc && (
                  <ReactCrop crop={crop} onChange={(_, percentCrop) => setCrop(percentCrop)} onComplete={(c) => setCompletedCrop(c)}>
                    <img ref={imgRef} src={imageSrc} className="max-w-full max-h-[60vh] object-contain" />
                  </ReactCrop>
                )}
              </div>
              <Button onClick={handleCropImage} disabled={isLoading || !completedCrop} className="w-full">Execute</Button>
            </DialogContent>
          </Dialog>

          <Dialog open={activeDialog === 'palette'} onOpenChange={(open) => setActiveDialog(open ? 'palette' : null)}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader><DialogTitle>Color Palette</DialogTitle></DialogHeader>
              {palette && (
                <div className="grid grid-cols-2 gap-4">
                  {Object.entries(palette).map(([name, swatch]: any) => swatch && (
                    <div key={name} className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full shadow-sm" style={{ backgroundColor: swatch.hex }} />
                      <div>
                        <div className="font-semibold text-sm">{name}</div>
                        <div className="text-xs text-zinc-500 font-mono">{swatch.hex}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </DialogContent>
          </Dialog>

          <Dialog open={activeDialog === 'qr_result'} onOpenChange={(open) => setActiveDialog(open ? 'qr_result' : null)}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader><DialogTitle>QR Code Content</DialogTitle></DialogHeader>
              <div className="p-4 bg-zinc-100 dark:bg-zinc-900 rounded-lg break-all font-mono text-sm">
                {scannedQr}
              </div>
              <Button onClick={() => navigator.clipboard.writeText(scannedQr || "")} className="w-full">
                Copy to Clipboard
              </Button>
            </DialogContent>
          </Dialog>
        </div>
      )}

      {isVideo && (
        <div className="flex gap-2 shrink-0">
          <Button variant="outline" size="sm" onClick={() => toast.info("Select MP4 and set 'Server Native' mode, or process manually using Converter tab to reduce bitrate.")} className="h-7 text-xs rounded-full px-3 hover:text-blue-500">
            <Minimize className="w-3 h-3 mr-1" /> Compress
          </Button>
        </div>
      )}
    </div>
  );
}
