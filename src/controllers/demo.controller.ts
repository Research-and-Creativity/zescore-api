import { Request, Response, NextFunction } from "express";
import bcrypt from "bcryptjs";
import { prisma } from "../config/database";

const DEMO_MODE_KEY = "demo_mode";
const DEMO_TEAM_NAME = "[DEMO] Tim Uji Coba";
const DEMO_BOOTH = "DEMO-01";
const DEMO_LECTURER_ID = "9999999999";
const DEMO_LECTURER_NAME = "Dosen Demo";

export const isDemoMode = async (): Promise<boolean> => {
  const setting = await prisma.appSetting.findUnique({
    where: { key: DEMO_MODE_KEY },
  });
  return setting?.value === "true";
};

export const getDemoStatus = async (
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const [demoMode, demoTeamCount, demoUserCount, demoTeams] =
      await Promise.all([
        isDemoMode(),
        prisma.team.count({ where: { isDemo: true } }),
        prisma.user.count({ where: { isDemo: true } }),
        prisma.team.findMany({
          where: { isDemo: true },
          select: { id: true },
        }),
      ]);

    const demoTeamIds = demoTeams.map((t) => t.id);
    const demoAssessmentCount =
      demoTeamIds.length === 0
        ? 0
        : await prisma.assessment.count({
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
  } catch (err) {
    next(err);
  }
};

export const updateDemoStatus = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { demoMode } = req.body;
    if (typeof demoMode !== "boolean") {
      res
        .status(400)
        .json({ message: "Field demoMode harus berupa boolean." });
      return;
    }

    await prisma.appSetting.upsert({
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
  } catch (err) {
    next(err);
  }
};

export const seedDemo = async (
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const result = await prisma.$transaction(async (tx) => {
      // Dosen demo (untuk testing cepat; dosen real tetap bisa dipakai)
      const lecturer = await tx.user.upsert({
        where: { id: DEMO_LECTURER_ID },
        update: {
          name: DEMO_LECTURER_NAME,
          role: "LECTURER",
          isDemo: true,
        },
        create: {
          id: DEMO_LECTURER_ID,
          name: DEMO_LECTURER_NAME,
          role: "LECTURER",
          isDemo: true,
        },
      });

      // Tim demo: tanpa submission => eligible oleh rule kiosk existing.
      // Upsert by unique teamName; keep boothNumber stable.
      const existingByName = await tx.team.findUnique({
        where: { teamName: DEMO_TEAM_NAME },
      });

      let team;
      if (existingByName) {
        team = await tx.team.update({
          where: { id: existingByName.id },
          data: {
            boothNumber: DEMO_BOOTH,
            isDemo: true,
          },
        });
      } else {
        // Ensure booth number not taken by a real team.
        const boothTaken = await tx.team.findUnique({
          where: { boothNumber: DEMO_BOOTH },
        });
        if (boothTaken && !boothTaken.isDemo) {
          throw new Error(
            `Nomor stand ${DEMO_BOOTH} sudah dipakai tim real. Ubah DEMO_BOOTH di backend.`,
          );
        }
        const password = await bcrypt.hash("demo123", 10);
        team = await tx.team.create({
          data: {
            teamName: DEMO_TEAM_NAME,
            boothNumber: DEMO_BOOTH,
            password,
            isDemo: true,
          },
        });
      }

      // Aktifkan mode demo agar tim real langsung tersembunyi dari kiosk.
      await tx.appSetting.upsert({
        where: { key: DEMO_MODE_KEY },
        update: { value: "true" },
        create: { key: DEMO_MODE_KEY, value: "true" },
      });

      return { team, lecturer };
    });

    res.status(201).json({
      message:
        "Data demo berhasil dibuat. Mode demo aktif, kiosk hanya menampilkan tim demo.",
      demoMode: true,
      team: {
        id: result.team.id,
        teamName: result.team.teamName,
        boothNumber: result.team.boothNumber,
      },
      lecturer: {
        id: result.lecturer.id,
        name: result.lecturer.name,
      },
    });
  } catch (err) {
    next(err);
  }
};

export const resetDemo = async (
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const counts = await prisma.$transaction(async (tx) => {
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
          ...(demoTeamIds.length > 0
            ? [{ teamId: { in: demoTeamIds } }]
            : []),
          ...(demoUserIds.length > 0
            ? [{ voterId: { in: demoUserIds } }]
            : []),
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
      message:
        "Data demo berhasil dihapus. Mode demo dimatikan, kiosk kembali menampilkan tim real.",
      demoMode: false,
      ...counts,
    });
  } catch (err) {
    next(err);
  }
};
