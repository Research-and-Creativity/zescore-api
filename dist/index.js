"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
require("dotenv/config");
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const auth_routes_1 = __importDefault(require("./routes/auth.routes"));
const admin_routes_1 = __importDefault(require("./routes/admin.routes"));
const kiosk_routes_1 = __importDefault(require("./routes/kiosk.routes"));
const submission_routes_1 = __importDefault(require("./routes/submission.routes"));
const swagger_ui_express_1 = __importDefault(require("swagger-ui-express"));
const swagger_1 = require("./config/swagger");
const path_1 = __importDefault(require("path"));
const error_middleware_1 = require("./middlewares/error.middleware");
const app = (0, express_1.default)();
// ── Middleware ────────────────────────────────────────────────────────────────
app.use((0, cors_1.default)({
    origin: [
        "http://localhost:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:5174",
        "https://zescore.vercel.app",
        "https://zescore.zetech.id",
        "https://zescore-api.vercel.app",
        "https://zescore-api.zetech.id",
    ],
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    credentials: true,
}));
app.use(express_1.default.json());
app.use(express_1.default.urlencoded({ extended: true }));
// Request logger
app.use((req, res, next) => {
    const start = Date.now();
    res.on("finish", () => {
        console.log(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${Date.now() - start}ms)`);
    });
    next();
});
app.use("/uploads", express_1.default.static(path_1.default.resolve(process.cwd(), "uploads")));
// ── Health Check & Swagger ────────────────────────────────────────────────────
app.get("/health", (_req, res) => res.json({ status: "ok", app: "ZeScore API" }));
app.use("/api-docs", swagger_ui_express_1.default.serve, swagger_ui_express_1.default.setup(swagger_1.swaggerDocument));
// ── Routes ────────────────────────────────────────────────────────────────────
app.use("/api/v1/auth", auth_routes_1.default);
app.use("/api/v1/admin", admin_routes_1.default);
app.use("/api/v1/kiosk", kiosk_routes_1.default);
app.use("/api/v1/submissions", submission_routes_1.default);
// ── 404 Handler ───────────────────────────────────────────────────────────────
app.use((_req, res) => res.status(404).json({ message: "Route tidak ditemukan." }));
// ── Global Error Handler ──────────────────────────────────────────────────────
app.use(error_middleware_1.errorHandler);
if (process.env.VERCEL !== "1") {
    const PORT = process.env.PORT ?? 3000;
    app.listen(PORT, () => {
        console.log(`⚡ ZeScore API berjalan di http://localhost:${PORT}`);
        console.log(`   Health check: http://localhost:${PORT}/health`);
    });
}
exports.default = app;
