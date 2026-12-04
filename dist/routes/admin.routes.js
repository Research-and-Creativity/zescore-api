"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const admin_controller_1 = require("../controllers/admin.controller");
const setting_controller_1 = require("../controllers/setting.controller");
const auth_middleware_1 = require("../middlewares/auth.middleware");
const router = (0, express_1.Router)();
router.use(auth_middleware_1.authenticate, auth_middleware_1.authorizeAdmin);
// Stats & recap
router.get("/stats", admin_controller_1.getStats);
router.patch("/kiosk-status", setting_controller_1.updateKioskStatus);
router.get("/recap", admin_controller_1.getRecap);
router.get("/scores/bar", admin_controller_1.getBarScores);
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
exports.default = router;
