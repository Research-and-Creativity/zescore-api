"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const multer_1 = __importDefault(require("multer"));
const admin_controller_1 = require("../controllers/admin.controller");
const setting_controller_1 = require("../controllers/setting.controller");
const demo_controller_1 = require("../controllers/demo.controller");
const auth_middleware_1 = require("../middlewares/auth.middleware");
const router = (0, express_1.Router)();
router.use(auth_middleware_1.authenticate, auth_middleware_1.authorizeAdmin);
// Stats & recap
router.get("/stats", admin_controller_1.getStats);
router.patch("/kiosk-status", setting_controller_1.updateKioskStatus);
router.get("/recap", admin_controller_1.getRecap);
router.get("/scores/bar", admin_controller_1.getBarScores);
// Demo mode (testing dosen tanpa mengganggu data real)
router.get("/demo/status", demo_controller_1.getDemoStatus);
router.patch("/demo/status", demo_controller_1.updateDemoStatus);
router.post("/demo/seed", demo_controller_1.seedDemo);
router.post("/demo/reset", demo_controller_1.resetDemo);
// Teams CRUD
router.get("/teams", admin_controller_1.getTeams);
router.post("/teams", admin_controller_1.createTeam);
router.put("/teams/:id", admin_controller_1.updateTeam);
router.delete("/teams/:id", admin_controller_1.deleteTeam);
// Users CRUD (Student & Lecturer)
router.get("/users", admin_controller_1.getUsers);
router.post("/users", admin_controller_1.createUser);
router.put("/users/:id", admin_controller_1.updateUser);
router.delete("/users/:id", admin_controller_1.deleteUser);
// CSV/Excel Import Users
const upload = (0, multer_1.default)({ storage: multer_1.default.memoryStorage() });
router.post("/users/import", upload.single("file"), admin_controller_1.importUsers);
exports.default = router;
