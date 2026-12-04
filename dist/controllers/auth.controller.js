"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.loginParticipant = exports.loginAdmin = void 0;
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const database_1 = require("../config/database");
const JWT_SECRET = process.env.JWT_SECRET;
const JWT_EXPIRES = process.env.JWT_EXPIRES_IN ?? "8h";
// ─────────────────────────────────────────────────────────────────────────────
// POST /api/v1/auth/login/admin
// Body: { id: string, password: string }
// ─────────────────────────────────────────────────────────────────────────────
const loginAdmin = async (req, res) => {
    const { id, password } = req.body;
    if (!id || !password) {
        res.status(400).json({ message: "ID dan password wajib diisi." });
        return;
    }
    const user = await database_1.prisma.user.findUnique({ where: { id } });
    if (!user || user.role !== "ADMIN") {
        res.status(401).json({ message: "ID Admin tidak ditemukan." });
        return;
    }
    if (!user.password) {
        res.status(401).json({ message: "Akun ini tidak memiliki password." });
        return;
    }
    const isMatch = await bcryptjs_1.default.compare(password, user.password);
    if (!isMatch) {
        res.status(401).json({ message: "Password salah." });
        return;
    }
    const token = jsonwebtoken_1.default.sign({ id: user.id, role: user.role }, JWT_SECRET, {
        expiresIn: JWT_EXPIRES,
    });
    res.json({
        message: "Login Admin berhasil.",
        token,
        user: { id: user.id, name: user.name, role: user.role },
    });
};
exports.loginAdmin = loginAdmin;
// ─────────────────────────────────────────────────────────────────────────────
// POST /api/v1/auth/login/participant
// Body: { boothNumber: string, password: string }
// ─────────────────────────────────────────────────────────────────────────────
const loginParticipant = async (req, res) => {
    const { boothNumber, password } = req.body;
    if (!boothNumber || !password) {
        res.status(400).json({ message: "Nomor stand dan password wajib diisi." });
        return;
    }
    const team = await database_1.prisma.team.findUnique({ where: { boothNumber } });
    if (!team) {
        res.status(401).json({ message: "Nomor stand tidak ditemukan." });
        return;
    }
    const isMatch = await bcryptjs_1.default.compare(password, team.password);
    if (!isMatch) {
        res.status(401).json({ message: "Password salah." });
        return;
    }
    // Token untuk participant pakai teamId sebagai id
    const token = jsonwebtoken_1.default.sign({ id: team.id, role: "PARTICIPANT", boothNumber: team.boothNumber }, JWT_SECRET, { expiresIn: JWT_EXPIRES });
    res.json({
        message: "Login Tim berhasil. Perangkat terkunci ke mode Kiosk.",
        token,
        team: {
            id: team.id,
            teamName: team.teamName,
            boothNumber: team.boothNumber,
        },
    });
};
exports.loginParticipant = loginParticipant;
