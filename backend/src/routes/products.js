import { Router } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../db.js";
import { auth } from "../middleware/auth.js";
import {
  productCreateSchema,
  productUpdateSchema
} from "../validation/product.js";
import { stockMovementSchema } from "../validation/stockMovement.js";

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
    const { q, page = "1", limit = "20" } = req.query;
    const pageNumber = Math.max(1, Number(page) || 1);
    const take = Math.min(100, Math.max(1, Number(limit) || 20));
    const skip = (pageNumber - 1) * take;

    const where = q
      ? {
        OR: [
          { name: { contains: q, mode: "insensitive" } },
          { sku: { contains: q, mode: "insensitive" } }
        ]
      }
      : undefined;

    const [items, total] = await prisma.$transaction([
      prisma.product.findMany({
        where,
        skip,
        take,
        orderBy: { name: "asc" }
      }),
      prisma.product.count({ where })
    ]);

    return res.json({ items, total, page: pageNumber, limit: take });
  } catch (error) {
    return next(error);
  }
});

router.post("/", async (req, res, next) => {
  try {
    if (!ensureAdmin(req, res)) return;
    const data = productCreateSchema.parse(req.body);

    const product = await prisma.product.create({
      data: {
        ...data,
        price: new Prisma.Decimal(data.price)
      }
    });

    return res.status(201).json({ product });
  } catch (error) {
    if (error?.name === "ZodError") {
      return res.status(400).json({ message: "Invalid product data" });
    }
    if (error?.code === "P2002") {
      return res.status(409).json({ message: "SKU already exists" });
    }
    return next(error);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    const product = await prisma.product.findUnique({
      where: { id: req.params.id }
    });

    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    return res.json({ product });
  } catch (error) {
    return next(error);
  }
});

router.patch("/:id", async (req, res, next) => {
  try {
    if (!ensureAdmin(req, res)) return;
    const data = productUpdateSchema.parse(req.body);

    const updateData = { ...data };
    if (data.price !== undefined) {
      updateData.price = new Prisma.Decimal(data.price);
    }

    const product = await prisma.product.update({
      where: { id: req.params.id },
      data: updateData
    });

    return res.json({ product });
  } catch (error) {
    if (error?.name === "ZodError") {
      return res.status(400).json({ message: "Invalid product data" });
    }
    if (error?.code === "P2025") {
      return res.status(404).json({ message: "Product not found" });
    }
    if (error?.code === "P2002") {
      return res.status(409).json({ message: "SKU already exists" });
    }
    return next(error);
  }
});

router.delete("/:id", async (req, res, next) => {
  try {
    if (!ensureAdmin(req, res)) return;
    await prisma.product.delete({
      where: { id: req.params.id }
    });

    return res.status(204).send();
  } catch (error) {
    if (error?.code === "P2025") {
      return res.status(404).json({ message: "Product not found" });
    }
    if (error?.code === "P2003") {
      return res
        .status(409)
        .json({ message: "Product is referenced by other records" });
    }
    return next(error);
  }
});

router.post("/:id/stock-movements", async (req, res, next) => {
  try {
    if (!ensureAdmin(req, res)) return;
    const data = stockMovementSchema.parse(req.body);

    const product = await prisma.product.findUnique({
      where: { id: req.params.id }
    });

    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    let nextStock = product.quantityInStock;

    if (data.type === "IN") {
      nextStock += data.quantity;
    } else if (data.type === "OUT") {
      if (data.quantity > product.quantityInStock) {
        return res.status(400).json({ message: "Insufficient stock for OUT movement" });
      }
      nextStock -= data.quantity;
    } else if (data.type === "ADJUST") {
      nextStock = data.quantity;
    }

    const stockMovement = await prisma.stockMovement.create({
      data: {
        productId: product.id,
        type: data.type,
        quantity: data.quantity,
        note: data.note
      }
    });

    const updatedProduct = await prisma.product.update({
      where: { id: product.id },
      data: { quantityInStock: nextStock }
    });

    const result = { stockMovement, product: updatedProduct };

    return res.status(201).json(result);
  } catch (error) {
    if (error?.name === "ZodError") {
      return res.status(400).json({ message: "Invalid stock movement data" });
    }
    return next(error);
  }
});

export default router;
