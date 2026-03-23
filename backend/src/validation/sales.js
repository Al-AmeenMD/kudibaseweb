import { z } from "zod";

export const saleCreateSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.number().int().positive()
      })
    )
    .min(1),
  paymentMethod: z.enum(["CASH", "TRANSFER", "POS", "PAY_LATER"]),
  customerName: z.string().min(2).optional(),
  customerPhone: z.string().min(5).optional(),
  amountReceived: z.number().nonnegative().optional(),
  dueDate: z.string().optional()
});

export const saleListSchema = z.object({
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  paymentMethod: z.enum(["CASH", "TRANSFER", "POS", "PAY_LATER"]).optional()
});
