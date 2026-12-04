"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_controller_1 = require("../controllers/auth.controller");
const router = (0, express_1.Router)();
// POST /api/v1/auth/login/admin       → login panitia/admin
router.post("/login/admin", auth_controller_1.loginAdmin);
// POST /api/v1/auth/login/participant → login tim peserta (participant mode)
router.post("/login/participant", auth_controller_1.loginParticipant);
exports.default = router;
