import { z } from "zod";

export const debtCreateSchema = z.object({
  customerName: z.string().min(2),
  phone: z.string().min(5).optional(),
  amountTotal: z.number().positive(),
  amountPaid: z.number().nonnegative().optional()
});

export const debtPaymentSchema = z.object({
  amount: z.number().positive(),
  note: z.string().optional()
});

export const debtListSchema = z.object({
  status: z.enum(["OPEN", "PARTIAL", "PAID"]).optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional()
});
