import { z } from "zod";

export const stockMovementSchema = z.object({
  type: z.enum(["IN", "OUT", "ADJUST"]),
  quantity: z.number().int().nonnegative(),
  note: z.string().optional()
});
