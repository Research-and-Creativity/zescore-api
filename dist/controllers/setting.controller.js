"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireKioskOpen = exports.updateKioskStatus = exports.getKioskStatus = exports.isKioskOpen = void 0;
const database_1 = require("../config/database");
const KIOSK_KEY = "kiosk_open";
const isKioskOpen = async () => {
    const setting = await database_1.prisma.appSetting.findUnique({
        where: { key: KIOSK_KEY },
    });
    return setting?.value === "true";
};
exports.isKioskOpen = isKioskOpen;
// GET /api/v1/kiosk/status (Publik)
const getKioskStatus = async (_req, res, next) => {
    try {
        const isOpen = await (0, exports.isKioskOpen)();
        res.json({ isOpen });
    }
    catch (err) {
        next(err);
    }
};
exports.getKioskStatus = getKioskStatus;
// PATCH /api/v1/admin/kiosk-status (Admin)
const updateKioskStatus = async (req, res, next) => {
    try {
        const { isOpen } = req.body;
        if (typeof isOpen !== "boolean") {
            res.status(400).json({ message: "Field isOpen harus berupa boolean." });
            return;
        }
        await database_1.prisma.appSetting.upsert({
            where: { key: KIOSK_KEY },
            update: { value: String(isOpen) },
            create: { key: KIOSK_KEY, value: String(isOpen) },
        });
        res.json({
            message: isOpen
                ? "Kiosk penilaian berhasil dibuka."
                : "Kiosk penilaian berhasil ditutup.",
            isOpen,
        });
    }
    catch (err) {
        next(err);
    }
};
exports.updateKioskStatus = updateKioskStatus;
// Middleware untuk memblokir akses kiosk saat ditutup
const requireKioskOpen = async (_req, res, next) => {
    try {
        const open = await (0, exports.isKioskOpen)();
        if (!open) {
            res.status(403).json({
                message: "Penilaian expo belum dibuka oleh panitia.",
            });
            return;
        }
        next();
    }
    catch (err) {
        next(err);
    }
};
exports.requireKioskOpen = requireKioskOpen;
