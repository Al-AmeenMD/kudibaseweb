import { supabaseAdmin } from "../lib/supabase.js";
import { prisma } from "../db.js";

// Cache verified tokens for 5 minutes to avoid repeated Supabase API calls
const tokenCache = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000;

function cleanCache() {
  const now = Date.now();
  for (const [key, entry] of tokenCache) {
    if (now - entry.ts > CACHE_TTL_MS) {
      tokenCache.delete(key);
    }
  }
}

// Clean cache every 5 minutes
setInterval(cleanCache, CACHE_TTL_MS);

export async function auth(req, res, next) {
  const header = req.headers.authorization || "";
  const [type, token] = header.split(" ");

  if (type !== "Bearer" || !token) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  try {
    // Check cache first
    const cached = tokenCache.get(token);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      req.user = cached.user;
      return next();
    }

    const { data: { user: supabaseUser }, error } = await supabaseAdmin.auth.getUser(token);

    if (error || !supabaseUser) {
      tokenCache.delete(token);
      return res.status(401).json({ message: "Unauthorized" });
    }

    const dbUser = await prisma.user.findUnique({
      where: { supabaseUid: supabaseUser.id },
      select: { id: true, role: true, isActive: true }
    });

    if (!dbUser || dbUser.isActive === false) {
      return res.status(403).json({ message: "Account disabled or not found" });
    }

    const userData = { userId: dbUser.id, role: dbUser.role, supabaseUid: supabaseUser.id };

    // Cache the result
    tokenCache.set(token, { user: userData, ts: Date.now() });

    req.user = userData;
    return next();
  } catch {
    return res.status(401).json({ message: "Unauthorized" });
  }
}
