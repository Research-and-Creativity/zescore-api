"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.resetDemo = exports.seedDemo = exports.updateDemoStatus = exports.getDemoStatus = exports.isDemoMode = void 0;
const bcryptjs_1 = __importDefault(require("bcryptjs"));
const database_1 = require("../config/database");
const DEMO_MODE_KEY = "demo_mode";
const DEMO_TEAMS = [
    { teamName: "[DEMO] Tim Uji Coba 1", boothNumber: "DEMO-01" },
    { teamName: "[DEMO] Tim Uji Coba 2", boothNumber: "DEMO-02" },
    { teamName: "[DEMO] Tim Uji Coba 3", boothNumber: "DEMO-03" },
    { teamName: "[DEMO] Tim Uji Coba 4", boothNumber: "DEMO-04" },
    { teamName: "[DEMO] Tim Uji Coba 5", boothNumber: "DEMO-05" },
];
const DEMO_LECTURERS = [
    { id: "9999999991", name: "Dosen Demo 1" },
    { id: "9999999992", name: "Dosen Demo 2" },
    { id: "9999999993", name: "Dosen Demo 3" },
    { id: "9999999994", name: "Dosen Demo 4" },
    { id: "9999999995", name: "Dosen Demo 5" },
];
const isDemoMode = async () => {
    const setting = await database_1.prisma.appSetting.findUnique({
        where: { key: DEMO_MODE_KEY },
    });
    return setting?.value === "true";
};
exports.isDemoMode = isDemoMode;
const getDemoStatus = async (_req, res, next) => {
    try {
        const [demoMode, demoTeamCount, demoUserCount, demoTeams] = await Promise.all([
            (0, exports.isDemoMode)(),
            database_1.prisma.team.count({ where: { isDemo: true } }),
            database_1.prisma.user.count({ where: { isDemo: true } }),
            database_1.prisma.team.findMany({
                where: { isDemo: true },
                select: { id: true },
            }),
        ]);
        const demoTeamIds = demoTeams.map((t) => t.id);
        const demoAssessmentCount = demoTeamIds.length === 0
            ? 0
            : await database_1.prisma.assessment.count({
                where: {
                    OR: [
                        { teamId: { in: demoTeamIds } },
                        { voter: { is: { isDemo: true } } },
                    ],
                },
            });
        res.json({
            demoMode,
            demoTeamCount,
            demoUserCount,
            demoAssessmentCount,
        });
    }
    catch (err) {
        next(err);
    }
};
exports.getDemoStatus = getDemoStatus;
const updateDemoStatus = async (req, res, next) => {
    try {
        const { demoMode } = req.body;
        if (typeof demoMode !== "boolean") {
            res
                .status(400)
                .json({ message: "Field demoMode harus berupa boolean." });
            return;
        }
        await database_1.prisma.appSetting.upsert({
            where: { key: DEMO_MODE_KEY },
            update: { value: String(demoMode) },
            create: { key: DEMO_MODE_KEY, value: String(demoMode) },
        });
        res.json({
            message: demoMode
                ? "Mode demo berhasil diaktifkan. Kiosk hanya menampilkan tim demo."
                : "Mode demo berhasil dinonaktifkan. Kiosk kembali menampilkan tim real.",
            demoMode,
        });
    }
    catch (err) {
        next(err);
    }
};
exports.updateDemoStatus = updateDemoStatus;
const seedDemo = async (_req, res, next) => {
    try {
        const result = await database_1.prisma.$transaction(async (tx) => {
            // 5 dosen demo (idempotent)
            const lecturers = [];
            for (const d of DEMO_LECTURERS) {
                const lecturer = await tx.user.upsert({
                    where: { id: d.id },
                    update: { name: d.name, role: "LECTURER", isDemo: true },
                    create: { id: d.id, name: d.name, role: "LECTURER", isDemo: true },
                });
                lecturers.push({ id: lecturer.id, name: lecturer.name });
            }
            // 5 tim demo (idempotent, tanpa submission => eligible oleh rule kiosk)
            const teams = [];
            const password = await bcryptjs_1.default.hash("demo123", 10);
            for (const t of DEMO_TEAMS) {
                const existingByName = await tx.team.findUnique({
                    where: { teamName: t.teamName },
                });
                let team;
                if (existingByName) {
                    team = await tx.team.update({
                        where: { id: existingByName.id },
                        data: { boothNumber: t.boothNumber, isDemo: true },
                    });
                }
                else {
                    const boothTaken = await tx.team.findUnique({
                        where: { boothNumber: t.boothNumber },
                    });
                    if (boothTaken && !boothTaken.isDemo) {
                        throw new Error(`Nomor stand ${t.boothNumber} sudah dipakai tim real. Ubah konfigurasi demo booth di backend.`);
                    }
                    if (boothTaken && boothTaken.isDemo) {
                        // Booth sudah dipakai tim demo lain (nama beda) - update tim itu.
                        team = await tx.team.update({
                            where: { id: boothTaken.id },
                            data: { teamName: t.teamName, isDemo: true },
                        });
                    }
                    else {
                        team = await tx.team.create({
                            data: {
                                teamName: t.teamName,
                                boothNumber: t.boothNumber,
                                password,
                                isDemo: true,
                            },
                        });
                    }
                }
                teams.push({
                    id: team.id,
                    teamName: team.teamName,
                    boothNumber: team.boothNumber,
                });
            }
            // Aktifkan mode demo agar tim real langsung tersembunyi dari kiosk.
            await tx.appSetting.upsert({
                where: { key: DEMO_MODE_KEY },
                update: { value: "true" },
                create: { key: DEMO_MODE_KEY, value: "true" },
            });
            return { teams, lecturers };
        });
        res.status(201).json({
            message: "Data demo berhasil dibuat (5 tim, 5 dosen). Mode demo aktif, kiosk hanya menampilkan tim demo.",
            demoMode: true,
            teams: result.teams,
            lecturers: result.lecturers,
            // Backward-compatible single fields (dipakai FE lama)
            team: result.teams[0],
            lecturer: result.lecturers[0],
        });
    }
    catch (err) {
        next(err);
    }
};
exports.seedDemo = seedDemo;
const resetDemo = async (_req, res, next) => {
    try {
        const counts = await database_1.prisma.$transaction(async (tx) => {
            const demoTeams = await tx.team.findMany({
                where: { isDemo: true },
                select: { id: true },
            });
            const demoUsers = await tx.user.findMany({
                where: { isDemo: true },
                select: { id: true },
            });
            const demoTeamIds = demoTeams.map((t) => t.id);
            const demoUserIds = demoUsers.map((u) => u.id);
            const assessmentWhere = {
                OR: [
                    ...(demoTeamIds.length > 0 ? [{ teamId: { in: demoTeamIds } }] : []),
                    ...(demoUserIds.length > 0 ? [{ voterId: { in: demoUserIds } }] : []),
                ],
            };
            let deletedAssessments = 0;
            if (assessmentWhere.OR.length > 0) {
                const deleted = await tx.assessment.deleteMany({
                    where: assessmentWhere,
                });
                deletedAssessments = deleted.count;
            }
            const deletedTeams = await tx.team.deleteMany({
                where: { isDemo: true },
            });
            const deletedUsers = await tx.user.deleteMany({
                where: { isDemo: true },
            });
            // Matikan mode demo setelah reset agar kiosk kembali normal.
            await tx.appSetting.upsert({
                where: { key: DEMO_MODE_KEY },
                update: { value: "false" },
                create: { key: DEMO_MODE_KEY, value: "false" },
            });
            return {
                deletedAssessments,
                deletedTeams: deletedTeams.count,
                deletedUsers: deletedUsers.count,
            };
        });
        res.json({
            message: "Data demo berhasil dihapus. Mode demo dimatikan, kiosk kembali menampilkan tim real.",
            demoMode: false,
            ...counts,
        });
    }
    catch (err) {
        next(err);
    }
};
exports.resetDemo = resetDemo;
