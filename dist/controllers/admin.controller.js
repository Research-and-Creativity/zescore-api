"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteUser = exports.updateUser = exports.createUser = exports.getUsers = exports.deleteTeam = exports.updateTeam = exports.createTeam = exports.getTeams = exports.getBarScores = exports.getRecap = exports.getStats = void 0;
const database_1 = require("../config/database");
const bcryptjs_1 = __importDefault(require("bcryptjs"));
// Tim eligible = tim tanpa submission (manual/legacy) atau submission APPROVED.
// PENDING & REJECTED tidak masuk statistik, chart, rekap, maupun kiosk.
const getEligibleTeamIds = async () => {
    const rows = await database_1.prisma.team.findMany({
        where: {
            OR: [
                { submission: null },
                { submission: { is: { status: "APPROVED" } } },
            ],
        },
        select: { id: true },
    });
    return rows.map((r) => r.id);
};
// Nomor stand unik, jadi comparator ini selalu menghasilkan urutan tegas.
const compareBooth = (a, b) => {
    const na = Number(a);
    const nb = Number(b);
    if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb)
        return na - nb;
    return a.localeCompare(b);
};
// ─────────────────────────────────────────────────────────────────────────────
// GET /api/v1/admin/stats
// ─────────────────────────────────────────────────────────────────────────────
const getStats = async (_req, res) => {
    const eligibleTeamIds = await getEligibleTeamIds();
    const teamFilter = { teamId: { in: eligibleTeamIds } };
    const totalTeams = eligibleTeamIds.length;
    const totalVoters = await database_1.prisma.assessment.count({
        where: { isVoteOnly: true, ...teamFilter },
    });
    const totalScores = await database_1.prisma.assessment.count({
        where: { isVoteOnly: false, ...teamFilter },
    });
    const uniqueLecturers = await database_1.prisma.assessment.groupBy({
        by: ["voterId"],
        where: { isVoteOnly: false, ...teamFilter },
    });
    const totalAssessors = uniqueLecturers.length;
    const avgResult = await database_1.prisma.assessment.aggregate({
        where: { isVoteOnly: false, ...teamFilter },
        _avg: { totalScore: true },
    });
    const avgScoreAll = parseFloat((avgResult._avg.totalScore ?? 0).toFixed(1));
    res.json({
        totalTeams,
        totalVoters,
        totalAssessors,
        totalScores,
        avgScoreAll,
    });
};
exports.getStats = getStats;
// ─────────────────────────────────────────────────────────────────────────────
// GET /api/v1/admin/recap
// ─────────────────────────────────────────────────────────────────────────────
const getRecap = async (_req, res) => {
    const teams = await database_1.prisma.team.findMany({
        where: {
            OR: [
                { submission: null },
                { submission: { is: { status: "APPROVED" } } },
            ],
        },
        orderBy: { boothNumber: "asc" },
        select: {
            id: true,
            teamName: true,
            boothNumber: true,
            submission: { select: { status: true } },
        },
    });
    const teamIds = teams.map((team) => team.id);
    const assessments = teamIds.length === 0
        ? []
        : await database_1.prisma.assessment.findMany({
            where: { teamId: { in: teamIds } },
            select: {
                teamId: true,
                voterId: true,
                category: true,
                totalScore: true,
                isVoteOnly: true,
            },
        });
    const byTeam = new Map();
    for (const team of teams) {
        byTeam.set(team.id, {
            votesPoster: 0,
            votesProduct: 0,
            posterScores: [],
            productScores: [],
            assessors: new Set(),
        });
    }
    for (const assessment of assessments) {
        const agg = byTeam.get(assessment.teamId);
        if (!agg)
            continue;
        if (assessment.isVoteOnly) {
            if (assessment.category === "POSTER")
                agg.votesPoster += 1;
            if (assessment.category === "PRODUCT")
                agg.votesProduct += 1;
            continue;
        }
        agg.assessors.add(assessment.voterId);
        const score = assessment.totalScore ?? 0;
        if (assessment.category === "POSTER")
            agg.posterScores.push(score);
        if (assessment.category === "PRODUCT")
            agg.productScores.push(score);
    }
    const round1 = (value) => parseFloat(value.toFixed(1));
    const avg = (arr) => arr.length === 0
        ? 0
        : round1(arr.reduce((sum, value) => sum + value, 0) / arr.length);
    const rows = teams.map((team) => {
        const agg = byTeam.get(team.id);
        const avgPoster = avg(agg.posterScores);
        const avgProduct = avg(agg.productScores);
        // Nilai akhir = rata-rata kategori yang benar-benar punya nilai.
        // Nilai 0 yang sah tetap dipakai.
        const scoredAverages = [];
        if (agg.posterScores.length > 0)
            scoredAverages.push(avgPoster);
        if (agg.productScores.length > 0)
            scoredAverages.push(avgProduct);
        const avgTotalScore = avg(scoredAverages);
        return {
            teamId: team.id,
            teamName: team.teamName,
            boothNumber: team.boothNumber,
            status: team.submission?.status ?? null,
            isManual: team.submission === null,
            votesPoster: agg.votesPoster,
            votesProduct: agg.votesProduct,
            totalVotes: agg.votesPoster + agg.votesProduct,
            assessorCount: agg.assessors.size,
            avgPoster,
            avgProduct,
            avgTotalScore,
            posterScoreCount: agg.posterScores.length,
            productScoreCount: agg.productScores.length,
            isScored: agg.assessors.size > 0,
            mainRank: null,
            posterVoteRank: null,
            productVoteRank: null,
            overallVoteRank: null,
            isPosterFavorite: false,
            isProductFavorite: false,
            isOverallFavorite: false,
        };
    });
    // Rank juara dosen. Hanya tim yang sudah dinilai yang dapat rank.
    // Tie-break: Nilai Akhir -> Poster -> Product -> Total Vote -> Nomor Stand.
    rows
        .filter((row) => row.isScored)
        .sort((a, b) => b.avgTotalScore - a.avgTotalScore ||
        b.avgPoster - a.avgPoster ||
        b.avgProduct - a.avgProduct ||
        b.totalVotes - a.totalVotes ||
        compareBooth(a.boothNumber, b.boothNumber))
        .forEach((row, index) => {
        row.mainRank = index + 1;
    });
    const assignVoteRanks = (kind) => {
        const getPrimary = (row) => {
            if (kind === "poster")
                return row.votesPoster;
            if (kind === "product")
                return row.votesProduct;
            return row.totalVotes;
        };
        rows
            .filter((row) => getPrimary(row) > 0)
            .sort((a, b) => {
            const primary = getPrimary(b) - getPrimary(a);
            if (primary !== 0)
                return primary;
            // Tie-break favorit: vote kategori lain -> nilai akhir -> nomor stand.
            if (kind === "poster") {
                const other = b.votesProduct - a.votesProduct;
                if (other !== 0)
                    return other;
            }
            else if (kind === "product") {
                const other = b.votesPoster - a.votesPoster;
                if (other !== 0)
                    return other;
            }
            else {
                const poster = b.votesPoster - a.votesPoster;
                if (poster !== 0)
                    return poster;
            }
            return (b.avgTotalScore - a.avgTotalScore ||
                compareBooth(a.boothNumber, b.boothNumber));
        })
            .forEach((row, index) => {
            const rank = index + 1;
            if (kind === "poster") {
                row.posterVoteRank = rank;
                row.isPosterFavorite = rank === 1;
            }
            else if (kind === "product") {
                row.productVoteRank = rank;
                row.isProductFavorite = rank === 1;
            }
            else {
                row.overallVoteRank = rank;
                row.isOverallFavorite = rank === 1;
            }
        });
    };
    assignVoteRanks("poster");
    assignVoteRanks("product");
    assignVoteRanks("overall");
    // Default order: rank dosen naik, tim belum dinilai di bawah.
    rows.sort((a, b) => {
        const aRank = a.mainRank ?? Number.POSITIVE_INFINITY;
        const bRank = b.mainRank ?? Number.POSITIVE_INFINITY;
        if (aRank !== bRank)
            return aRank - bRank;
        return compareBooth(a.boothNumber, b.boothNumber);
    });
    res.json(rows);
};
exports.getRecap = getRecap;
// ─────────────────────────────────────────────────────────────────────────────
// GET /api/v1/admin/scores/bar
// Data untuk bar chart - nilai rata-rata & vote per tim
// ─────────────────────────────────────────────────────────────────────────────
const getBarScores = async (_req, res) => {
    const eligibleTeamIds = await getEligibleTeamIds();
    const teams = await database_1.prisma.team.findMany({
        where: { id: { in: eligibleTeamIds } },
        orderBy: { boothNumber: "asc" },
    });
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
            submission: { select: { id: true, status: true } },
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
    const cleanTeamName = typeof teamName === "string" ? teamName.trim() : undefined;
    const cleanBoothNumber = typeof boothNumber === "string" ? boothNumber.trim() : undefined;
    const data = {};
    if (cleanTeamName)
        data.teamName = cleanTeamName;
    if (cleanBoothNumber)
        data.boothNumber = cleanBoothNumber;
    if (password)
        data.password = await bcryptjs_1.default.hash(password, 10);
    if (Object.keys(data).length === 0) {
        res.status(400).json({ message: "Tidak ada field yang diubah." });
        return;
    }
    // Validasi duplikat sebelum update supaya pesannya jelas.
    if (cleanBoothNumber) {
        const existingBooth = await database_1.prisma.team.findFirst({
            where: { boothNumber: cleanBoothNumber, id: { not: id } },
            select: { id: true },
        });
        if (existingBooth) {
            res.status(409).json({
                message: `Nomor stand "${cleanBoothNumber}" sudah digunakan.`,
            });
            return;
        }
    }
    if (cleanTeamName) {
        const existingName = await database_1.prisma.team.findFirst({
            where: { teamName: cleanTeamName, id: { not: id } },
            select: { id: true },
        });
        if (existingName) {
            res.status(409).json({
                message: `Nama tim "${cleanTeamName}" sudah digunakan.`,
            });
            return;
        }
    }
    try {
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
    }
    catch (error) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        if (error?.code === "P2002") {
            res.status(409).json({
                message: "Nama tim atau nomor stand sudah digunakan.",
            });
            return;
        }
        console.error("[admin/teams/:id] ERROR:", error);
        res.status(500).json({ message: "Gagal memperbarui tim." });
    }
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
