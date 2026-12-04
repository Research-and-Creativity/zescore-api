import { Request, Response, NextFunction } from "express";
import { prisma } from "../config/database";

const KIOSK_KEY = "kiosk_open";

export const isKioskOpen = async (): Promise<boolean> => {
  const setting = await prisma.appSetting.findUnique({
    where: { key: KIOSK_KEY },
  });
  return setting?.value === "true";
};

// GET /api/v1/kiosk/status (Publik)
export const getKioskStatus = async (
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const isOpen = await isKioskOpen();
    res.json({ isOpen });
  } catch (err) {
    next(err);
  }
};

// PATCH /api/v1/admin/kiosk-status (Admin)
export const updateKioskStatus = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const { isOpen } = req.body;
    if (typeof isOpen !== "boolean") {
      res.status(400).json({ message: "Field isOpen harus berupa boolean." });
      return;
    }

    await prisma.appSetting.upsert({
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
  } catch (err) {
    next(err);
  }
};

// Middleware untuk memblokir akses kiosk saat ditutup
export const requireKioskOpen = async (
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  try {
    const open = await isKioskOpen();
    if (!open) {
      res.status(403).json({
        message: "Penilaian expo belum dibuka oleh panitia.",
      });
      return;
    }
    next();
  } catch (err) {
    next(err);
  }
};
