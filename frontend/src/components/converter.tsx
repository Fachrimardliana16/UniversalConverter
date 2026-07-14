"use client";

import { useState, useRef, useEffect } from "react";
import { FFmpeg } from "@ffmpeg/ffmpeg";
import { fetchFile, toBlobURL } from "@ffmpeg/util";
import { PDFDocument } from "pdf-lib";
import { motion, AnimatePresence } from "framer-motion";
import heic2any from "heic2any";
import Barcode from "react-barcode";
import { MediaTools } from "./media-tools";
import { PasFoto } from "./pas-foto";
import { UploadCloud, File as FileIcon, RefreshCw, Download, CheckCircle2, AlertCircle, Server, X, Play, Globe, Loader2, Zap } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { QRCodeCanvas } from "qrcode.react";
import { toast } from "sonner";

type ConversionStatus = "ready" | "converting" | "done" | "error";

interface FileState {
  id: string;
  file: File;
  targetFormat: string;
  status: ConversionStatus;
  progress: number;
  outputUrl: string | null;
  jobId: string | null;
  useServerEngine: boolean;
  errorMessage?: string;
}

export function Converter() {
  const [appStatus, setAppStatus] = useState<"idle" | "loading_ffmpeg" | "ready" | "error">("idle");
  const [files, setFiles] = useState<FileState[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isMerging, setIsMerging] = useState(false);
  const [activeTab, setActiveTab] = useState<"image" | "video" | "document" | "website" | "utilities" | "pasfoto">("video");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [isGeneratingWebsite, setIsGeneratingWebsite] = useState(false);
  
  const [qrText, setQrText] = useState("");
  const qrRef = useRef<HTMLDivElement>(null);

  const ffmpegRef = useRef(new FFmpeg());
  const fileInputRef = useRef<HTMLInputElement>(null);
  const wsRef = useRef<WebSocket | null>(null);

  const ffmpegLoaded = useRef(false);

  useEffect(() => {
    if (!ffmpegLoaded.current) {
      ffmpegLoaded.current = true;
      loadFFmpeg();
    }
    
    setupWebSocket();
    
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, []);

  const setupWebSocket = () => {
    const ws = new WebSocket("ws://localhost:8080");
    
    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        
        setFiles(prev => prev.map(f => {
          if (f.jobId === data.jobId) {
            if (data.type === "progress") {
              return { ...f, progress: data.progress };
            } else if (data.type === "completed") {
              toast.success(`Server conversion completed: ${f.file.name}`);
              return { ...f, status: "done", outputUrl: `http://localhost:8080${data.outputUrl}`, progress: 100 };
            } else if (data.type === "failed") {
              toast.error(`Server conversion failed: ${f.file.name}`);
              return { ...f, status: "error", errorMessage: data.error };
            }
          }
          return f;
        }));
      } catch (e) {
        console.error("Failed to parse WS message", e);
      }
    };

    wsRef.current = ws;
  };

  const loadFFmpeg = async () => {
    setAppStatus("loading_ffmpeg");
    const baseURL = "https://unpkg.com/@ffmpeg/core@0.12.6/dist/umd";
    const ffmpeg = ffmpegRef.current;
    
    ffmpeg.on("progress", ({ progress }) => {
      setFiles(prev => prev.map(f => {
        if (f.status === "converting" && !f.useServerEngine) {
          return { ...f, progress: Math.round(progress * 100) };
        }
        return f;
      }));
    });

    try {
      await ffmpeg.load({
        coreURL: await toBlobURL(`${baseURL}/ffmpeg-core.js`, "text/javascript"),
        wasmURL: await toBlobURL(`${baseURL}/ffmpeg-core.wasm`, "application/wasm"),
      });
      setAppStatus("ready");
    } catch (error) {
      console.error("Error loading FFmpeg:", error);
      try {
        await ffmpeg.load({
          coreURL: `${baseURL}/ffmpeg-core.js`,
          wasmURL: `${baseURL}/ffmpeg-core.wasm`,
        });
        setAppStatus("ready");
      } catch (fallbackError) {
        console.error("Fallback loading also failed:", fallbackError);
        setAppStatus("error");
        toast.error("Failed to load local conversion engine. Check your connection or AdBlock.");
      }
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processSelectedFiles(e.dataTransfer.files);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      await processSelectedFiles(e.target.files);
    }
  };

  const processSelectedFiles = async (selectedFiles: FileList | File[]) => {
    const processedFiles: File[] = [];
    for (let file of Array.from(selectedFiles)) {
      if (file.name.toLowerCase().endsWith('.heic') || file.type === 'image/heic') {
        try {
          const blob = await heic2any({ blob: file, toType: 'image/jpeg' }) as Blob;
          file = new File([blob], file.name.replace(/\.heic$/i, '.jpg'), { type: 'image/jpeg' });
          toast.success(`Converted HEIC to JPG for processing`);
        } catch (err) {
          console.error("HEIC conversion error:", err);
          toast.error("Failed to parse HEIC file");
        }
      }
      processedFiles.push(file);
    }

    const newFiles: FileState[] = processedFiles.map((file) => {
      const type = file.type;
      let defaultFormat = "mp4";
      
      if (activeTab === "document" || type.includes("pdf") || type.includes("document")) {
        defaultFormat = "docx";
      } else if (type.startsWith("image/")) {
        defaultFormat = "webp";
      } else if (type.startsWith("audio/")) {
        defaultFormat = "mp3";
      } else if (type.startsWith("video/")) {
        defaultFormat = "webm";
      }

      const isLargeFile = file.size > 50 * 1024 * 1024;
      const requiresServer = activeTab === "document" || defaultFormat === "webm" || isLargeFile;

      return {
        id: Math.random().toString(36).substring(7),
        file,
        targetFormat: defaultFormat,
        status: "ready",
        progress: 0,
        outputUrl: null,
        jobId: null,
        useServerEngine: requiresServer
      };
    });

    setFiles(prev => [...prev, ...newFiles]);
  };

  const handleGeneratePdf = async () => {
    setIsGeneratingWebsite(true);
    try {
      const res = await fetch("http://localhost:8080/api/html2pdf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: websiteUrl })
      });
      if (!res.ok) throw new Error("Failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `website_${Date.now()}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Website PDF generated!");
    } catch (e) {
      toast.error("Failed to generate PDF from URL");
    } finally {
      setIsGeneratingWebsite(false);
    }
  };

  const updateFileState = (id: string, updates: Partial<FileState>) => {
    setFiles(prev => prev.map(f => {
      if (f.id === id) {
        const updated = { ...f, ...updates };
        if (updates.targetFormat) {
          if (activeTab === "document" || updates.targetFormat === "webm" || f.file.size > 50 * 1024 * 1024) {
            updated.useServerEngine = true;
          }
        }
        return updated;
      }
      return f;
    }));
  };

  const removeFile = (id: string) => {
    setFiles(prev => prev.filter(f => f.id !== id));
  };

  const convertAll = async () => {
    const filesToConvert = files.filter(f => f.status === "ready" || f.status === "error");
    if (filesToConvert.length === 0) return;

    for (const f of filesToConvert) {
      updateFileState(f.id, { status: "converting", progress: 0, errorMessage: undefined });
      
      if (f.useServerEngine) {
        convertFileOnServer(f);
      } else {
        await convertFileLocally(f);
      }
    }
  };

  const convertSingle = async (f: FileState) => {
    if (f.status === "converting" || f.status === "done") return;
    
    updateFileState(f.id, { status: "converting", progress: 0, errorMessage: undefined });
    if (f.useServerEngine) {
      await convertFileOnServer(f);
    } else {
      await convertFileLocally(f);
    }
  };

  const convertFileOnServer = async (f: FileState) => {
    try {
      const formData = new FormData();
      formData.append("file", f.file);
      formData.append("targetFormat", f.targetFormat);

      const res = await fetch("http://localhost:8080/api/jobs", {
        method: "POST",
        body: formData
      });

      if (!res.ok) throw new Error("Failed to upload file");
      
      const job = await res.json();
      updateFileState(f.id, { jobId: job.id });
      
    } catch (error: any) {
      console.error(error);
      updateFileState(f.id, { status: "error", errorMessage: "Failed to upload to server" });
    }
  };

  const convertFileLocally = async (f: FileState) => {
    const ffmpeg = ffmpegRef.current;
    const inputName = `input_${f.id}_${f.file.name.replace(/\s+/g, '_')}`;
    const outputName = `output_${f.id}.${f.targetFormat}`;

    try {
      await ffmpeg.writeFile(inputName, await fetchFile(f.file));
      let command = ["-i", inputName];
      
      if (f.file.type.startsWith("video/")) {
        if (f.targetFormat === "mp4" || f.targetFormat === "mkv" || f.targetFormat === "mov") {
          command.push("-c:v", "libx264", "-preset", "ultrafast");
        }
      } else if (f.file.type.startsWith("image/")) {
        if (f.targetFormat === "ico") {
          // ICO format only supports images up to 256x256
          command.push("-vf", "scale=256:256:force_original_aspect_ratio=decrease");
        }
      }
      
      command.push(outputName);
      
      await ffmpeg.exec(command);
      
      const data = await ffmpeg.readFile(outputName);
      const outputBlob = new Blob([data as any], { type: getMimeType(f.targetFormat) });
      const url = URL.createObjectURL(outputBlob);
      
      updateFileState(f.id, { status: "done", outputUrl: url, progress: 100 });
      toast.success(`Local conversion completed: ${f.file.name}`);
    } catch (error: any) {
      console.error("Local conversion error:", error);
      updateFileState(f.id, { status: "error", errorMessage: error.message || "Local conversion failed" });
    }
  };

  const getMimeType = (ext: string) => {
    const mimeTypes: Record<string, string> = {
      mp4: "video/mp4", webm: "video/webm", mp3: "audio/mpeg",
      wav: "audio/wav", png: "image/png", jpeg: "image/jpeg",
      webp: "image/webp", gif: "image/gif",
      ico: "image/x-icon", tiff: "image/tiff", bmp: "image/bmp"
    };
    return mimeTypes[ext] || "application/octet-stream";
  };

  const getFormatOptions = (fileType: string) => {
    if (activeTab === "document" || fileType.includes("pdf") || fileType.includes("document")) {
      return ["pdf", "docx"];
    }
    if (fileType.startsWith("image/")) return ["webp", "jpeg", "png", "gif", "ico", "tiff", "bmp"];
    if (fileType.startsWith("video/")) return ["mp4", "webm", "gif", "avi", "mov", "mkv", "mp3"];
    if (fileType.startsWith("audio/")) return ["mp3", "wav", "ogg", "aac", "flac"];
    return ["mp4", "webp", "mp3"];
  };

  const getAcceptAttribute = () => {
    switch (activeTab) {
      case "image": return "image/*";
      case "video": return "video/*,audio/*";
      case "document": return ".pdf,.doc,.docx,.txt,.html";
      default: return "*/*";
    }
  };

  const clearAll = () => {
    setFiles([]);
  };

  const pdfFiles = files.filter(f => f.file.type.includes('pdf') || f.file.name.toLowerCase().endsWith('.pdf'));
  const canMerge = activeTab === "document" && pdfFiles.length > 1;

  const mergePDFs = async () => {
    setIsMerging(true);
    try {
      const mergedPdf = await PDFDocument.create();
      for (const f of pdfFiles) {
        const arrayBuffer = await f.file.arrayBuffer();
        const pdf = await PDFDocument.load(arrayBuffer);
        const copiedPages = await mergedPdf.copyPages(pdf, pdf.getPageIndices());
        copiedPages.forEach((page) => mergedPdf.addPage(page));
      }
      
      const pdfBytes = await mergedPdf.save();
      const blob = new Blob([pdfBytes as any], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      
      const a = document.createElement('a');
      a.href = url;
      a.download = `Merged_Document_${Date.now()}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      
      toast.success("PDFs successfully merged!");
    } catch (error) {
      console.error(error);
      toast.error("Failed to merge PDFs. Ensure they are valid PDF files without passwords.");
    } finally {
      setIsMerging(false);
    }
  };

  return (
    <Card className="w-full h-full max-h-[850px] max-w-5xl bg-white/60 dark:bg-zinc-950/40 backdrop-blur-3xl border-white/40 dark:border-white/10 shadow-[0_8px_32px_0_rgba(0,0,0,0.1)] dark:shadow-[0_8px_32px_0_rgba(0,0,0,0.5)] overflow-hidden rounded-[2rem] flex flex-col relative">
    <div className="flex-1 flex flex-col p-6 sm:p-10 font-sans relative z-10 min-h-0">

      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -20, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 300, damping: 20 }}
        className="flex flex-col items-center justify-center text-center space-y-4 mb-8 shrink-0"
      >
        <div className="inline-flex items-center justify-center p-4 bg-gradient-to-br from-pink-500 via-purple-500 to-cyan-500 rounded-2xl shadow-[0_0_30px_rgba(236,72,153,0.4)] transform hover:scale-105 hover:rotate-3 transition-all duration-300 cursor-pointer">
          <Zap className="w-8 h-8 text-white" fill="currentColor" />
        </div>
        <h1 className="text-4xl md:text-6xl font-black tracking-tighter text-transparent bg-clip-text bg-gradient-to-r from-pink-500 via-purple-500 to-cyan-500 drop-shadow-sm">
          Universal Converter
        </h1>
        <p className="text-sm md:text-base text-zinc-500 dark:text-zinc-400 max-w-xl mx-auto font-medium hidden sm:block">
          One-stop media powerhouse running entirely in your browser.
        </p>
      </motion.div>

      {/* Main Container */}
      <div className="flex-1 min-h-0 flex flex-col relative z-10 w-full mx-auto">
        
        {appStatus === "loading_ffmpeg" && (
          <div className="flex-1 flex flex-col items-center justify-center text-zinc-900 dark:text-white">
            <RefreshCw className="w-12 h-12 animate-spin text-blue-500 mb-6" />
            <h3 className="text-xl font-semibold mb-2">Initializing Engine...</h3>
            <p className="text-zinc-500 dark:text-zinc-400">Loading WebAssembly modules</p>
          </div>
        )}

        {(appStatus === "ready" || appStatus === "error") && (
          <div className="flex-1 min-h-0 flex flex-col">
            <div className="flex justify-center shrink-0 mb-6">
              <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as any)} className="w-full max-w-[600px]">
                <TabsList className="grid w-full grid-cols-6 bg-black/5 dark:bg-white/5 backdrop-blur-md p-1.5 rounded-2xl border border-black/5 dark:border-white/5 shadow-inner">
                  <TabsTrigger value="image" className="rounded-xl data-[state=active]:bg-gradient-to-r data-[state=active]:from-pink-500 data-[state=active]:to-rose-500 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-pink-500/30 text-xs font-bold transition-all">Image</TabsTrigger>
                  <TabsTrigger value="video" className="rounded-xl data-[state=active]:bg-gradient-to-r data-[state=active]:from-purple-500 data-[state=active]:to-indigo-500 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-purple-500/30 text-xs font-bold transition-all">Video</TabsTrigger>
                  <TabsTrigger value="document" className="rounded-xl data-[state=active]:bg-gradient-to-r data-[state=active]:from-cyan-500 data-[state=active]:to-blue-500 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-cyan-500/30 text-xs font-bold transition-all">Doc</TabsTrigger>
                  <TabsTrigger value="website" className="rounded-xl data-[state=active]:bg-gradient-to-r data-[state=active]:from-emerald-500 data-[state=active]:to-teal-500 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-emerald-500/30 text-xs font-bold transition-all">Web</TabsTrigger>
                  <TabsTrigger value="utilities" className="rounded-xl data-[state=active]:bg-gradient-to-r data-[state=active]:from-yellow-500 data-[state=active]:to-orange-500 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-yellow-500/30 text-xs font-bold transition-all">Extras</TabsTrigger>
                  <TabsTrigger value="pasfoto" className="rounded-xl data-[state=active]:bg-gradient-to-r data-[state=active]:from-violet-500 data-[state=active]:to-fuchsia-500 data-[state=active]:text-white data-[state=active]:shadow-lg data-[state=active]:shadow-violet-500/30 text-xs font-bold transition-all">Pas Foto</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>

            {activeTab === "pasfoto" ? (
              <PasFoto />
            ) : activeTab === "website" ? (
              <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-10 border border-black/5 dark:border-white/5 rounded-3xl bg-white/40 dark:bg-zinc-900/40 backdrop-blur-md">
                <div className="flex flex-col items-center text-center max-w-lg mx-auto space-y-6 py-2 sm:py-8">
                  <div className="p-5 bg-blue-100/50 dark:bg-blue-900/30 rounded-full ring-1 ring-blue-500/20 mt-2 sm:mt-0">
                    <Globe className="w-10 h-10 text-blue-500 dark:text-blue-400" />
                  </div>
                  <div>
                    <h3 className="text-2xl font-bold mb-2 text-zinc-900 dark:text-white">HTML to PDF</h3>
                    <p className="text-zinc-500 dark:text-zinc-400 font-medium">Enter a website URL to generate a high-quality PDF snapshot.</p>
                  </div>
                  <div className="flex flex-col sm:flex-row w-full gap-3">
                    <Input value={websiteUrl} onChange={(e) => setWebsiteUrl(e.target.value)} placeholder="https://example.com" className="h-12 bg-white/70 dark:bg-black/50 border-white/20 dark:border-white/10 rounded-xl flex-1" />
                    <Button disabled={!websiteUrl || isGeneratingWebsite} onClick={handleGeneratePdf} className="h-12 px-8 bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-lg shadow-blue-500/20">
                      {isGeneratingWebsite ? <Loader2 className="w-5 h-5 animate-spin" /> : "Generate"}
                    </Button>
                  </div>
                </div>
              </motion.div>
            ) : activeTab === "utilities" ? (
              <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6 md:p-10 border border-black/5 dark:border-white/5 rounded-3xl bg-white/40 dark:bg-zinc-900/40 backdrop-blur-md">
                <div className="flex flex-col items-center text-center max-w-lg mx-auto space-y-4 sm:space-y-6 py-2 sm:py-6">
                  <div>
                    <h3 className="text-2xl font-bold mb-1 text-zinc-900 dark:text-white">Generator Tools</h3>
                    <p className="text-sm sm:text-base text-zinc-500 dark:text-zinc-400 font-medium">Type anything to generate a QR Code or Barcode instantly.</p>
                  </div>
                  
                  <div className="w-full">
                    <Input value={qrText} onChange={(e) => setQrText(e.target.value)} placeholder="Enter text or URL..." className="h-12 bg-white/70 dark:bg-black/50 border-white/20 dark:border-white/10 rounded-xl mb-1 text-center shadow-sm" />
                  </div>

                  <div className="flex flex-col md:flex-row w-full gap-4 justify-center items-center">
                    <div className="flex flex-col items-center gap-3 w-full md:w-1/2">
                      <div className="p-4 bg-white dark:bg-zinc-950 rounded-2xl shadow-md border border-black/5 dark:border-white/10 shrink-0 w-full flex justify-center" ref={qrRef}>
                        <QRCodeCanvas value={qrText || "https://example.com"} size={140} bgColor="#ffffff" fgColor="#000000" level="H" />
                      </div>
                      <Button disabled={!qrText} onClick={() => {
                        const canvas = qrRef.current?.querySelector("canvas");
                        if (canvas) {
                          const url = canvas.toDataURL("image/png");
                          const a = document.createElement("a");
                          a.href = url;
                          a.download = "qrcode.png";
                          a.click();
                        }
                      }} className="h-10 px-4 bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-white dark:text-zinc-900 text-white rounded-xl w-full shadow-md">
                        <Download className="w-4 h-4 mr-2" /> QR Code
                      </Button>
                    </div>

                    <div className="flex flex-col items-center gap-3 w-full md:w-1/2">
                      <div className="p-4 bg-white dark:bg-zinc-950 rounded-2xl shadow-md border border-black/5 dark:border-white/10 shrink-0 w-full flex justify-center h-[174px] items-center overflow-hidden">
                        <Barcode value={qrText || "1234567890"} height={60} width={1.5} displayValue={false} />
                      </div>
                      <Button disabled={!qrText} onClick={() => {
                        toast.error("Barcode download implementation coming soon");
                      }} className="h-10 px-4 bg-zinc-900 hover:bg-zinc-800 dark:bg-zinc-100 dark:hover:bg-white dark:text-zinc-900 text-white rounded-xl w-full shadow-md">
                        <Download className="w-4 h-4 mr-2" /> Barcode
                      </Button>
                    </div>
                  </div>
                </div>
              </motion.div>
            ) : (
              <motion.div
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                className="flex-1 min-h-0 flex flex-col"
              >
                {files.length === 0 ? (
                  <div
                    onDragOver={handleDragOver}
                    onDragLeave={handleDragLeave}
                    onDrop={handleDrop}
                    onClick={() => fileInputRef.current?.click()}
                    className={`group flex-1 min-h-[300px] flex flex-col items-center justify-center p-8 sm:p-12 border-2 border-dashed rounded-[2rem] transition-all duration-300 cursor-pointer ${
                      isDragging 
                        ? 'border-blue-500 bg-blue-500/10 shadow-[inset_0_0_50px_rgba(59,130,246,0.15)]' 
                        : 'border-black/10 dark:border-white/10 bg-white/40 dark:bg-zinc-900/40 hover:bg-white/60 dark:hover:bg-zinc-800/60 hover:border-blue-400/50 hover:shadow-lg'
                    }`}
                  >
                    <input type="file" multiple className="hidden" ref={fileInputRef} onChange={handleFileChange} accept={getAcceptAttribute()} />
                    <div className="flex flex-col items-center justify-center text-center">
                      <div className="p-5 bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-blue-900/20 dark:to-indigo-900/20 rounded-full mb-6 shadow-sm ring-1 ring-blue-100 dark:ring-blue-900/30 group-hover:scale-110 transition-transform duration-300">
                        <UploadCloud className="w-10 h-10 text-blue-600 dark:text-blue-400" />
                      </div>
                      <h3 className="text-2xl font-bold mb-2 text-zinc-900 dark:text-white">
                        Drop {activeTab === "image" ? "Images" : activeTab === "video" ? "Videos" : "Documents"} Here
                      </h3>
                      <p className="text-zinc-500 dark:text-zinc-400 font-medium">or click to browse from your device</p>
                    </div>
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col min-h-0 bg-white/40 dark:bg-zinc-900/40 backdrop-blur-md border border-black/5 dark:border-white/5 rounded-[2rem] p-4 sm:p-6">
                    <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-4 mb-6 shrink-0">
                      <h4 className="text-xl font-bold text-zinc-900 dark:text-white pl-2">Files ({files.length})</h4>
                      <div className="flex gap-2 w-full md:w-auto flex-wrap justify-end">
                        {canMerge && (
                          <Button onClick={mergePDFs} disabled={isMerging} className="bg-gradient-to-r from-purple-500 to-indigo-600 hover:from-purple-600 hover:to-indigo-700 text-white rounded-full shadow-lg transition-shadow flex-1 md:flex-none font-semibold">
                            {isMerging ? <RefreshCw className="w-4 h-4 mr-2 animate-spin" /> : <FileIcon className="w-4 h-4 mr-2" />}
                            Merge into 1 PDF
                          </Button>
                        )}
                        <Button variant="ghost" onClick={clearAll} className="text-zinc-500 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 flex-1 md:flex-none rounded-full">Clear All</Button>
                        <Button onClick={convertAll} className="bg-blue-600 text-white hover:bg-blue-700 rounded-full shadow-lg shadow-blue-500/20 transition-all flex-1 md:flex-none font-semibold">
                          <Play className="w-4 h-4 mr-2" /> Convert All
                        </Button>
                      </div>
                    </div>

                    <div className="flex-1 min-h-0 overflow-y-auto pr-2 space-y-3 hide-scrollbar">
                      <AnimatePresence>
                        {files.map(f => (
                          <motion.div 
                            key={f.id} 
                            initial={{ opacity: 0, scale: 0.98, height: 0 }} 
                            animate={{ opacity: 1, scale: 1, height: 'auto' }} 
                            exit={{ opacity: 0, scale: 0.98, height: 0 }}
                            className="flex flex-col gap-4 p-4 md:p-5 rounded-[1.5rem] bg-white/70 dark:bg-black/40 border border-black/5 dark:border-white/5 relative group hover:shadow-md transition-all"
                          >
                        {/* Remove Button */}
                        {f.status !== "converting" && (
                          <button onClick={() => removeFile(f.id)} className="absolute top-4 right-4 text-zinc-400 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity">
                            <X className="w-5 h-5" />
                          </button>
                        )}

                        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                          <div className="flex items-center gap-4 overflow-hidden pr-8 md:pr-0">
                            <div className={`p-3 rounded-xl ${f.status === 'done' ? 'bg-green-100 text-green-600 dark:bg-green-500/20 dark:text-green-400' : f.status === 'error' ? 'bg-red-100 text-red-600 dark:bg-red-500/20 dark:text-red-400' : 'bg-blue-100 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400'}`}>
                              {f.status === 'done' ? <CheckCircle2 className="w-6 h-6" /> : f.status === 'error' ? <AlertCircle className="w-6 h-6" /> : <FileIcon className="w-6 h-6" />}
                            </div>
                            <div className="overflow-hidden">
                              <h4 className="text-zinc-900 dark:text-white font-medium truncate w-48 md:w-64">{f.file.name}</h4>
                              <p className="text-zinc-500 text-xs">{(f.file.size / (1024 * 1024)).toFixed(2)} MB</p>
                            </div>
                          </div>

                          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 w-full md:w-auto">
                            {f.status === "ready" || f.status === "error" ? (
                              <>
                                <div className="flex items-center gap-2">
                                  <span className="text-zinc-500 text-xs">Target:</span>
                                  <Select value={f.targetFormat || undefined} onValueChange={(val) => updateFileState(f.id, { targetFormat: val as string })}>
                                    <SelectTrigger className="w-[100px] h-8 bg-white dark:bg-zinc-950 border-zinc-300 dark:border-zinc-800 text-zinc-900 dark:text-white text-xs">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent className="bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-white">
                                      {getFormatOptions(f.file.type).map(fmt => (
                                        <SelectItem key={fmt} value={fmt}>{fmt.toUpperCase()}</SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>
                                <Button 
                                  variant="outline" 
                                  size="sm"
                                  onClick={() => updateFileState(f.id, { useServerEngine: !f.useServerEngine })}
                                  disabled={activeTab === "document" || f.targetFormat === "webm" || f.file.size > 50*1024*1024}
                                  className={`h-8 text-[10px] rounded-full px-2 transition-colors ${f.useServerEngine ? 'bg-blue-100 text-blue-600 dark:bg-blue-500/20 dark:text-blue-400 border-blue-300 dark:border-blue-500/50' : 'bg-transparent text-zinc-600 dark:text-zinc-400 border-zinc-300 dark:border-zinc-700'}`}
                                >
                                  {f.useServerEngine ? <Server className="w-3 h-3 mr-1" /> : null}
                                  {f.useServerEngine ? 'Server Native' : 'Local WebAssembly'}
                                </Button>
                                <Button size="sm" onClick={() => convertSingle(f)} className="h-8 text-xs rounded-full bg-zinc-900 dark:bg-white text-white dark:text-black">
                                  Convert
                                </Button>
                              </>
                            ) : f.status === "done" && f.outputUrl ? (
                              <Button size="sm" className="bg-green-600 hover:bg-green-700 text-white rounded-full h-8" onClick={() => {
                                const a = document.createElement('a');
                                a.href = f.outputUrl!;
                                a.download = `output_${f.file.name.split('.')[0]}.${f.targetFormat}`;
                                a.click();
                              }}>
                                <Download className="w-3 h-3 mr-2" /> Download
                              </Button>
                            ) : null}
                          </div>
                        </div>

                        {/* Progress Bar */}
                        {(f.status === "converting" || f.status === "done") && (
                          <div className="w-full space-y-1.5 mt-2">
                            <div className="flex justify-between text-xs">
                              <span className={f.status === 'done' ? 'text-green-600' : 'text-blue-500 animate-pulse'}>
                                {f.status === 'done' ? 'Completed' : (f.useServerEngine ? 'Processing on Server...' : 'Processing in Browser...')}
                              </span>
                              <span className="font-medium text-zinc-700 dark:text-zinc-300">{f.progress}%</span>
                            </div>
                            <Progress value={f.progress} className="h-2 bg-zinc-200 dark:bg-zinc-800" indicatorClassName={f.status === 'done' ? 'bg-green-500' : 'bg-gradient-to-r from-blue-500 to-purple-500'} />
                          </div>
                        )}

                        {f.status === "error" && f.errorMessage && (
                          <div className="text-xs text-red-500 mt-1">Error: {f.errorMessage}</div>
                        )}
                        
                        <MediaTools file={f.file} />
                      </motion.div>
                    ))}
                  </AnimatePresence>
                </div>
              </div>
            )}
              </motion.div>
            )}
          </div>
        )}
      </div>
      </div>
    </Card>
  );
}
