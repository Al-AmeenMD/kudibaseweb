import { PrismaClient } from "@prisma/client";
import { createClient } from "@supabase/supabase-js";

const prisma = new PrismaClient();

const supabaseAdmin = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  { auth: { autoRefreshToken: false, persistSession: false } }
);

async function main() {
  console.log("Fetching users from Supabase Auth...");
  const { data: authUsers, error } = await supabaseAdmin.auth.admin.listUsers();
  
  if (error) {
    throw new Error(`Failed to list Supabase users: ${error.message}`);
  }

  console.log(`Found ${authUsers.users.length} users in Supabase Auth.`);

  for (const authUser of authUsers.users) {
    const email = authUser.email;
    
    // Check if user already exists in PostgreSQL
    const existing = await prisma.user.findUnique({
      where: { email }
    });

    if (existing) {
      if (existing.supabaseUid !== authUser.id) {
        console.log(`Updating UID for existing user: ${email}`);
        await prisma.user.update({
          where: { email },
          data: { supabaseUid: authUser.id }
        });
      }
      continue;
    }

    const name = email.split("@")[0];
    const role = email.includes("admin") || email.includes("muhammad") ? "ADMIN" : "STAFF";

    console.log(`Importing user into Postgres: ${email} (Role: ${role})`);
    
    const dbUser = await prisma.user.create({
      data: {
        name,
        email,
        supabaseUid: authUser.id,
        role,
        isActive: true
      }
    });

    if (role === "ADMIN") {
      const existingProfile = await prisma.businessProfile.findUnique({
        where: { userId: dbUser.id }
      });
      if (!existingProfile) {
        await prisma.businessProfile.create({
          data: {
            userId: dbUser.id,
            businessName: "KudiBase Store",
            ownerName: name,
            phone: "+234800000000"
          }
        });
      }
    }
  }

  console.log("Sync complete!");
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (err) => {
    console.error(err);
    await prisma.$disconnect();
    process.exit(1);
  });
