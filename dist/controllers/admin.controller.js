"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteUser = exports.updateUser = exports.createUser = exports.getUsers = exports.deleteTeam = exports.updateTeam = exports.createTeam = exports.getTeams = exports.getBarScores = exports.getRecap = exports.getStats = void 0;
const database_1 = require("../config/database");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
// ─────────────────────────────────────────────────────────────────────────────
// GET /api/v1/admin/stats
// ─────────────────────────────────────────────────────────────────────────────
const getStats = async (_req, res) => {
    const totalTeams = await database_1.prisma.team.count();
    const totalVoters = await database_1.prisma.assessment.count({
        where: { isVoteOnly: true },
    });
    const uniqueLecturers = await database_1.prisma.assessment.groupBy({
        by: ["voterId"],
        where: { isVoteOnly: false },
    });
    const totalAssessors = uniqueLecturers.length;
    const avgResult = await database_1.prisma.assessment.aggregate({
        where: { isVoteOnly: false },
        _avg: { totalScore: true },
    });
    const avgScoreAll = parseFloat((avgResult._avg.totalScore ?? 0).toFixed(1));
    res.json({ totalTeams, totalVoters, totalAssessors, avgScoreAll });
};
exports.getStats = getStats;
// ─────────────────────────────────────────────────────────────────────────────
// GET /api/v1/admin/recap
// ─────────────────────────────────────────────────────────────────────────────
const getRecap = async (_req, res) => {
    const teams = await database_1.prisma.team.findMany({ orderBy: { boothNumber: "asc" } });
    const recap = await Promise.all(teams.map(async (team) => {
        // Total vote mahasiswa per kategori (isVoteOnly = true)
        const [votesPoster, votesProduct] = await Promise.all([
            database_1.prisma.assessment.count({
                where: { teamId: team.id, isVoteOnly: true, category: "POSTER" },
            }),
            database_1.prisma.assessment.count({
                where: { teamId: team.id, isVoteOnly: true, category: "PRODUCT" },
            }),
        ]);
        const totalVotes = votesPoster + votesProduct;
        // Jumlah dosen unik yang sudah menilai (minimal 1 kategori)
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const allDosenAssessments = await database_1.prisma.assessment.findMany({
            where: { teamId: team.id, isVoteOnly: false },
            select: { voterId: true, category: true, totalScore: true },
        });
        // Pisahkan per kategori
        const posterScores = [];
        const productScores = [];
        const uniqueAssessors = new Set();
        for (const a of allDosenAssessments) {
            uniqueAssessors.add(a.voterId);
            if (a.category === "POSTER")
                posterScores.push(a.totalScore ?? 0);
            if (a.category === "PRODUCT")
                productScores.push(a.totalScore ?? 0);
        }
        const avg = (arr) => arr.length === 0
            ? 0
            : parseFloat((arr.reduce((s, v) => s + v, 0) / arr.length).toFixed(1));
        const avgPoster = avg(posterScores);
        const avgProduct = avg(productScores);
        // Nilai akhir = rata-rata poster dan product (kalau salah satu kosong, pakai yang ada)
        const filled = [avgPoster, avgProduct].filter((v) => v > 0);
        const avgFinal = filled.length === 0
            ? 0
            : parseFloat((filled.reduce((s, v) => s + v, 0) / filled.length).toFixed(1));
        return {
            teamId: team.id,
            teamName: team.teamName,
            boothNumber: team.boothNumber,
            votesPoster,
            votesProduct,
            totalVotes,
            assessorCount: uniqueAssessors.size,
            avgPoster,
            avgProduct,
            avgTotalScore: avgFinal,
        };
    }));
    // Sort by avgTotalScore desc
    recap.sort((a, b) => b.avgTotalScore - a.avgTotalScore);
    res.json(recap);
};
exports.getRecap = getRecap;
// ─────────────────────────────────────────────────────────────────────────────
// GET /api/v1/admin/scores/bar
// Data untuk bar chart — nilai rata-rata & vote per tim
// ─────────────────────────────────────────────────────────────────────────────
const getBarScores = async (_req, res) => {
    const teams = await database_1.prisma.team.findMany({ orderBy: { boothNumber: "asc" } });
    const result = await Promise.all(teams.map(async (team) => {
        const votes = await database_1.prisma.assessment.count({
            where: { teamId: team.id, isVoteOnly: true },
        });
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const dosenAssessments = await database_1.prisma.assessment.findMany({
            where: { teamId: team.id, isVoteOnly: false },
            select: { totalScore: true },
        });
        const scores = dosenAssessments.map((a) => a.totalScore ?? 0);
        const avgScore = scores.length === 0
            ? 0
            : parseFloat((scores.reduce((s, v) => s + v, 0) /
                scores.length).toFixed(1));
        return {
            name: team.boothNumber,
            score: avgScore,
            votes,
        };
    }));
    res.json(result);
};
exports.getBarScores = getBarScores;
// ─────────────────────────────────────────────────────────────────────────────
// TEAMS CRUD
// ─────────────────────────────────────────────────────────────────────────────
// GET /api/v1/admin/teams
const getTeams = async (_req, res) => {
    const teams = await database_1.prisma.team.findMany({
        orderBy: { boothNumber: "asc" },
        select: {
            id: true,
            teamName: true,
            boothNumber: true,
            createdAt: true,
            _count: { select: { assessments: true } },
        },
    });
    res.json(teams);
};
exports.getTeams = getTeams;
// POST /api/v1/admin/teams
const createTeam = async (req, res) => {
    const { teamName, boothNumber, password } = req.body;
    if (!teamName || !boothNumber || !password) {
        res
            .status(400)
            .json({ message: "teamName, boothNumber, dan password wajib diisi." });
        return;
    }
    // Cek duplikat sebelum insert
    const existing = await database_1.prisma.team.findFirst({
        where: { OR: [{ boothNumber }, { teamName }] },
    });
    if (existing) {
        const field = existing.boothNumber === boothNumber ? "Nomor stand" : "Nama tim";
        res.status(409).json({
            message: `${field} "${existing.boothNumber === boothNumber ? boothNumber : teamName}" sudah digunakan.`,
        });
        return;
    }
    const hashed = await bcryptjs_1.default.hash(password, 10);
    const team = await database_1.prisma.team.create({
        data: { teamName, boothNumber, password: hashed },
        select: {
            id: true,
            teamName: true,
            boothNumber: true,
            createdAt: true,
            _count: { select: { assessments: true } },
        },
    });
    res.status(201).json(team);
};
exports.createTeam = createTeam;
// PUT /api/v1/admin/teams/:id
const updateTeam = async (req, res) => {
    const id = req.params.id;
    const { teamName, boothNumber, password } = req.body;
    const data = {};
    if (teamName)
        data.teamName = teamName;
    if (boothNumber)
        data.boothNumber = boothNumber;
    if (password)
        data.password = await bcryptjs_1.default.hash(password, 10);
    if (Object.keys(data).length === 0) {
        res.status(400).json({ message: "Tidak ada field yang diubah." });
        return;
    }
    const team = await database_1.prisma.team.update({
        where: { id },
        data,
        select: {
            id: true,
            teamName: true,
            boothNumber: true,
            createdAt: true,
            _count: { select: { assessments: true } },
        },
    });
    res.json(team);
};
exports.updateTeam = updateTeam;
// DELETE /api/v1/admin/teams/:id
const deleteTeam = async (req, res) => {
    const id = req.params.id;
    // assessments akan ikut terhapus (onDelete: Cascade di schema)
    await database_1.prisma.team.delete({ where: { id } });
    res.json({ message: "Tim berhasil dihapus." });
};
exports.deleteTeam = deleteTeam;
// ─────────────────────────────────────────────────────────────────────────────
// USERS CRUD (Student & Lecturer)
// ─────────────────────────────────────────────────────────────────────────────
// GET /api/v1/admin/users
const getUsers = async (_req, res) => {
    const users = await database_1.prisma.user.findMany({
        where: { role: { in: ["STUDENT", "LECTURER"] } },
        orderBy: [{ role: "asc" }, { id: "asc" }],
        select: {
            id: true,
            name: true,
            role: true,
            createdAt: true,
            _count: { select: { assessments: true } },
        },
    });
    res.json(users);
};
exports.getUsers = getUsers;
// POST /api/v1/admin/users
const createUser = async (req, res) => {
    const { id, name, role, password } = req.body;
    if (!id || !name || !role) {
        res.status(400).json({ message: "id, name, dan role wajib diisi." });
        return;
    }
    if (!["STUDENT", "LECTURER"].includes(role)) {
        res.status(400).json({ message: "Role harus STUDENT atau LECTURER." });
        return;
    }
    const existing = await database_1.prisma.user.findUnique({ where: { id } });
    if (existing) {
        res.status(409).json({ message: `ID ${id} sudah terdaftar.` });
        return;
    }
    const hashed = password ? await bcryptjs_1.default.hash(password, 10) : null;
    const user = await database_1.prisma.user.create({
        data: { id, name, role, password: hashed },
        select: {
            id: true,
            name: true,
            role: true,
            createdAt: true,
            _count: { select: { assessments: true } },
        },
    });
    res.status(201).json(user);
};
exports.createUser = createUser;
// PUT /api/v1/admin/users/:id
const updateUser = async (req, res) => {
    const id = req.params.id;
    const { name, password } = req.body;
    const data = {};
    if (name)
        data.name = name;
    if (password)
        data.password = await bcryptjs_1.default.hash(password, 10);
    if (Object.keys(data).length === 0) {
        res.status(400).json({ message: "Tidak ada field yang diubah." });
        return;
    }
    const user = await database_1.prisma.user.update({
        where: { id },
        data,
        select: {
            id: true,
            name: true,
            role: true,
            createdAt: true,
            _count: { select: { assessments: true } },
        },
    });
    res.json(user);
};
exports.updateUser = updateUser;
// DELETE /api/v1/admin/users/:id
const deleteUser = async (req, res) => {
    const id = req.params.id;
    await database_1.prisma.user.delete({ where: { id } });
    res.json({ message: "User berhasil dihapus." });
};
exports.deleteUser = deleteUser;
