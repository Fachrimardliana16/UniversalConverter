import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { WebSocketServer } from "ws";
import http from "http";
import { PrismaClient } from "@prisma/client";
import multer from "multer";
import fs from "fs";
import path from "path";
import { exec } from "child_process";
import ffmpeg from "fluent-ffmpeg";
import puppeteer from "puppeteer";

dotenv.config();

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });
const prisma = new PrismaClient();

const PORT = process.env.PORT || 8080;

// Middleware
app.use(cors());
app.use(express.json());

// Setup uploads directory
const UPLOADS_DIR = path.join(__dirname, "../uploads");
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Setup Multer for local storage
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOADS_DIR);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, uniqueSuffix + "-" + file.originalname);
  },
});
const upload = multer({ storage });

// Serve uploaded files statically
app.use("/uploads", express.static(UPLOADS_DIR));

// Routes
app.get("/health", (req, res) => {
  res.json({ status: "ok" });
});

import ffmpeg from "fluent-ffmpeg";

// Upload and Create Job Endpoint
app.post("/api/jobs", upload.single("file"), async (req, res): Promise<any> => {
  try {
    const { targetFormat } = req.body;
    const file = req.file;
    
    if (!targetFormat) {
      return res.status(400).json({ error: "targetFormat is required" });
    }
    
    if (!file) {
      return res.status(400).json({ error: "file is required" });
    }

    const inputPath = file.path;
    const inputUrl = `/uploads/${file.filename}`;
    const outputFilename = `${Date.now()}-output.${targetFormat}`;
    const outputPath = path.join(UPLOADS_DIR, outputFilename);
    const outputUrl = `/uploads/${outputFilename}`;

    const job = await prisma.job.create({
      data: {
        targetFormat,
        inputUrl,
        status: "processing"
      },
    });

    res.json(job);

    // ----------------------------------------------------
    // Document Conversion Logic (PDF to DOCX)
    // ----------------------------------------------------
    const isPDFtoDOCX = targetFormat === "docx" && file.originalname.toLowerCase().endsWith(".pdf");

    if (isPDFtoDOCX) {
      const runDocumentConversion = () => {
        console.log(`Job ${job.id}: Document Conversion started (PDF -> DOCX)`);
        
        // Notify start
        wss.clients.forEach((client) => {
          if (client.readyState === 1) {
            client.send(JSON.stringify({ type: "progress", jobId: job.id, progress: 10 }));
          }
        });

        const command = `pdf2docx convert "${inputPath}" "${outputPath}"`;
        
        exec(command, async (error, stdout, stderr) => {
          if (error) {
            console.error(`Job ${job.id}: Document conversion failed`, error);
            await prisma.job.update({
              where: { id: job.id },
              data: { status: "failed", errorMessage: error.message }
            });

            wss.clients.forEach((client) => {
              if (client.readyState === 1) {
                client.send(JSON.stringify({ type: "failed", jobId: job.id, error: error.message }));
              }
            });
            return;
          }

          console.log(`Job ${job.id}: Document conversion completed`);
          
          await prisma.job.update({
            where: { id: job.id },
            data: { status: "completed", outputUrl }
          });

          wss.clients.forEach((client) => {
            if (client.readyState === 1) {
              client.send(JSON.stringify({ type: "completed", jobId: job.id, outputUrl }));
            }
          });
        });
      };

      runDocumentConversion();
      return;
    }

    // ----------------------------------------------------
    // Media Conversion Logic (FFmpeg)
    // ----------------------------------------------------
    const runConversion = (attempt: number) => {
      let command = ffmpeg(inputPath).output(outputPath);

      // Apply specific fallbacks based on attempt number
      if (attempt === 1) {
        console.log(`Job ${job.id}: Attempt 1 (Ultrafast Preset)`);
        if (targetFormat === "mp4" || targetFormat === "mkv") {
          command = command.videoCodec('libx264').addOption('-preset', 'ultrafast');
        } else if (targetFormat === "webm") {
          command = command.videoCodec('libvpx-vp9').addOption('-row-mt', '1');
        }
      } else if (attempt === 2) {
        console.log(`Job ${job.id}: Attempt 2 (Safer Fast Preset)`);
        if (targetFormat === "mp4" || targetFormat === "mkv") {
          command = command.videoCodec('libx264').addOption('-preset', 'fast');
        }
      } else if (attempt === 3) {
        console.log(`Job ${job.id}: Attempt 3 (Conservative Bitrate & Fallback)`);
        if (targetFormat === "mp4" || targetFormat === "mkv") {
          command = command.videoCodec('libx264').videoBitrate('1000k').audioBitrate('128k');
        }
      }

      command
        .on("start", () => {
          console.log(`Job ${job.id}: Conversion started (Attempt ${attempt})`);
        })
        .on("progress", (progress) => {
          const percent = Math.round(progress.percent || 0);
          
          wss.clients.forEach((client) => {
            if (client.readyState === 1) {
              client.send(JSON.stringify({
                type: "progress",
                jobId: job.id,
                progress: percent
              }));
            }
          });
        })
        .on("end", async () => {
          console.log(`Job ${job.id}: Conversion completed on Attempt ${attempt}`);
          
          await prisma.job.update({
            where: { id: job.id },
            data: { status: "completed", outputUrl }
          });

          wss.clients.forEach((client) => {
            if (client.readyState === 1) {
              client.send(JSON.stringify({
                type: "completed",
                jobId: job.id,
                outputUrl
              }));
            }
          });
        })
        .on("error", async (err) => {
          console.error(`Job ${job.id}: Error during Attempt ${attempt}`, err.message);
          
          if (attempt < 3) {
            console.log(`Job ${job.id}: Retrying (Next Attempt: ${attempt + 1})...`);
            runConversion(attempt + 1);
          } else {
            console.error(`Job ${job.id}: All 3 attempts failed. Giving up.`);
            await prisma.job.update({
              where: { id: job.id },
              data: { status: "failed", errorMessage: err.message }
            });

            wss.clients.forEach((client) => {
              if (client.readyState === 1) {
                client.send(JSON.stringify({
                  type: "failed",
                  jobId: job.id,
                  error: err.message
                }));
              }
            });
          }
        })
        .run();
    };

    // Start the first attempt for FFmpeg
    runConversion(1);

  } catch (error) {
    console.error("Error creating job:", error);
    res.status(500).json({ error: "Failed to create job" });
  }
});

