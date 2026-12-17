import { Request, Response } from "express";
import { prisma } from "../config/database";
import bcrypt from "bcryptjs";
import multer from "multer";
import * as XLSX from "xlsx";

// Tim eligible = tim tanpa submission (manual/legacy) atau submission APPROVED.
// PENDING & REJECTED tidak masuk statistik, chart, rekap, maupun kiosk.
// Tim demo (isDemo) dikecualikan agar data testing tidak mencemari rekap real.
const getEligibleTeamIds = async (): Promise<string[]> => {
  const rows = await prisma.team.findMany({
    where: {
      isDemo: false,
      OR: [
        { submission: null },
        { submission: { is: { status: "APPROVED" } } },
      ],
    },
    select: { id: true },
  });
  return rows.map((r) => r.id);
};

// Nomor stand unik, jadi comparator ini selalu menghasilkan urutan tegas.
const compareBooth = (a: string, b: string): number => {
  const na = Number(a);
  const nb = Number(b);
  if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) return na - nb;
  return a.localeCompare(b);
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/v1/admin/stats
// ─────────────────────────────────────────────────────────────────────────────
export const getStats = async (_req: Request, res: Response) => {
  const eligibleTeamIds = await getEligibleTeamIds();
  const teamFilter = { teamId: { in: eligibleTeamIds } };

  const totalTeams = eligibleTeamIds.length;
  const totalVoters = await prisma.assessment.count({
    where: { isVoteOnly: true, ...teamFilter },
  });
  const totalScores = await prisma.assessment.count({
    where: { isVoteOnly: false, ...teamFilter },
  });
  const uniqueLecturers = await prisma.assessment.groupBy({
    by: ["voterId"],
    where: { isVoteOnly: false, ...teamFilter },
  });
  const totalAssessors = uniqueLecturers.length;
  const avgResult = await prisma.assessment.aggregate({
    where: { isVoteOnly: false, ...teamFilter },
    _avg: { totalScore: true },
  });
  const avgScoreAll = parseFloat((avgResult._avg.totalScore ?? 0).toFixed(1));
  res.json({
    totalTeams,
    totalVoters,
    totalAssessors,
    totalScores,
    avgScoreAll,
  });
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/v1/admin/recap
// ─────────────────────────────────────────────────────────────────────────────
export const getRecap = async (_req: Request, res: Response) => {
  const teams = await prisma.team.findMany({
    where: {
      isDemo: false,
      OR: [
        { submission: null },
        { submission: { is: { status: "APPROVED" } } },
      ],
    },
    orderBy: { boothNumber: "asc" },
    select: {
      id: true,
      teamName: true,
      boothNumber: true,
      submission: { select: { status: true } },
    },
  });

  const teamIds = teams.map((team) => team.id);
  const assessments =
    teamIds.length === 0
      ? []
      : await prisma.assessment.findMany({
          where: { teamId: { in: teamIds } },
          select: {
            teamId: true,
            voterId: true,
            category: true,
            totalScore: true,
            isVoteOnly: true,
          },
        });

  type Agg = {
    votesPoster: number;
    votesProduct: number;
    posterScores: number[];
    productScores: number[];
    assessors: Set<string>;
  };

  const byTeam = new Map<string, Agg>();
  for (const team of teams) {
    byTeam.set(team.id, {
      votesPoster: 0,
      votesProduct: 0,
      posterScores: [],
      productScores: [],
      assessors: new Set<string>(),
    });
  }

  for (const assessment of assessments) {
    const agg = byTeam.get(assessment.teamId);
    if (!agg) continue;

    if (assessment.isVoteOnly) {
      if (assessment.category === "POSTER") agg.votesPoster += 1;
      if (assessment.category === "PRODUCT") agg.votesProduct += 1;
      continue;
    }

    agg.assessors.add(assessment.voterId);
    const score = assessment.totalScore ?? 0;
    if (assessment.category === "POSTER") agg.posterScores.push(score);
    if (assessment.category === "PRODUCT") agg.productScores.push(score);
  }

  const round1 = (value: number) => parseFloat(value.toFixed(1));
  const avg = (arr: number[]) =>
    arr.length === 0
      ? 0
      : round1(arr.reduce((sum, value) => sum + value, 0) / arr.length);

  type RecapRow = {
    teamId: string;
    teamName: string;
    boothNumber: string;
    status: "PENDING" | "APPROVED" | "REJECTED" | null;
    isManual: boolean;
    votesPoster: number;
    votesProduct: number;
    totalVotes: number;
    assessorCount: number;
    avgPoster: number;
    avgProduct: number;
    avgTotalScore: number;
    posterScoreCount: number;
    productScoreCount: number;
    isScored: boolean;
    mainRank: number | null;
    posterVoteRank: number | null;
    productVoteRank: number | null;
    overallVoteRank: number | null;
    isPosterFavorite: boolean;
    isProductFavorite: boolean;
    isOverallFavorite: boolean;
  };

  const rows: RecapRow[] = teams.map((team) => {
    const agg = byTeam.get(team.id)!;
    const avgPoster = avg(agg.posterScores);
    const avgProduct = avg(agg.productScores);

    // Nilai akhir = rata-rata kategori yang benar-benar punya nilai.
    // Nilai 0 yang sah tetap dipakai.
    const scoredAverages: number[] = [];
    if (agg.posterScores.length > 0) scoredAverages.push(avgPoster);
    if (agg.productScores.length > 0) scoredAverages.push(avgProduct);
    const avgTotalScore = avg(scoredAverages);

    return {
      teamId: team.id,
      teamName: team.teamName,
      boothNumber: team.boothNumber,
      status: team.submission?.status ?? null,
      isManual: team.submission === null,
      votesPoster: agg.votesPoster,
      votesProduct: agg.votesProduct,
      totalVotes: agg.votesPoster + agg.votesProduct,
      assessorCount: agg.assessors.size,
      avgPoster,
      avgProduct,
      avgTotalScore,
      posterScoreCount: agg.posterScores.length,
      productScoreCount: agg.productScores.length,
      isScored: agg.assessors.size > 0,
      mainRank: null,
      posterVoteRank: null,
      productVoteRank: null,
      overallVoteRank: null,
      isPosterFavorite: false,
      isProductFavorite: false,
      isOverallFavorite: false,
    };
  });

  // Rank juara dosen. Hanya tim yang sudah dinilai yang dapat rank.
  // Tie-break: Nilai Akhir -> Poster -> Product -> Total Vote -> Nomor Stand.
  rows
    .filter((row) => row.isScored)
    .sort(
      (a, b) =>
        b.avgTotalScore - a.avgTotalScore ||
        b.avgPoster - a.avgPoster ||
        b.avgProduct - a.avgProduct ||
        b.totalVotes - a.totalVotes ||
        compareBooth(a.boothNumber, b.boothNumber),
    )
    .forEach((row, index) => {
      row.mainRank = index + 1;
    });

  // Rank favorit. Hanya tim dengan vote > 0 di kategori terkait yang dapat rank.
  type VoteKind = "poster" | "product" | "overall";
  const assignVoteRanks = (kind: VoteKind) => {
    const getPrimary = (row: RecapRow) => {
      if (kind === "poster") return row.votesPoster;
      if (kind === "product") return row.votesProduct;
      return row.totalVotes;
    };

    rows
      .filter((row) => getPrimary(row) > 0)
      .sort((a, b) => {
        const primary = getPrimary(b) - getPrimary(a);
        if (primary !== 0) return primary;

        // Tie-break favorit: vote kategori lain -> nilai akhir -> nomor stand.
        if (kind === "poster") {
          const other = b.votesProduct - a.votesProduct;
          if (other !== 0) return other;
        } else if (kind === "product") {
          const other = b.votesPoster - a.votesPoster;
          if (other !== 0) return other;
        } else {
          const poster = b.votesPoster - a.votesPoster;
          if (poster !== 0) return poster;
        }

        return (
          b.avgTotalScore - a.avgTotalScore ||
          compareBooth(a.boothNumber, b.boothNumber)
        );
      })
      .forEach((row, index) => {
        const rank = index + 1;
        if (kind === "poster") {
          row.posterVoteRank = rank;
          row.isPosterFavorite = rank === 1;
        } else if (kind === "product") {
          row.productVoteRank = rank;
          row.isProductFavorite = rank === 1;
        } else {
          row.overallVoteRank = rank;
          row.isOverallFavorite = rank === 1;
        }
      });
  };

  assignVoteRanks("poster");
  assignVoteRanks("product");
  assignVoteRanks("overall");

  // Default order: rank dosen naik, tim belum dinilai di bawah.
  rows.sort((a, b) => {
    const aRank = a.mainRank ?? Number.POSITIVE_INFINITY;
    const bRank = b.mainRank ?? Number.POSITIVE_INFINITY;
    if (aRank !== bRank) return aRank - bRank;
    return compareBooth(a.boothNumber, b.boothNumber);
  });

  res.json(rows);
};

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/v1/admin/scores/bar
// Data untuk bar chart - nilai rata-rata & vote per tim
// ─────────────────────────────────────────────────────────────────────────────
export const getBarScores = async (_req: Request, res: Response) => {
  const eligibleTeamIds = await getEligibleTeamIds();
  const teams = await prisma.team.findMany({
    where: { id: { in: eligibleTeamIds } },
    orderBy: { boothNumber: "asc" },
  });

  const result = await Promise.all(
    teams.map(async (team) => {
      const votes = await prisma.assessment.count({
        where: { teamId: team.id, isVoteOnly: true },
      });

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const dosenAssessments = await (prisma.assessment as any).findMany({
        where: { teamId: team.id, isVoteOnly: false },
        select: { totalScore: true },
      });

      const scores = dosenAssessments.map(
        (a: { totalScore: number }) => a.totalScore ?? 0,
      );
      const avgScore =
        scores.length === 0
          ? 0
          : parseFloat(
              (
                scores.reduce((s: number, v: number) => s + v, 0) /
                scores.length
              ).toFixed(1),
            );

      return {
        name: team.boothNumber,
        score: avgScore,
        votes,
      };
    }),
  );

  res.json(result);
};

// ─────────────────────────────────────────────────────────────────────────────
// TEAMS CRUD
// ─────────────────────────────────────────────────────────────────────────────

// GET /api/v1/admin/teams
export const getTeams = async (_req: Request, res: Response) => {
  const teams = await prisma.team.findMany({
    orderBy: { boothNumber: "asc" },
    select: {
      id: true,
      teamName: true,
      boothNumber: true,
      createdAt: true,
      _count: { select: { assessments: true } },
      submission: { select: { id: true, status: true } },
    },
  });
  res.json(teams);
};

// POST /api/v1/admin/teams
export const createTeam = async (req: Request, res: Response) => {
  const { teamName, boothNumber, password } = req.body;
  if (!teamName || !boothNumber || !password) {
    res
      .status(400)
      .json({ message: "teamName, boothNumber, dan password wajib diisi." });
    return;
  }
  // Cek duplikat sebelum insert
  const existing = await prisma.team.findFirst({
    where: { OR: [{ boothNumber }, { teamName }] },
  });
  if (existing) {
    const field =
      existing.boothNumber === boothNumber ? "Nomor stand" : "Nama tim";
    res.status(409).json({
      message: `${field} "${existing.boothNumber === boothNumber ? boothNumber : teamName}" sudah digunakan.`,
    });
    return;
  }
  const hashed = await bcrypt.hash(password, 10);
  const team = await prisma.team.create({
    data: { teamName, boothNumber, password: hashed },
    select: {
      id: true,
      teamName: true,
      boothNumber: true,
      createdAt: true,
      _count: { select: { assessments: true } },
    },
  });
  res.status(201).json(team);
};

// PUT /api/v1/admin/teams/:id
export const updateTeam = async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const { teamName, boothNumber, password } = req.body;

  const cleanTeamName =
    typeof teamName === "string" ? teamName.trim() : undefined;
  const cleanBoothNumber =
    typeof boothNumber === "string" ? boothNumber.trim() : undefined;

  const data: Record<string, unknown> = {};
  if (cleanTeamName) data.teamName = cleanTeamName;
  if (cleanBoothNumber) data.boothNumber = cleanBoothNumber;
  if (password) data.password = await bcrypt.hash(password, 10);
  if (Object.keys(data).length === 0) {
    res.status(400).json({ message: "Tidak ada field yang diubah." });
    return;
  }

  // Validasi duplikat sebelum update supaya pesannya jelas.
  if (cleanBoothNumber) {
    const existingBooth = await prisma.team.findFirst({
      where: { boothNumber: cleanBoothNumber, id: { not: id } },
      select: { id: true },
    });
    if (existingBooth) {
      res.status(409).json({
        message: `Nomor stand "${cleanBoothNumber}" sudah digunakan.`,
      });
      return;
    }
  }
  if (cleanTeamName) {
    const existingName = await prisma.team.findFirst({
      where: { teamName: cleanTeamName, id: { not: id } },
      select: { id: true },
    });
    if (existingName) {
      res.status(409).json({
        message: `Nama tim "${cleanTeamName}" sudah digunakan.`,
      });
      return;
    }
  }

  try {
    const team = await prisma.team.update({
      where: { id },
      data,
      select: {
        id: true,
        teamName: true,
        boothNumber: true,
        createdAt: true,
        _count: { select: { assessments: true } },
      },
    });
    res.json(team);
  } catch (error) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if ((error as any)?.code === "P2002") {
      res.status(409).json({
        message: "Nama tim atau nomor stand sudah digunakan.",
      });
      return;
    }
    console.error("[admin/teams/:id] ERROR:", error);
    res.status(500).json({ message: "Gagal memperbarui tim." });
  }
};

