import { Router } from "express";
import {
  createSubmission,
  getSubmissions,
  updateSubmissionStatus,
  deleteSubmissionPermanently,
} from "../controllers/submission.controller";
import { authenticate, authorizeAdmin } from "../middlewares/auth.middleware";

const router = Router();

// Publik: pendaftaran karya expo
router.post("/", createSubmission);

// Admin: lihat & kelola pendaftaran
router.get("/", authenticate, authorizeAdmin, getSubmissions);
router.patch("/:id/status", authenticate, authorizeAdmin, updateSubmissionStatus);
router.delete("/:id", authenticate, authorizeAdmin, deleteSubmissionPermanently);

export default router;
