"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteSubmissionPermanently = exports.updateSubmissionStatus = exports.getSubmissions = exports.createSubmission = void 0;
const database_1 = require("../config/database");
// POST /api/v1/submissions (Publik - Pendaftaran Expo)
const createSubmission = async (req, res, next) => {
    try {
        const { teamName, productName, productDescription, partnerName, leaderInfo, leaderPhone, members, videoLink, posterUrl, adminDocsLink, } = req.body;
        if (!teamName ||
            !productName ||
            !productDescription ||
            !partnerName ||
            !leaderInfo ||
            !leaderPhone ||
            !videoLink ||
            !adminDocsLink) {
            res.status(400).json({ message: "Semua field wajib diisi." });
            return;
        }
        const cleanPhone = String(leaderPhone).trim();
        if (!/^\d{8,15}$/.test(cleanPhone)) {
            res.status(400).json({
                message: "No Telp ketua harus berupa angka (8-15 digit).",
            });
            return;
        }
        const isValidHttpUrl = (val) => {
            try {
                const u = new URL(val);
                return u.protocol === "http:" || u.protocol === "https:";
            }
            catch {
                return false;
            }
        };
        if (!isValidHttpUrl(String(videoLink).trim())) {
            res.status(400).json({ message: "Link Video harus berupa URL yang valid (http/https)." });
            return;
        }
        if (!isValidHttpUrl(String(adminDocsLink).trim())) {
            res.status(400).json({
                message: "Link Dokumen Administrasi harus berupa URL yang valid (http/https).",
            });
            return;
        }
        const cleanPosterUrl = posterUrl ? String(posterUrl).trim() : "";
        if (!cleanPosterUrl || !isValidHttpUrl(cleanPosterUrl)) {
            res.status(400).json({
                message: "Link Poster (A3) wajib diisi dengan URL yang valid (http/https).",
            });
            return;
        }
        let parsedMembers = [];
        if (Array.isArray(members)) {
            parsedMembers = members.map((m) => String(m).trim()).filter(Boolean);
        }
        else if (typeof members === "string" && members.trim()) {
            try {
                const json = JSON.parse(members);
                if (Array.isArray(json)) {
                    parsedMembers = json.map((m) => String(m).trim()).filter(Boolean);
                }
            }
            catch {
                parsedMembers = members
                    .split("\n")
                    .map((m) => m.trim())
                    .filter(Boolean);
            }
        }
        const submission = await database_1.prisma.projectSubmission.create({
            data: {
                teamName: String(teamName).trim(),
                productName: String(productName).trim(),
                productDescription: String(productDescription).trim(),
                partnerName: String(partnerName).trim(),
                leaderInfo: String(leaderInfo).trim(),
                leaderPhone: String(leaderPhone).trim(),
                members: parsedMembers,
                videoLink: String(videoLink).trim(),
                posterUrl: cleanPosterUrl,
                adminDocsLink: String(adminDocsLink).trim(),
            },
        });
        res.status(201).json({
            message: "Pendaftaran karya expo berhasil dikirim.",
            data: submission,
        });
    }
    catch (err) {
        next(err);
    }
};
exports.createSubmission = createSubmission;
// GET /api/v1/submissions (Admin - List semua pendaftaran)
const getSubmissions = async (_req, res, next) => {
    try {
        const submissions = await database_1.prisma.projectSubmission.findMany({
            orderBy: { createdAt: "desc" },
            include: {
                team: {
                    select: {
                        id: true,
                        teamName: true,
                        boothNumber: true,
                        _count: { select: { assessments: true } },
                    },
                },
            },
        });
        res.json({ data: submissions });
    }
    catch (err) {
        next(err);
    }
};
exports.getSubmissions = getSubmissions;
// PATCH /api/v1/submissions/:id/status (Admin - Update status & opsional link ke Team)
const updateSubmissionStatus = async (req, res, next) => {
    try {
        const id = String(req.params.id);
        const { status, boothNumber } = req.body;
        if (!["PENDING", "APPROVED", "REJECTED"].includes(status)) {
            res.status(400).json({ message: "Status tidak valid." });
            return;
        }
        const existing = await database_1.prisma.projectSubmission.findUnique({ where: { id } });
        if (!existing) {
            res.status(404).json({ message: "Data pendaftaran tidak ditemukan." });
            return;
        }
        let teamId = existing.teamId;
        // Jika APPROVED dan belum punya Team, buat Team baru jika boothNumber diberikan
        if (status === "APPROVED" && !teamId && boothNumber) {
            const team = await database_1.prisma.team.create({
                data: {
                    teamName: existing.teamName,
                    boothNumber: String(boothNumber).trim(),
                    password: "zetech2025",
                },
            });
            teamId = team.id;
        }
        const updated = await database_1.prisma.projectSubmission.update({
            where: { id },
            data: { status, teamId },
            include: { team: { select: { id: true, teamName: true, boothNumber: true } } },
        });
        res.json({ message: "Status pendaftaran diperbarui.", data: updated });
    }
    catch (err) {
        next(err);
    }
};
exports.updateSubmissionStatus = updateSubmissionStatus;
// DELETE /api/v1/submissions/:id (Admin - Hapus permanen)
// Hanya untuk pendaftaran berstatus REJECTED. Tim terkait (jika ada) ikut
// dihapus, dan Assessment-nya terhapus otomatis karena onDelete: Cascade.
const deleteSubmissionPermanently = async (req, res, next) => {
    try {
        const id = String(req.params.id);
        const { confirmName } = req.body ?? {};
        const existing = await database_1.prisma.projectSubmission.findUnique({
            where: { id },
        });
        if (!existing) {
            res.status(404).json({ message: "Data pendaftaran tidak ditemukan." });
            return;
        }
        if (existing.status !== "REJECTED") {
            res.status(400).json({
                message: "Hanya pendaftaran berstatus Ditolak yang bisa dihapus permanen. Tolak pendaftaran terlebih dahulu.",
            });
            return;
        }
        if (String(confirmName ?? "").trim() !== existing.teamName) {
            res.status(400).json({
                message: "Nama tim tidak cocok. Penghapusan dibatalkan.",
            });
            return;
        }
        await database_1.prisma.$transaction(async (tx) => {
            const teamId = existing.teamId;
            await tx.projectSubmission.delete({ where: { id } });
            if (teamId) {
                await tx.team.delete({ where: { id: teamId } });
            }
        });
        res.json({
            message: "Pendaftaran dan tim berhasil dihapus permanen.",
        });
    }
    catch (err) {
        next(err);
    }
};
exports.deleteSubmissionPermanently = deleteSubmissionPermanently;
