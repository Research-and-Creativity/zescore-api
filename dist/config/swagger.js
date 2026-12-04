"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.swaggerDocument = void 0;
exports.swaggerDocument = {
    openapi: "3.0.0",
    info: {
        title: "ZeScore API",
        version: "2.0.0",
        description: "Dokumentasi API ZeScore (Pendataan Karya & Penilaian Expo)",
    },
    servers: [
        { url: "/api/v1", description: "API v1" },
    ],
    components: {
        securitySchemes: {
            bearerAuth: {
                type: "http",
                scheme: "bearer",
                bearerFormat: "JWT",
            },
        },
    },
    paths: {
        "/auth/login/admin": {
            post: {
                tags: ["Auth"],
                summary: "Login Admin",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["id", "password"],
                                properties: {
                                    id: { type: "string", example: "admin_zetech" },
                                    password: { type: "string", example: "admin123" },
                                },
                            },
                        },
                    },
                },
                responses: { 200: { description: "Login berhasil" }, 401: { description: "Kredensial salah" } },
            },
        },
        "/kiosk/status": {
            get: {
                tags: ["Kiosk"],
                summary: "Cek status kiosk (buka/tutup)",
                responses: { 200: { description: "{ isOpen: boolean }" } },
            },
        },
        "/kiosk/teams": {
            get: {
                tags: ["Kiosk"],
                summary: "List tim peserta untuk Kiosk",
                responses: { 200: { description: "Daftar tim" }, 403: { description: "Kiosk belum dibuka" } },
            },
        },
        "/kiosk/check-identity": {
            post: {
                tags: ["Kiosk"],
                summary: "Validasi NIM/NIDN",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["idNumber"],
                                properties: { idNumber: { type: "string", example: "2111001" } },
                            },
                        },
                    },
                },
                responses: { 200: { description: "Identitas valid" } },
            },
        },
        "/kiosk/check-remaining": {
            post: {
                tags: ["Kiosk"],
                summary: "Cek kategori yang belum dinilai/divote",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["idNumber", "teamId"],
                                properties: {
                                    idNumber: { type: "string" },
                                    teamId: { type: "string" },
                                },
                            },
                        },
                    },
                },
                responses: { 200: { description: "Daftar kategori tersisa" } },
            },
        },
        "/kiosk/vote-student": {
            post: {
                tags: ["Kiosk"],
                summary: "Submit vote mahasiswa",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["idNumber", "teamId", "category"],
                                properties: {
                                    idNumber: { type: "string" },
                                    teamId: { type: "string" },
                                    category: { type: "string", enum: ["POSTER", "PRODUCT"] },
                                },
                            },
                        },
                    },
                },
                responses: { 201: { description: "Vote tersimpan" } },
            },
        },
        "/kiosk/score-lecturer": {
            post: {
                tags: ["Kiosk"],
                summary: "Submit nilai dosen (0-100)",
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["idNumber", "teamId", "category", "score"],
                                properties: {
                                    idNumber: { type: "string" },
                                    teamId: { type: "string" },
                                    category: { type: "string", enum: ["POSTER", "PRODUCT"] },
                                    score: { type: "integer", minimum: 0, maximum: 100 },
                                },
                            },
                        },
                    },
                },
                responses: { 201: { description: "Nilai tersimpan" } },
            },
        },
        "/submissions": {
            post: {
                tags: ["Submissions"],
                summary: "Pendaftaran karya expo (publik, multipart/form-data)",
                responses: { 201: { description: "Pendaftaran berhasil" } },
            },
            get: {
                tags: ["Submissions"],
                summary: "List semua pendaftaran masuk (Admin)",
                security: [{ bearerAuth: [] }],
                responses: { 200: { description: "Daftar pendaftaran" } },
            },
        },
        "/submissions/{id}/status": {
            patch: {
                tags: ["Submissions"],
                summary: "Approve/Reject pendaftaran karya (Admin)",
                security: [{ bearerAuth: [] }],
                parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
                responses: { 200: { description: "Status diperbarui" } },
            },
        },
        "/admin/kiosk-status": {
            patch: {
                tags: ["Admin"],
                summary: "Buka/Tutup kiosk penilaian (Admin)",
                security: [{ bearerAuth: [] }],
                requestBody: {
                    required: true,
                    content: {
                        "application/json": {
                            schema: {
                                type: "object",
                                required: ["isOpen"],
                                properties: { isOpen: { type: "boolean" } },
                            },
                        },
                    },
                },
                responses: { 200: { description: "Status kiosk diperbarui" } },
            },
        },
        "/admin/stats": {
            get: { tags: ["Admin"], summary: "Statistik dashboard", security: [{ bearerAuth: [] }], responses: { 200: { description: "OK" } } },
        },
        "/admin/recap": {
            get: { tags: ["Admin"], summary: "Rekapitulasi nilai", security: [{ bearerAuth: [] }], responses: { 200: { description: "OK" } } },
        },
        "/admin/teams": {
            get: { tags: ["Admin"], summary: "List tim", security: [{ bearerAuth: [] }], responses: { 200: { description: "OK" } } },
            post: { tags: ["Admin"], summary: "Tambah tim", security: [{ bearerAuth: [] }], responses: { 201: { description: "Created" } } },
        },
        "/admin/users": {
            get: { tags: ["Admin"], summary: "List user", security: [{ bearerAuth: [] }], responses: { 200: { description: "OK" } } },
            post: { tags: ["Admin"], summary: "Tambah user", security: [{ bearerAuth: [] }], responses: { 201: { description: "Created" } } },
        },
    },
};
