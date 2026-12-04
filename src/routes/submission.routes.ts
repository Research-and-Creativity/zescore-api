import { Router } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import {
  createSubmission,
  getSubmissions,
  updateSubmissionStatus,
} from "../controllers/submission.controller";
import { authenticate } from "../middlewares/auth.middleware";

const uploadDir = path.resolve(process.cwd(), "uploads/posters");
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;
    cb(null, `${unique}${path.extname(file.originalname)}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB max
  fileFilter: (_req, file, cb) => {
    const isAllowed =
      file.mimetype === "application/pdf" || file.mimetype.startsWith("image/");
    if (!isAllowed) {
      cb(new Error("Poster harus berupa file PDF atau gambar (JPG, PNG, WEBP, dll)."));
      return;
    }
    cb(null, true);
  },
});

const router = Router();

// Publik: pendaftaran karya expo
router.post("/", upload.single("poster"), createSubmission);

// Admin: lihat & kelola pendaftaran
router.get("/", authenticate, getSubmissions);
router.patch("/:id/status", authenticate, updateSubmissionStatus);

export default router;
