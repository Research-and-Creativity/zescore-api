import "dotenv/config";
import express from "express";
import cors from "cors";
import authRoutes from "./routes/auth.routes";
import adminRoutes from "./routes/admin.routes";
import kioskRoutes from "./routes/kiosk.routes";
import submissionRoutes from "./routes/submission.routes";
import swaggerUi from "swagger-ui-express";
import { swaggerDocument } from "./config/swagger";
import path from "path";
import { errorHandler } from "./middlewares/error.middleware";

const app = express();

// ── Middleware ────────────────────────────────────────────────────────────────
app.use(
  cors({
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
  }),
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request logger
app.use((req, res, next) => {
  const start = Date.now();
  res.on("finish", () => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${Date.now() - start}ms)`);
  });
  next();
});
app.use("/uploads", express.static(path.resolve(process.cwd(), "uploads")));

// ── Health Check & Swagger ────────────────────────────────────────────────────
app.get("/health", (_req, res) =>
  res.json({ status: "ok", app: "ZeScore API" }),
);
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerDocument));

// ── Routes ────────────────────────────────────────────────────────────────────
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/admin", adminRoutes);
app.use("/api/v1/kiosk", kioskRoutes);
app.use("/api/v1/submissions", submissionRoutes);

// ── 404 Handler ───────────────────────────────────────────────────────────────
app.use((_req, res) =>
  res.status(404).json({ message: "Route tidak ditemukan." }),
);

// ── Global Error Handler ──────────────────────────────────────────────────────
app.use(errorHandler);

if (process.env.VERCEL !== "1") {
  const PORT = process.env.PORT ?? 3000;
  app.listen(PORT, () => {
    console.log(`⚡ ZeScore API berjalan di http://localhost:${PORT}`);
    console.log(`   Health check: http://localhost:${PORT}/health`);
  });
}

export default app;