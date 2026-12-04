"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.errorHandler = void 0;
const errorHandler = (err, _req, res, _next) => {
    // Log ke terminal supaya kelihatan error aslinya
    console.error("❌ Unhandled Error:", err.message);
    console.error(err.stack);
    res.status(500).json({
        success: false,
        message: "Terjadi kesalahan internal pada server.",
        // Tampilkan detail error di development agar mudah debug
        ...(process.env.NODE_ENV !== "production" && {
            error: err.message,
            stack: err.stack,
        }),
    });
};
exports.errorHandler = errorHandler;
