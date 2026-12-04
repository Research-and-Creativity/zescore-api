"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const multer_1 = __importDefault(require("multer"));
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
const submission_controller_1 = require("../controllers/submission.controller");
const auth_middleware_1 = require("../middlewares/auth.middleware");
const uploadDir = path_1.default.resolve(process.cwd(), "uploads/posters");
fs_1.default.mkdirSync(uploadDir, { recursive: true });
const storage = multer_1.default.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadDir),
    filename: (_req, file, cb) => {
        const unique = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;
        cb(null, `${unique}${path_1.default.extname(file.originalname)}`);
    },
});
const upload = (0, multer_1.default)({
    storage,
    limits: { fileSize: 10 * 1024 * 1024 }, // 10MB max
    fileFilter: (_req, file, cb) => {
        const isAllowed = file.mimetype === "application/pdf" || file.mimetype.startsWith("image/");
        if (!isAllowed) {
            cb(new Error("Poster harus berupa file PDF atau gambar (JPG, PNG, WEBP, dll)."));
            return;
        }
        cb(null, true);
    },
});
const router = (0, express_1.Router)();
// Publik: pendaftaran karya expo
router.post("/", upload.single("poster"), submission_controller_1.createSubmission);
// Admin: lihat & kelola pendaftaran
router.get("/", auth_middleware_1.authenticate, submission_controller_1.getSubmissions);
router.patch("/:id/status", auth_middleware_1.authenticate, submission_controller_1.updateSubmissionStatus);
exports.default = router;
