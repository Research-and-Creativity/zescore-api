"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const submission_controller_1 = require("../controllers/submission.controller");
const auth_middleware_1 = require("../middlewares/auth.middleware");
const router = (0, express_1.Router)();
// Publik: pendaftaran karya expo
router.post("/", submission_controller_1.createSubmission);
// Admin: lihat & kelola pendaftaran
router.get("/", auth_middleware_1.authenticate, auth_middleware_1.authorizeAdmin, submission_controller_1.getSubmissions);
router.patch("/:id/status", auth_middleware_1.authenticate, auth_middleware_1.authorizeAdmin, submission_controller_1.updateSubmissionStatus);
router.delete("/:id", auth_middleware_1.authenticate, auth_middleware_1.authorizeAdmin, submission_controller_1.deleteSubmissionPermanently);
exports.default = router;
