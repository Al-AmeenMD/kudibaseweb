import Dexie from "dexie";

export const db = new Dexie("kudibase");

db.version(1).stores({
  products: "id,sku,name",
  sales: "id,createdAt,receiptNumber,source",
  debts: "id,createdAt,status",
  businessProfile: "id",
  syncQueue: "++id,createdAt,method,url"
});

export async function upsertProducts(items) {
  if (!Array.isArray(items)) return;
  await db.products.bulkPut(items);
}

export async function getProducts() {
  return db.products.toArray();
}

export async function upsertSales(items) {
  if (!Array.isArray(items)) return;
  await db.sales.bulkPut(items);
}

export async function addLocalSale(sale) {
  await db.sales.put(sale);
}

export async function removeLocalSale(id) {
  await db.sales.delete(id);
}

export async function getSale(id) {
  return db.sales.get(id);
}

export async function getSales() {
  return db.sales.orderBy("createdAt").reverse().toArray();
}

export async function upsertDebts(items) {
  if (!Array.isArray(items)) return;
  await db.debts.bulkPut(items);
}

export async function getDebts() {
  return db.debts.orderBy("createdAt").reverse().toArray();
}

export async function getDebt(id) {
  return db.debts.get(id);
}

export async function setBusinessProfile(profile) {
  if (!profile) return;
  const id = profile.id || "default";
  await db.businessProfile.put({ ...profile, id });
}

export async function getBusinessProfile() {
  return db.businessProfile.get("default");
}

export async function updateProductStock(id, quantityInStock) {
  const product = await db.products.get(id);
  if (!product) return;
  await db.products.put({ ...product, quantityInStock });
}

export async function enqueueRequest(entry) {
  return db.syncQueue.add({ ...entry, createdAt: Date.now() });
}

export async function getQueue() {
  return db.syncQueue.orderBy("createdAt").toArray();
}

export async function removeQueue(id) {
  return db.syncQueue.delete(id);
}
