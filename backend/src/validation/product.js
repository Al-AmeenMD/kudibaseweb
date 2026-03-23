import { z } from "zod";

export const productCreateSchema = z.object({
  name: z.string().min(2),
  sku: z.string().min(2),
  price: z.number().nonnegative(),
  quantityInStock: z.number().int().nonnegative(),
  lowStockThreshold: z.number().int().nonnegative()
});

export const productUpdateSchema = z.object({
  name: z.string().min(2).optional(),
  sku: z.string().min(2).optional(),
  price: z.number().nonnegative().optional(),
  quantityInStock: z.number().int().nonnegative().optional(),
  lowStockThreshold: z.number().int().nonnegative().optional()
});
