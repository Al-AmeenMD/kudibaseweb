import { Router } from "express";
import { prisma } from "../db.js";
import { auth } from "../middleware/auth.js";
import { businessProfileSchema } from "../validation/businessProfile.js";

const router = Router();

router.use(auth);

function ensureAdmin(req, res) {
  if (req.user?.role !== "ADMIN") {
    res.status(403).json({ message: "Admin access required" });
    return false;
  }
  return true;
}

router.get("/", async (req, res, next) => {
  try {
    if (!ensureAdmin(req, res)) return;
    const profile = await prisma.businessProfile.findUnique({
      where: { userId: req.user.userId }
    });

    return res.json({ profile });
  } catch (error) {
    return next(error);
  }
});

router.get("/public", async (req, res, next) => {
  try {
    const profile = await prisma.businessProfile.findFirst({
      where: { user: { role: "ADMIN", isActive: true } }
    });

    return res.json({ profile });
  } catch (error) {
    return next(error);
  }
});

router.put("/", async (req, res, next) => {
  try {
    if (!ensureAdmin(req, res)) return;
    const data = businessProfileSchema.parse(req.body);

    const profile = await prisma.businessProfile.upsert({
      where: { userId: req.user.userId },
      create: { userId: req.user.userId, ...data },
      update: data
    });

    return res.json({ profile });
  } catch (error) {
    if (error?.name === "ZodError") {
      return res.status(400).json({ message: "Invalid business profile data" });
    }
    return next(error);
  }
});

export default router;
