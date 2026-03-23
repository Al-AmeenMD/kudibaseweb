import { z } from "zod";

const logoSchema = z
  .string()
  .refine((value) => value.startsWith("data:image/"), {
    message: "Invalid logo file"
  });

export const businessProfileSchema = z.object({
  businessName: z.string().min(2),
  ownerName: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().email().optional(),
  address: z.string().optional(),
  bankName: z.string().optional(),
  accountName: z.string().optional(),
  accountNumber: z.string().optional(),
  logoUrl: logoSchema.optional(),
  reminderMessage: z.string().max(500).optional()
});
