"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getLecturerProgress = exports.submitLecturerScore = exports.submitStudentVote = exports.checkRemaining = exports.checkIdentity = exports.listTeamsForKiosk = void 0;
const database_1 = require("../config/database");
const demo_controller_1 = require("./demo.controller");
const ALL_CATEGORIES = ["POSTER", "PRODUCT"];
// ─────────────────────────────────────────────────────────────────────────────
// GET /api/v1/kiosk/teams
// List semua tim untuk ditampilkan di grid pemilihan tim (mesin kasir publik).
// ─────────────────────────────────────────────────────────────────────────────
const listTeamsForKiosk = async (_req, res) => {
    try {
        const demoMode = await (0, demo_controller_1.isDemoMode)();
        // Hanya tim eligible: tanpa submission (manual/legacy) atau APPROVED.
        // PENDING & REJECTED tidak boleh muncul di kiosk.
        // Mode demo ON  => hanya tim demo (tim real tersembunyi).
        // Mode demo OFF => hanya tim non-demo (data demo tidak bocor).
        const teams = await database_1.prisma.team.findMany({
            where: {
                isDemo: demoMode,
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
                // Untuk menampilkan "NamaTim | NamaProject" di grid pilihan tim kiosk.
                submission: { select: { productName: true } },
            },
        });
        res.status(200).json(teams);
    }
    catch (error) {
        console.error("[kiosk/teams] ERROR:", error);
        res
            .status(500)
            .json({ success: false, message: "Gagal memuat daftar tim." });
    }
};
exports.listTeamsForKiosk = listTeamsForKiosk;
// ─────────────────────────────────────────────────────────────────────────────
// POST /api/v1/kiosk/check-identity
// Body: { idNumber }
// Cek apakah NIM/NIDN valid SAJA - tanpa perlu teamId.
// Dipakai di step awal sebelum user memilih tim dari grid.
// ─────────────────────────────────────────────────────────────────────────────
const checkIdentity = async (req, res) => {
    try {
        const { idNumber } = req.body;
        if (!idNumber) {
            res
                .status(400)
                .json({ success: false, message: "idNumber wajib diisi." });
            return;
        }
        const cleanId = String(idNumber).trim();
        const user = await database_1.prisma.user.findUnique({ where: { id: cleanId } });
        if (!user || (user.role !== "STUDENT" && user.role !== "LECTURER")) {
            res.status(404).json({
                success: false,
                message: "NIM/NIDN tidak ditemukan atau tidak terdaftar sebagai penilai.",
            });
            return;
        }
        // Untuk mahasiswa: hitung sisa voucher (global) dan tolak jika sudah habis
        let votesRemaining;
        if (user.role === "STUDENT") {
            const used = await database_1.prisma.assessment.findMany({
                where: { voterId: cleanId, isVoteOnly: true },
                select: { category: true },
            });
            const usedCategories = used.map((u) => u.category);
            const remaining = ALL_CATEGORIES.filter((c) => !usedCategories.includes(c));
            votesRemaining = remaining.length;
            if (votesRemaining === 0) {
                res.status(403).json({
                    success: false,
                    message: "Kedua voucher vote Anda (Poster & Product) sudah terpakai. Terima kasih telah berpartisipasi!",
                });
                return;
            }
        }
        res.status(200).json({
            success: true,
            message: "Identitas valid.",
            data: {
                idNumber: cleanId,
                name: user.name,
                type: user.role,
                votesRemaining,
            },
        });
    }
    catch (error) {
        console.error("[kiosk/check-identity] ERROR:", error);
        res
            .status(500)
            .json({ success: false, message: "Kesalahan server internal." });
    }
};
exports.checkIdentity = checkIdentity;
// ─────────────────────────────────────────────────────────────────────────────
// POST /api/v1/kiosk/check-remaining
// Body: { idNumber, teamId }
// Setelah user pilih tim dari grid, cek kategori mana yang masih bisa
// divote/dinilai untuk kombinasi evaluator + tim ini.
//
// MAHASISWA: voucher GLOBAL - kalau salah satu kategori sudah dipakai di
//            stand mana pun, kategori itu hilang dari remaining di SEMUA tim.
// DOSEN:     per-tim - remaining dihitung khusus untuk tim yang dipilih.
// ─────────────────────────────────────────────────────────────────────────────
const checkRemaining = async (req, res) => {
    try {
        const { idNumber, teamId } = req.body;
        if (!idNumber || !teamId) {
            res
                .status(400)
                .json({ success: false, message: "idNumber dan teamId wajib diisi." });
            return;
        }
        const cleanId = String(idNumber).trim();
        const cleanTeamId = String(teamId).trim();
        const user = await database_1.prisma.user.findUnique({ where: { id: cleanId } });
        if (!user || (user.role !== "STUDENT" && user.role !== "LECTURER")) {
            res
                .status(404)
                .json({ success: false, message: "Identitas tidak ditemukan." });
            return;
        }
        const team = await database_1.prisma.team.findUnique({
            where: { id: cleanTeamId },
            include: { submission: { select: { status: true } } },
        });
        if (!team) {
            res.status(404).json({ success: false, message: "Tim tidak ditemukan." });
            return;
        }
        if (team.submission && team.submission.status !== "APPROVED") {
            res.status(403).json({
                success: false,
                message: team.submission.status === "REJECTED"
                    ? "Tim ini sudah dinonaktifkan dan tidak bisa dinilai."
                    : "Pendaftaran tim ini belum disetujui.",
            });
            return;
        }
        let remaining;
        if (user.role === "STUDENT") {
            // GLOBAL - voucher berlaku lintas tim
            const used = await database_1.prisma.assessment.findMany({
                where: { voterId: cleanId, isVoteOnly: true },
                select: { category: true },
            });
            const usedCategories = used.map((u) => u.category);
            remaining = ALL_CATEGORIES.filter((c) => !usedCategories.includes(c));
            if (remaining.length === 0) {
                res.status(200).json({
                    success: true,
                    data: {
                        remaining: [],
                        votesRemaining: 0,
                        message: "Kedua voucher vote Anda sudah terpakai.",
                    },
                });
                return;
            }
        }
        else {
            // LECTURER - per tim
            const done = await database_1.prisma.assessment.findMany({
                where: { voterId: cleanId, teamId: cleanTeamId, isVoteOnly: false },
                select: { category: true },
            });
            const doneCategories = done.map((d) => d.category);
            remaining = ALL_CATEGORIES.filter((c) => !doneCategories.includes(c));
            if (remaining.length === 0) {
                res.status(200).json({
                    success: true,
                    data: {
                        remaining: [],
                        message: `Anda sudah menilai semua kategori untuk Stand ${team.boothNumber} - ${team.teamName}.`,
                    },
                });
                return;
            }
        }
        res.status(200).json({
            success: true,
            data: user.role === "STUDENT"
                ? { remaining, votesRemaining: remaining.length }
                : { remaining },
        });
    }
    catch (error) {
        console.error("[kiosk/check-remaining] ERROR:", error);
        res
            .status(500)
            .json({ success: false, message: "Kesalahan server internal." });
    }
};
exports.checkRemaining = checkRemaining;
// ─────────────────────────────────────────────────────────────────────────────
// POST /api/v1/kiosk/vote-student
// Body: { evaluatorId, teamId, category: "POSTER"|"PRODUCT" }
// Voucher GLOBAL: 1 mahasiswa hanya bisa vote 1x per kategori, di stand mana pun.
// ─────────────────────────────────────────────────────────────────────────────
const submitStudentVote = async (req, res) => {
    try {
        const { evaluatorId, idNumber, teamId, category } = req.body;
        const rawEvaluatorId = evaluatorId ?? idNumber;
        if (!rawEvaluatorId || !teamId || !category) {
            console.warn("[submitStudentVote] Data vote tidak lengkap:", req.body);
            res
                .status(400)
                .json({ success: false, message: "Data vote tidak lengkap." });
            return;
        }
        const cat = String(category).toUpperCase();
        if (!ALL_CATEGORIES.includes(cat)) {
            res
                .status(400)
                .json({
                success: false,
                message: "Kategori harus POSTER atau PRODUCT.",
            });
            return;
        }
        const cleanVoterId = String(rawEvaluatorId).trim();
        const cleanTeamId = String(teamId).trim();
        const student = await database_1.prisma.user.findUnique({
            where: { id: cleanVoterId },
        });
        if (!student || student.role !== "STUDENT") {
            res
                .status(403)
                .json({
                success: false,
                message: "NIM tidak valid atau bukan mahasiswa.",
            });
            return;
        }
        const team = await database_1.prisma.team.findUnique({ where: { id: cleanTeamId } });
        if (!team) {
            res
                .status(404)
                .json({ success: false, message: "Stand tidak ditemukan." });
            return;
        }
        // Cegah mahasiswa mem-vote timnya sendiri berdasarkan data ProjectSubmission
        const submission = await database_1.prisma.projectSubmission.findUnique({
            where: { teamId: cleanTeamId },
            select: { leaderInfo: true, members: true, status: true },
        });
        if (submission && submission.status !== "APPROVED") {
            res.status(403).json({
                success: false,
                message: submission.status === "REJECTED"
                    ? "Tim ini sudah dinonaktifkan dan tidak bisa divote."
                    : "Pendaftaran tim ini belum disetujui.",
            });
            return;
        }
        if (submission) {
            const isSelfTeam = submission.leaderInfo.includes(cleanVoterId) ||
                submission.members.some((m) => m.includes(cleanVoterId));
            if (isSelfTeam) {
                res.status(403).json({
                    success: false,
                    message: "Mahasiswa tidak dapat melakukan vote untuk timnya sendiri.",
                });
                return;
            }
        }
        const voucherUsed = await database_1.prisma.assessment.findFirst({
            where: { voterId: cleanVoterId, category: cat, isVoteOnly: true },
        });
        if (voucherUsed) {
            res.status(403).json({
                success: false,
                message: `Voucher vote ${cat} Anda sudah terpakai di stand lain. Anda hanya bisa vote ${cat} satu kali untuk seluruh expo.`,
            });
            return;
        }
        const newVote = await database_1.prisma.assessment.create({
            data: {
                teamId: team.id,
                voterId: student.id,
                category: cat,
                isVoteOnly: true,
                totalScore: 0,
            },
        });
        // Sisa voucher setelah vote ini (global: 1x POSTER + 1x PRODUCT).
        const usedCount = await database_1.prisma.assessment.count({
            where: { voterId: cleanVoterId, isVoteOnly: true },
        });
        const votesRemaining = Math.max(0, ALL_CATEGORIES.length - usedCount);
        res.status(201).json({
            success: true,
            message: `Vote ${cat} untuk ${team.teamName} berhasil disimpan!`,
            data: {
                id: newVote.id,
                teamName: team.teamName,
                boothNumber: team.boothNumber,
                category: cat,
                votesRemaining,
            },
        });
    }
    catch (error) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        if (error?.code === "P2002") {
            res
                .status(403)
                .json({
                success: false,
                message: "Voucher vote untuk kategori ini sudah terpakai.",
            });
            return;
        }
        console.error("[kiosk/vote-student] ERROR:", error);
        res.status(500).json({ success: false, message: "Gagal menyimpan vote." });
    }
};
exports.submitStudentVote = submitStudentVote;
// ─────────────────────────────────────────────────────────────────────────────
// POST /api/v1/kiosk/score-lecturer
// Body: { evaluatorId, teamId, category: "POSTER"|"PRODUCT", score: 0-100 }
// Per tim - dosen yang sama tidak bisa menilai kategori yang sama dua kali
// UNTUK TIM YANG SAMA, tapi bebas menilai tim lain.
// ─────────────────────────────────────────────────────────────────────────────
const submitLecturerScore = async (req, res) => {
    try {
        const { evaluatorId, idNumber, teamId, category, score } = req.body;
        const rawEvaluatorId = evaluatorId ?? idNumber;
        if (!rawEvaluatorId || !teamId || !category || score === undefined) {
            res
                .status(400)
                .json({ success: false, message: "Parameter tidak lengkap." });
            return;
        }
        const cat = String(category).toUpperCase();
        const numScore = Number(score);
        if (!ALL_CATEGORIES.includes(cat)) {
            res
                .status(400)
                .json({
                success: false,
                message: "Kategori harus POSTER atau PRODUCT.",
            });
            return;
        }
        if (isNaN(numScore) || numScore < 0 || numScore > 100) {
            res
                .status(400)
                .json({ success: false, message: "Nilai harus antara 0 sampai 100." });
            return;
        }
        const cleanVoterId = String(rawEvaluatorId).trim();
        const cleanTeamId = String(teamId).trim();
        const lecturer = await database_1.prisma.user.findUnique({
            where: { id: cleanVoterId },
        });
        if (!lecturer || lecturer.role !== "LECTURER") {
            res
                .status(403)
                .json({
                success: false,
                message: "NIDN tidak valid atau bukan dosen juri.",
            });
            return;
        }
        const team = await database_1.prisma.team.findUnique({ where: { id: cleanTeamId } });
        if (!team) {
            res
                .status(404)
                .json({ success: false, message: "Stand tidak ditemukan." });
            return;
        }
        // Cegah mahasiswa mem-vote timnya sendiri berdasarkan data ProjectSubmission
        const submission = await database_1.prisma.projectSubmission.findUnique({
            where: { teamId: cleanTeamId },
            select: { leaderInfo: true, members: true, status: true },
        });
        if (submission && submission.status !== "APPROVED") {
            res.status(403).json({
                success: false,
                message: submission.status === "REJECTED"
                    ? "Tim ini sudah dinonaktifkan dan tidak bisa dinilai."
                    : "Pendaftaran tim ini belum disetujui.",
            });
            return;
        }
        if (submission) {
            const isSelfTeam = submission.leaderInfo.includes(cleanVoterId) ||
                submission.members.some((m) => m.includes(cleanVoterId));
            if (isSelfTeam) {
                res.status(403).json({
                    success: false,
                    message: "Mahasiswa tidak dapat melakukan vote untuk timnya sendiri.",
                });
                return;
            }
        }
        const already = await database_1.prisma.assessment.findUnique({
            where: {
                teamId_voterId_category: {
                    teamId: team.id,
                    voterId: lecturer.id,
                    category: cat,
                },
            },
        });
        if (already) {
            res.status(403).json({
                success: false,
                message: `Anda sudah menilai kategori ${cat} untuk Stand ${team.boothNumber} - ${team.teamName}.`,
            });
            return;
        }
        const data = cat === "POSTER" ? { criteria1: numScore } : { criteria2: numScore };
        const newScore = await database_1.prisma.assessment.create({
            data: {
                teamId: team.id,
                voterId: lecturer.id,
                category: cat,
                isVoteOnly: false,
                totalScore: numScore,
                ...data,
            },
        });
        res.status(201).json({
            success: true,
            message: `Nilai ${cat} untuk ${team.teamName} berhasil disimpan!`,
            data: {
                id: newScore.id,
                teamName: team.teamName,
                boothNumber: team.boothNumber,
                category: cat,
                score: numScore,
            },
        });
    }
    catch (error) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        if (error?.code === "P2002") {
            res
                .status(403)
                .json({
                success: false,
                message: "Kategori ini sudah Anda nilai untuk tim ini.",
            });
            return;
        }
        console.error("[kiosk/score-lecturer] ERROR:", error);
        res
            .status(500)
            .json({ success: false, message: "Gagal menyimpan penilaian." });
    }
};
exports.submitLecturerScore = submitLecturerScore;
// ─────────────────────────────────────────────────────────────────────────────
// POST /api/v1/kiosk/lecturer-progress
// Body: { idNumber }
// Cek apakah dosen sudah menilai semua kategori untuk semua tim eligible.
// Dipakai FE untuk auto-redirect ke login kiosk saat penilaian sudah lengkap.
// ─────────────────────────────────────────────────────────────────────────────
const getLecturerProgress = async (req, res) => {
    try {
        const { idNumber } = req.body;
        if (!idNumber) {
            res
                .status(400)
                .json({ success: false, message: "idNumber wajib diisi." });
            return;
        }
        const cleanId = String(idNumber).trim();
        const user = await database_1.prisma.user.findUnique({ where: { id: cleanId } });
        if (!user || user.role !== "LECTURER") {
            res
                .status(404)
                .json({ success: false, message: "Dosen tidak ditemukan." });
            return;
        }
        const demoMode = await (0, demo_controller_1.isDemoMode)();
        const teams = await database_1.prisma.team.findMany({
            where: {
                isDemo: demoMode,
                OR: [
                    { submission: null },
                    { submission: { is: { status: "APPROVED" } } },
                ],
            },
            select: { id: true },
        });
        const teamIds = teams.map((t) => t.id);
        const totalTasks = teamIds.length * ALL_CATEGORIES.length;
        const doneTasks = totalTasks === 0
            ? 0
            : await database_1.prisma.assessment.count({
                where: {
                    voterId: cleanId,
                    isVoteOnly: false,
                    teamId: { in: teamIds },
                    category: { in: ALL_CATEGORIES },
                },
            });
        const remainingTasks = Math.max(0, totalTasks - doneTasks);
        res.status(200).json({
            success: true,
            data: {
                allDone: totalTasks > 0 && remainingTasks === 0,
                remainingTasks,
                totalTasks,
                doneTasks,
            },
        });
    }
    catch (error) {
        console.error("[kiosk/lecturer-progress] ERROR:", error);
        res
            .status(500)
            .json({ success: false, message: "Gagal memeriksa progres penilaian." });
    }
};
exports.getLecturerProgress = getLecturerProgress;
