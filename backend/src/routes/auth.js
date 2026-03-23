import { Router } from "express";
import { prisma } from "../db.js";
import { supabaseAdmin } from "../lib/supabase.js";
import { auth } from "../middleware/auth.js";
import {
  adminCreateUserSchema,
  adminResetSchema,
  adminUserUpdateSchema,
  loginSchema,
  registerSchema
} from "../validation/auth.js";

const router = Router();

// Check if initial setup is needed (no users exist yet)
router.get("/setup-status", async (_req, res, next) => {
  try {
    const userCount = await prisma.user.count();
    return res.json({ needsSetup: userCount === 0 });
  } catch (error) {
    return next(error);
  }
});

router.post("/register", async (req, res, next) => {
  try {
    // Registration is only available during initial setup
    const userCount = await prisma.user.count();
    if (userCount > 0) {
      return res.status(403).json({
        message: "Registration is closed. Contact your admin to create an account."
      });
    }

    const data = registerSchema.parse(req.body);

    // Create user in Supabase Auth
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true
    });

    if (authError) {
      return res.status(400).json({ message: authError.message });
    }

    const role = "ADMIN";

    // Create matching Prisma user
    const user = await prisma.user.create({
      data: {
        name: data.name,
        email: data.email,
        supabaseUid: authData.user.id,
        role
      }
    });

    // Sign in to get a session token
    const { data: signInData, error: signInError } = await supabaseAdmin.auth.signInWithPassword({
      email: data.email,
      password: data.password
    });

    if (signInError) {
      return res.status(500).json({ message: "Account created but auto-login failed. Please sign in." });
    }

    return res.status(201).json({
      session: signInData.session,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    if (error?.name === "ZodError") {
      return res.status(400).json({ message: "Invalid input" });
    }
    return next(error);
  }
});

router.post("/login", async (req, res, next) => {
  try {
    const data = loginSchema.parse(req.body);

    // Authenticate via Supabase
    const { data: authData, error: authError } = await supabaseAdmin.auth.signInWithPassword({
      email: data.email,
      password: data.password
    });

    if (authError) {
      return res.status(401).json({ message: "Invalid credentials" });
    }

    // Look up Prisma user
    const user = await prisma.user.findUnique({
      where: { supabaseUid: authData.user.id }
    });

    if (!user) {
      return res.status(401).json({ message: "User account not found" });
    }
    if (user.isActive === false) {
      return res.status(403).json({ message: "Account disabled" });
    }

    return res.json({
      session: authData.session,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  } catch (error) {
    if (error?.name === "ZodError") {
      return res.status(400).json({ message: "Invalid input" });
    }
    return next(error);
  }
});

router.get("/me", auth, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: { id: true, name: true, email: true, role: true, isActive: true }
    });

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    if (user.isActive === false) {
      return res.status(403).json({ message: "Account disabled" });
    }

    return res.json({ user });
  } catch (error) {
    return next(error);
  }
});

router.patch("/deactivate", auth, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: { id: true, isActive: true, supabaseUid: true }
    });

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    if (user.isActive === false) {
      return res.status(400).json({ message: "Account already disabled" });
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { isActive: false }
    });

    // Ban user in Supabase Auth
    await supabaseAdmin.auth.admin.updateUserById(user.supabaseUid, {
      ban_duration: "876600h" // ~100 years
    });

    return res.json({ message: "Account deactivated" });
  } catch (error) {
    return next(error);
  }
});

router.post("/admin-reset-password", auth, async (req, res, next) => {
  try {
    const currentUser = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: { id: true, role: true, isActive: true }
    });
    if (!currentUser || currentUser.isActive === false || currentUser.role !== "ADMIN") {
      return res.status(403).json({ message: "Forbidden" });
    }

    const data = adminResetSchema.parse(req.body);

    const user = await prisma.user.findUnique({
      where: { email: data.email },
      select: { supabaseUid: true }
    });

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    // Reset password in Supabase Auth
    const { error } = await supabaseAdmin.auth.admin.updateUserById(user.supabaseUid, {
      password: data.newPassword
    });

    if (error) {
      return res.status(500).json({ message: "Failed to reset password" });
    }

    return res.json({ message: "Password reset successful" });
  } catch (error) {
    if (error?.name === "ZodError") {
      return res.status(400).json({ message: "Invalid input" });
    }
    return next(error);
  }
});