// DELETE /api/v1/admin/teams/:id
export const deleteTeam = async (req: Request, res: Response) => {
  const id = req.params.id as string;
  // assessments akan ikut terhapus (onDelete: Cascade di schema)
  await prisma.team.delete({ where: { id } });
  res.json({ message: "Tim berhasil dihapus." });
};

// ─────────────────────────────────────────────────────────────────────────────
// USERS CRUD (Student & Lecturer)
// ─────────────────────────────────────────────────────────────────────────────

// GET /api/v1/admin/users
export const getUsers = async (_req: Request, res: Response) => {
  const users = await prisma.user.findMany({
    where: { role: { in: ["STUDENT", "LECTURER"] } },
    orderBy: [{ role: "asc" }, { id: "asc" }],
    select: {
      id: true,
      name: true,
      role: true,
      createdAt: true,
      _count: { select: { assessments: true } },
    },
  });
  res.json(users);
};

// POST /api/v1/admin/users
export const createUser = async (req: Request, res: Response) => {
  const { id, name, role, password } = req.body;
  if (!id || !name || !role) {
    res.status(400).json({ message: "id, name, dan role wajib diisi." });
    return;
  }
  if (!["STUDENT", "LECTURER"].includes(role)) {
    res.status(400).json({ message: "Role harus STUDENT atau LECTURER." });
    return;
  }
  const existing = await prisma.user.findUnique({ where: { id } });
  if (existing) {
    res.status(409).json({ message: `ID ${id} sudah terdaftar.` });
    return;
  }
  const hashed = password ? await bcrypt.hash(password, 10) : null;
  const user = await prisma.user.create({
    data: { id, name, role, password: hashed },
    select: {
      id: true,
      name: true,
      role: true,
      createdAt: true,
      _count: { select: { assessments: true } },
    },
  });
  res.status(201).json(user);
};