// Compress PDF Endpoint
app.post("/api/compress-pdf", upload.single("file"), (req, res) => {
  try {
    const file = req.file;
    if (!file) {
      return res.status(400).json({ error: "File is required" });
    }

    const inputPath = file.path;
    const outputPath = path.join(UPLOADS_DIR, `compressed_${file.filename}.pdf`);

    const command = `gs -sDEVICE=pdfwrite -dCompatibilityLevel=1.4 -dPDFSETTINGS=/screen -dNOPAUSE -dQUIET -dBATCH -sOutputFile="${outputPath}" "${inputPath}"`;

    exec(command, (error, stdout, stderr) => {
      if (error) {
        console.error("Ghostscript error:", error);
        return res.status(500).json({ error: "Failed to compress PDF" });
      }

      res.download(outputPath, `compressed_${file.originalname}`, (err) => {
        // Cleanup
        fs.unlink(inputPath, () => {});
        fs.unlink(outputPath, () => {});
      });
    });
  } catch (error: any) {
    console.error("Compress PDF error:", error);
    res.status(500).json({ error: "Failed to compress PDF" });
  }
});

// Protect PDF Endpoint
app.post("/api/protect-pdf", upload.single("file"), (req, res) => {
  try {
    const file = req.file;
    const { password } = req.body;
    
    if (!file) return res.status(400).json({ error: "File is required" });
    if (!password) return res.status(400).json({ error: "Password is required" });

    const inputPath = file.path;
    const outputPath = path.join(UPLOADS_DIR, `protected_${file.filename}.pdf`);

    // Using Ghostscript to encrypt PDF with user & owner password (both set to same password)
    // 128-bit RC4 encryption by default in older GS, or AES in newer.
    const command = `gs -sDEVICE=pdfwrite -dCompatibilityLevel=1.4 -dPDFSETTINGS=/default -dNOPAUSE -dQUIET -dBATCH -sOwnerPassword="${password}" -sUserPassword="${password}" -sOutputFile="${outputPath}" "${inputPath}"`;

    exec(command, (error, stdout, stderr) => {
      if (error) {
        console.error("Ghostscript protect error:", error);
        return res.status(500).json({ error: "Failed to protect PDF" });
      }

      res.download(outputPath, `protected_${file.originalname}`, (err) => {
        // Cleanup
        fs.unlink(inputPath, () => {});
        fs.unlink(outputPath, () => {});
      });
    });
  } catch (error: any) {
    console.error("Protect PDF error:", error);
    res.status(500).json({ error: "Failed to protect PDF" });
  }
});

// Setup Automated Deletion (Cron Job)
import cron from "node-cron";

// Run every hour at minute 0
cron.schedule("0 * * * *", () => {
  console.log("Running scheduled cleanup task for uploads folder...");
  const UPLOADS_DIR = path.join(__dirname, "../uploads");
  const now = Date.now();
  const TWENTY_FOUR_HOURS = 24 * 60 * 60 * 1000;

  fs.readdir(UPLOADS_DIR, (err, files) => {
    if (err) {
      console.error("Error reading uploads directory for cleanup:", err);
      return;
    }

    files.forEach(file => {
      const filePath = path.join(UPLOADS_DIR, file);
      fs.stat(filePath, (err, stats) => {
        if (err) {
          console.error(`Error getting stats for file ${file}:`, err);
          return;
        }

        // If file is older than 24 hours, delete it
        if (now - stats.mtimeMs > TWENTY_FOUR_HOURS) {
          fs.unlink(filePath, err => {
            if (err) console.error(`Failed to delete old file ${file}:`, err);
            else console.log(`Deleted old file: ${file}`);
          });
        }
      });
    });
  });
});

// Get Job Status Endpoint
app.get("/api/jobs/:id", async (req, res): Promise<any> => {
  const { id } = req.params;
  try {
    const job = await prisma.job.findUnique({ where: { id } });
    if (!job) return res.status(404).json({ error: "Job not found" });
    res.json(job);
  } catch (error) {
    res.status(500).json({ error: "Internal server error" });
  }
});

// WebSocket connection handling
wss.on("connection", (ws) => {
  console.log("Client connected to WebSocket");

  ws.on("close", () => {
    console.log("Client disconnected from WebSocket");
  });
});

server.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});


