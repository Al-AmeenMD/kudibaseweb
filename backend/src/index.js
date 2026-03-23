import express from "express";
import cors from "cors";
import authRoutes from "./routes/auth.js";
import { errorHandler } from "./middleware/error.js";
import productRoutes from "./routes/products.js";
import stockMovementRoutes from "./routes/stock-movements.js";
import salesRoutes from "./routes/sales.js";
import debtRoutes from "./routes/debts.js";
import businessProfileRoutes from "./routes/business-profile.js";
import reportRoutes from "./routes/reports.js";
import reportAdvancedRoutes from "./routes/reports-advanced.js";

const app = express();
const port = process.env.PORT || 4000;

app.set("etag", false);

app.use(
  cors({
    origin: process.env.CORS_ORIGIN || "http://localhost:5173",
    credentials: true
  })
);
app.use("/api", (_req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
app.use(express.json({ limit: "5mb" }));
app.use(express.urlencoded({ extended: true, limit: "5mb" }));

app.get("/health", (_req, res) => {
  res.status(200).send("OK");
});

app.use("/api/auth", authRoutes);
app.use("/api/products", productRoutes);
app.use("/api/stock-movements", stockMovementRoutes);
app.use("/api/sales", salesRoutes);
app.use("/api/debts", debtRoutes);
app.use("/api/business-profile", businessProfileRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/reports", reportAdvancedRoutes);
app.use(errorHandler);

app.listen(port, () => {
  console.log(`KudiBase backend listening on ${port}`);
});
