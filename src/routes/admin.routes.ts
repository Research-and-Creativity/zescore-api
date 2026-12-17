import { Router } from "express";
import multer from "multer";
import {
  getStats,
  getRecap,
  getBarScores,
  getTeams,
  createTeam,
  updateTeam,
  deleteTeam,
  getUsers,
  createUser,
  updateUser,
  deleteUser,
  importUsers,
} from "../controllers/admin.controller";
import { updateKioskStatus } from "../controllers/setting.controller";
import {
  getDemoStatus,
  updateDemoStatus,
  seedDemo,
  resetDemo,
} from "../controllers/demo.controller";
import { authenticate, authorizeAdmin } from "../middlewares/auth.middleware";

const router = Router();
router.use(authenticate, authorizeAdmin);

// Stats & recap
router.get("/stats", getStats);
router.patch("/kiosk-status", updateKioskStatus);
router.get("/recap", getRecap);
router.get("/scores/bar", getBarScores);

// Demo mode (testing dosen tanpa mengganggu data real)
router.get("/demo/status", getDemoStatus);
router.patch("/demo/status", updateDemoStatus);
router.post("/demo/seed", seedDemo);
router.post("/demo/reset", resetDemo);

// Teams CRUD
router.get("/teams", getTeams);
router.post("/teams", createTeam);
router.put("/teams/:id", updateTeam);
router.delete("/teams/:id", deleteTeam);

// Users CRUD (Student & Lecturer)
router.get("/users", getUsers);
router.post("/users", createUser);
router.put("/users/:id", updateUser);
router.delete("/users/:id", deleteUser);

// CSV/Excel Import Users
const upload = multer({ storage: multer.memoryStorage() })
router.post("/users/import", upload.single("file"), importUsers);

export default router;
