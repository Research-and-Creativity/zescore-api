import { Router } from "express";
import {
  createSubmission,
  getSubmissions,
  updateSubmissionStatus,
} from "../controllers/submission.controller";
import { authenticate } from "../middlewares/auth.middleware";

const router = Router();

// Publik: pendaftaran karya expo
router.post("/", createSubmission);

// Admin: lihat & kelola pendaftaran
router.get("/", authenticate, getSubmissions);
router.patch("/:id/status", authenticate, updateSubmissionStatus);

export default router;