router.get("/admin/users", auth, async (req, res, next) => {
  try {
    const currentUser = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: { id: true, role: true, isActive: true }
    });
    if (!currentUser || currentUser.isActive === false || currentUser.role !== "ADMIN") {
      return res.status(403).json({ message: "Forbidden" });
    }

    const users = await prisma.user.findMany({
      select: { id: true, name: true, email: true, role: true, createdAt: true, isActive: true },
      orderBy: { createdAt: "desc" }
    });

    return res.json({ count: users.length, users });
  } catch (error) {
    return next(error);
  }
});

router.post("/admin/users", auth, async (req, res, next) => {
  try {
    const currentUser = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: { id: true, role: true, isActive: true }
    });
    if (!currentUser || currentUser.isActive === false || currentUser.role !== "ADMIN") {
      return res.status(403).json({ message: "Forbidden" });
    }

    const data = adminCreateUserSchema.parse(req.body);

    const existing = await prisma.user.findUnique({
      where: { email: data.email }
    });
    if (existing) {
      return res.status(409).json({ message: "Email already in use" });
    }

    // Create user in Supabase Auth
    const { data: authData, error: authError } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.password,
      email_confirm: true
    });

    if (authError) {
      return res.status(400).json({ message: authError.message });
    }

    const user = await prisma.user.create({
      data: {
        name: data.name,
        email: data.email,
        supabaseUid: authData.user.id,
        role: data.role
      },
      select: { id: true, name: true, email: true, role: true, createdAt: true, isActive: true }
    });

    return res.status(201).json({ user });
  } catch (error) {
    if (error?.name === "ZodError") {
      return res.status(400).json({ message: "Invalid input" });
    }
    return next(error);
  }
});

router.patch("/admin/users/:id", auth, async (req, res, next) => {
  try {
    const currentUser = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: { id: true, role: true, isActive: true }
    });
    if (!currentUser || currentUser.isActive === false || currentUser.role !== "ADMIN") {
      return res.status(403).json({ message: "Forbidden" });
    }

    const data = adminUserUpdateSchema.parse(req.body);
    if (data.role === undefined && data.isActive === undefined) {
      return res.status(400).json({ message: "No updates provided" });
    }

    const target = await prisma.user.findUnique({
      where: { id: req.params.id }
    });
    if (!target) {
      return res.status(404).json({ message: "User not found" });
    }
    if (target.id === currentUser.id) {
      return res.status(400).json({ message: "Cannot modify your own access" });
    }

    const demotingAdmin = target.role === "ADMIN" && data.role === "STAFF";
    const deactivatingAdmin = target.role === "ADMIN" && data.isActive === false;
    if (demotingAdmin || deactivatingAdmin) {
      const adminCount = await prisma.user.count({
        where: { role: "ADMIN", isActive: true }
      });
      if (adminCount <= 1) {
        return res.status(400).json({ message: "At least one active admin is required" });
      }
    }

    // If deactivating, ban in Supabase; if reactivating, unban
    if (data.isActive === false) {
      await supabaseAdmin.auth.admin.updateUserById(target.supabaseUid, {
        ban_duration: "876600h"
      });
    } else if (data.isActive === true) {
      await supabaseAdmin.auth.admin.updateUserById(target.supabaseUid, {
        ban_duration: "none"
      });
    }

    const updated = await prisma.user.update({
      where: { id: target.id },
      data: {
        ...(data.role ? { role: data.role } : {}),
        ...(data.isActive !== undefined ? { isActive: data.isActive } : {})
      },
      select: { id: true, name: true, email: true, role: true, createdAt: true, isActive: true }
    });

    return res.json({ user: updated });
  } catch (error) {
    if (error?.name === "ZodError") {
      return res.status(400).json({ message: "Invalid input" });
    }
    return next(error);
  }
});

export default router;
