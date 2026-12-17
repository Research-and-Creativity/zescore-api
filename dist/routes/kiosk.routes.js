"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const kiosk_controller_1 = require("../controllers/kiosk.controller");
const setting_controller_1 = require("../controllers/setting.controller");
const router = (0, express_1.Router)();
// Status kiosk (selalu bisa dicek publik)
router.get("/status", setting_controller_1.getKioskStatus);
// Semua route penilaian di bawah ini hanya aktif jika kiosk dibuka oleh panitia
router.use(setting_controller_1.requireKioskOpen);
// Semua route ini PUBLIK (tanpa auth) - kiosk adalah mesin kasir bebas akses.
/**
 * GET /api/v1/kiosk/teams
 * List semua tim untuk grid pemilihan.
 */
router.get("/teams", kiosk_controller_1.listTeamsForKiosk);
/**
 * POST /api/v1/kiosk/check-identity
 * Validasi NIM/NIDN saja (sebelum pilih tim).
 */
router.post("/check-identity", kiosk_controller_1.checkIdentity);
/**
 * POST /api/v1/kiosk/check-remaining
 * Cek kategori yang masih bisa divote/dinilai untuk kombinasi evaluator+tim.
 */
router.post("/check-remaining", kiosk_controller_1.checkRemaining);
/**
 * POST /api/v1/kiosk/lecturer-progress
 * Cek apakah dosen sudah menilai semua kategori untuk semua tim eligible.
 */
router.post("/lecturer-progress", kiosk_controller_1.getLecturerProgress);
/**
 * POST /api/v1/kiosk/vote-student
 */
router.post("/vote-student", kiosk_controller_1.submitStudentVote);
/**
 * POST /api/v1/kiosk/score-lecturer
 */
router.post("/score-lecturer", kiosk_controller_1.submitLecturerScore);
exports.default = router;