// PUT /api/v1/admin/users/:id
export const updateUser = async (req: Request, res: Response) => {
  const id = req.params.id as string;
  const { name, password } = req.body;
  const data: Record<string, unknown> = {};
  if (name) data.name = name;
  if (password) data.password = await bcrypt.hash(password, 10);
  if (Object.keys(data).length === 0) {
    res.status(400).json({ message: "Tidak ada field yang diubah." });
    return;
  }
  const user = await prisma.user.update({
    where: { id },
    data,
    select: {
      id: true,
      name: true,
      role: true,
      createdAt: true,
      _count: { select: { assessments: true } },
    },
  });
  res.json(user);
};

// DELETE /api/v1/admin/users/:id
export const deleteUser = async (req: Request, res: Response) => {
  const id = req.params.id as string;
  await prisma.user.delete({ where: { id } });
  res.json({ message: "User berhasil dihapus." });
};

// POST /api/v1/admin/users/import
// Body: multipart/form-data dengan file CSV/Excel dan type=mahasiswa|dosen
// Return: { imported, skipped, errors }
export const importUsers = async (req: Request, res: Response) => {
  try {
    const file = req.file
    const type = req.body.type as string

    if (!file) {
      res.status(400).json({ message: "File tidak ditemukan." })
      return
    }

    if (!type || !['mahasiswa', 'dosen'].includes(type)) {
      res.status(400).json({ message: "Type harus 'mahasiswa' atau 'dosen'." })
      return
    }

    // Parse file
    let raw: unknown[][]
    try {
      const workbook = XLSX.read(file.buffer, { type: 'buffer' })
      const worksheet = workbook.Sheets[workbook.SheetNames[0]]
      raw = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
        header: 1,
        defval: '',
      })
    } catch (err) {
      res.status(400).json({ message: `Gagal membaca file: ${(err as Error).message}` })
      return
    }

    if (raw.length === 0) {
      res.status(400).json({ message: "File kosong." })
      return
    }

    const headers = (raw[0] as unknown[]).map((h) =>
      String(h ?? '').trim().replace(/^\uFEFF/, ''),
    )
    const expectedHeaders = type === 'dosen'
      ? ['DOSEN', 'KODE', 'NIK/NIP', 'NIDN', 'EMAIL']
      : ['No.', 'Nama', 'NIM']
    const missingHeaders = expectedHeaders.filter((h) => !headers.includes(h))
    if (missingHeaders.length > 0) {
      res.status(400).json({
        message: `Header tidak sesuai untuk ${type === 'dosen' ? 'Dosen' : 'Mahasiswa'}. ` +
          `Ditemukan: [${headers.join(', ')}]. Diperlukan: [${expectedHeaders.join(', ')}].`,
      })
      return
    }

    const objectData = raw.slice(1).map((row) => {
      const cells = row as unknown[]
      const obj: Record<string, string> = {}
      headers.forEach((header, index) => {
        const cell = cells[index]
        obj[header] = cell === undefined || cell === null ? '' : String(cell).trim()
      })
      return obj
    })

    if (objectData.length === 0) {
      res.status(400).json({ message: "File tidak memiliki baris data." })
      return
    }

    // Ambil user existing dari DB
    const existing = await prisma.user.findMany({
      where: { role: { in: ['STUDENT', 'LECTURER'] } },
      select: { id: true, name: true },
    })
    const seenIds = new Set(existing.map((u) => String(u.id).trim().toLowerCase()))

    const skipped: Array<{ id: string; name: string; reason: string }> = []
    const errors: Array<{ row: number; message: string }> = []
    let imported = 0

    for (const [index, row] of objectData.entries()) {
      let user: { id: string; name: string; role: 'STUDENT' | 'LECTURER' } | null = null

      if (type === 'mahasiswa') {
        const id = (row['NIM'] ?? '').trim()
        const name = (row['Nama'] ?? '').trim()
        if (!id || !name) {
          errors.push({
            row: index + 2,
            message: "NIM dan Nama wajib diisi.",
          })
          continue
        }
        user = { id, name, role: 'STUDENT' }
      } else {
        const id = ((row['NIDN'] ?? '').trim() || (row['NIK/NIP'] ?? '').trim())
        const name = (row['DOSEN'] ?? '').trim()
        if (!id || !name) {
          errors.push({
            row: index + 2,
            message: "NIDN (atau NIK/NIP) dan Nama DOSEN wajib diisi.",
          })
          continue
        }
        user = { id, name, role: 'LECTURER' }
      }

      const key = user.id.toLowerCase()
      if (seenIds.has(key)) {
        skipped.push({ id: user.id, name: user.name, reason: 'sudah terdaftar' })
        continue
      }

      seenIds.add(key)

      try {
        await prisma.user.create({
          data: { id: user.id, name: user.name, role: user.role },
        })
        imported += 1
      } catch (err) {
        const msg = (err as { code?: string })?.code === 'P2002'
          ? `ID ${user.id} sudah ada (race condition).`
          : 'Gagal menyimpan data.'
        errors.push({ row: index + 2, message: msg })
      }
    }

    res.json({ imported, skipped, errors })
  } catch (err) {
    console.error('[admin/users/import] ERROR:', err)
    res.status(500).json({ message: "Gagal mengimport data." })
  }
};