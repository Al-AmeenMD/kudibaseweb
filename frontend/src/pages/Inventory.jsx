import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { useAuthContext } from "../routes/AuthProvider.jsx";
import api from "../lib/api.js";
import { formatMoney } from "../lib/format.js";
import LoadingState from "../components/LoadingState.jsx";
import { getProducts, upsertProducts } from "../lib/offlineDb.js";

const emptyProduct = {
  name: "",
  sku: "",
  price: "0",
  quantityInStock: "0",
  lowStockThreshold: "0"
};

const emptyStock = {
  type: "IN",
  quantity: "",
  note: ""
};

function Modal({ title, open, onClose, children }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4">
      <div className="kb-surface w-full max-w-lg p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-3 py-1 text-sm text-slate-500 hover:bg-slate-100"
          >
            Close
          </button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

export default function Inventory() {
  const queryClient = useQueryClient();
  const { user } = useAuthContext();
  const isAdmin = user?.role === "ADMIN";
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isStockOpen, setIsStockOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [form, setForm] = useState(emptyProduct);
  const [stockForm, setStockForm] = useState(emptyStock);
  const [search, setSearch] = useState("");

  const formatNumberInput = (value) => {
    if (value === "") return "";
    const [intPart, fracPart] = String(value).split(".");
    const intNumber = Number(intPart || 0);
    const formattedInt = Number.isNaN(intNumber)
      ? intPart
      : intNumber.toLocaleString("en-US");
    return fracPart !== undefined ? `${formattedInt}.${fracPart}` : formattedInt;
  };

  const cleanNumberInput = (value) => {
    const cleaned = String(value).replace(/[^\d.]/g, "");
    const parts = cleaned.split(".");
    if (parts.length <= 1) return cleaned;
    return `${parts[0]}.${parts.slice(1).join("")}`;
  };

  const productsQuery = useQuery({
    queryKey: ["products"],
    queryFn: async () => {
      try {
        const response = await api.get("/api/products");
        await upsertProducts(response.data.items || []);
        return response.data.items;
      } catch (error) {
        return getProducts();
      }
    }
  });

  const createProduct = useMutation({
    mutationFn: async (payload) => {
      if (!navigator.onLine) {
        throw new Error("Offline. Please reconnect to add products.");
      }
      const response = await api.post("/api/products", payload);
      return response.data.product;
    },
    onSuccess: () => {
      toast.success("Product added");
      queryClient.invalidateQueries({ queryKey: ["products"] });
      setIsFormOpen(false);
      setEditingProduct(null);
      setForm(emptyProduct);
    },
    onError: (error) => {
      const message =
        error?.response?.data?.message || "Unable to add product.";
      toast.error(message);
    }
  });

  const updateProduct = useMutation({
    mutationFn: async ({ id, payload }) => {
      if (!navigator.onLine) {
        throw new Error("Offline. Please reconnect to update products.");
      }
      const response = await api.patch(`/api/products/${id}`, payload);
      return response.data.product;
    },
    onSuccess: () => {
      toast.success("Product updated");
      queryClient.invalidateQueries({ queryKey: ["products"] });
      setIsFormOpen(false);
      setEditingProduct(null);
      setForm(emptyProduct);
    },
    onError: (error) => {
      const message =
        error?.response?.data?.message || "Unable to update product.";
      toast.error(message);
    }
  });

  const createStockMovement = useMutation({
    mutationFn: async ({ id, payload }) => {
      if (!navigator.onLine) {
        throw new Error("Offline. Please reconnect to update stock.");
      }
      const response = await api.post(
        `/api/products/${id}/stock-movements`,
        payload
      );
      return response.data;
    },
    onSuccess: () => {
      toast.success("Stock updated");
      queryClient.invalidateQueries({ queryKey: ["products"] });
      setIsStockOpen(false);
      setStockForm(emptyStock);
    },
    onError: (error) => {
      const message =
        error?.response?.data?.message || "Unable to update stock.";
      toast.error(message);
    }
  });

  const products = productsQuery.data || [];

  const [availableProducts, outOfStockProducts] = useMemo(() => {
    const available = [];
    const outOfStock = [];
    products.forEach((p) => {
      if (Number(p.quantityInStock || 0) <= 0) {
        outOfStock.push(p);
      } else {
        available.push(p);
      }
    });
    return [available, outOfStock];
  }, [products]);

  const filteredAvailable = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return availableProducts;
    return availableProducts.filter((product) =>
      [product.name, product.sku].some((value) =>
        value?.toLowerCase().includes(term)
      )
    );
  }, [availableProducts, search]);

  const filteredOutOfStock = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return outOfStockProducts;
    return outOfStockProducts.filter((product) =>
      [product.name, product.sku].some((value) =>
        value?.toLowerCase().includes(term)
      )
    );
  }, [outOfStockProducts, search]);

  const inventoryValue = useMemo(() => {
    return products.reduce(
      (sum, product) =>
        sum + product.price * Number(product.quantityInStock || 0),
      0
    );
  }, [products]);

  const lowStockItems = useMemo(() => {
    return products.filter(
      (product) =>
        product.quantityInStock > 0 &&
        product.quantityInStock <= product.lowStockThreshold
    );
  }, [products]);

  const openCreate = () => {
    if (!isAdmin) {
      toast.error("Only admins can add inventory.");
      return;
    }
    setEditingProduct(null);
    setForm(emptyProduct);
    setIsFormOpen(true);
  };

  const openEdit = (product) => {
    if (!isAdmin) {
      toast.error("Only admins can edit products.");
      return;
    }
    setEditingProduct(product);
    setForm({
      name: product.name,
      sku: product.sku,
      price: product.price,
      quantityInStock: product.quantityInStock,
      lowStockThreshold: product.lowStockThreshold
    });
    setIsFormOpen(true);
  };

  const openStock = (product) => {
    if (!isAdmin) {
      toast.error("Only admins can update stock.");
      return;
    }
    setEditingProduct(product);
    setStockForm(emptyStock);
    setIsStockOpen(true);
  };

  const submitProduct = (event) => {
    event.preventDefault();
    const payload = {
      name: form.name.trim(),
      sku: form.sku.trim(),
      price: Number(form.price),
      quantityInStock: Number(form.quantityInStock),
      lowStockThreshold: Number(form.lowStockThreshold)
    };

    if (editingProduct) {
      updateProduct.mutate({ id: editingProduct.id, payload });
    } else {
      createProduct.mutate(payload);
    }
  };

  const submitStock = (event) => {
    event.preventDefault();
    const payload = {
      type: stockForm.type,
      quantity: Number(stockForm.quantity),
      note: stockForm.note?.trim() || undefined
    };

    createStockMovement.mutate({ id: editingProduct.id, payload });
  };

  if (productsQuery.isLoading) {
    return <LoadingState label="Loading inventory..." />;
  }
  if (productsQuery.isError) {
    return (
      <div className="kb-panel p-8 text-sm text-slate-600">
        Unable to load inventory. Please refresh.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="kb-title">Inventory</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track stock levels and manage products.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="kb-button w-full px-4 py-2 text-sm sm:w-auto disabled:opacity-60"
          disabled={!isAdmin}
        >
          Add product
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {isAdmin ? (
          <section className="kb-surface p-6 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-500">
              Inventory Value
            </h2>
            <div className="mt-2 text-3xl font-semibold">
              {formatMoney(inventoryValue)}
            </div>
            <p className="mt-2 text-sm text-slate-500">
              Total value based on current stock.
            </p>
          </section>
        ) : null}

        <section className={`kb-surface p-6 shadow-sm ${isAdmin ? "lg:col-span-2" : "lg:col-span-3"}`}>
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Low Stock</h2>
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-700">
              {lowStockItems.length} items
            </span>
          </div>
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {lowStockItems.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 px-4 py-6 text-sm text-slate-500">
                All products are above the low stock threshold.
              </div>
            ) : (
              lowStockItems.map((product) => (
                <div
                  key={product.id}
                  className="rounded-lg border border-slate-200 px-4 py-3"
                >
                  <div className="text-sm font-semibold">{product.name}</div>
                  <div className="mt-1 text-xs text-slate-500">
                    {product.sku}
                  </div>
                  <div className="mt-3 text-sm">
                    Stock:{" "}
                    <span className="font-semibold">
                      {product.quantityInStock}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      <section className="kb-surface shadow-sm">
        <div className="border-b border-slate-200 px-6 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Available Products</h2>
            <div className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2 sm:w-72">
              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search products or SKU"
                className="w-full bg-transparent text-sm focus:outline-none"
              />
            </div>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="kb-table-head text-left text-xs uppercase tracking-wide">
              <tr>
                <th className="px-6 py-3">Name</th>
                <th className="px-6 py-3">SKU</th>
                <th className="px-6 py-3">Price</th>
                <th className="px-6 py-3">Stock</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredAvailable.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-6 py-8 text-center text-slate-500"
                  >
                    {availableProducts.length === 0
                      ? "No active products in stock."
                      : "No matching active products found."}
                  </td>
                </tr>
              ) : (
                filteredAvailable.map((product) => {
                  const isLow =
                    product.quantityInStock <= product.lowStockThreshold;
                  return (
                    <tr key={product.id} className="hover:bg-emerald-50/40">
                      <td className="px-6 py-4 font-medium text-slate-900">
                        {product.name}
                      </td>
                      <td className="px-6 py-4 text-slate-500">
                        {product.sku}
                      </td>
                      <td className="px-6 py-4">
                        {formatMoney(product.price)}
                      </td>
                      <td className="px-6 py-4">{product.quantityInStock}</td>
                      <td className="px-6 py-4">
                        {isLow ? (
                          <span className="kb-badge-amber px-3 py-1 text-xs">
                            Low stock
                          </span>
                        ) : (
                          <span className="kb-badge-green px-3 py-1 text-xs">
                            Healthy
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-right">
                        {isAdmin ? (
                          <div className="inline-flex gap-2">
                            <button
                              type="button"
                              onClick={() => openEdit(product)}
                              className="kb-button-outline px-3 py-1 text-xs"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => openStock(product)}
                              className="kb-button-outline px-3 py-1 text-xs"
                            >
                              Stock
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Admin only</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="kb-surface shadow-sm">
        <div className="border-b border-slate-200 px-6 py-4 bg-slate-50/50">
          <h2 className="text-lg font-semibold text-rose-700">Finished Products (Out of Stock)</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full text-sm">
            <thead className="kb-table-head text-left text-xs uppercase tracking-wide">
              <tr>
                <th className="px-6 py-3">Name</th>
                <th className="px-6 py-3">SKU</th>
                <th className="px-6 py-3">Price</th>
                <th className="px-6 py-3">Stock</th>
                <th className="px-6 py-3">Status</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredOutOfStock.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-6 py-8 text-center text-slate-500"
                  >
                    No out-of-stock products.
                  </td>
                </tr>
              ) : (
                filteredOutOfStock.map((product) => {
                  return (
                    <tr key={product.id} className="hover:bg-rose-50/20">
                      <td className="px-6 py-4 font-medium text-slate-900">
                        {product.name}
                      </td>
                      <td className="px-6 py-4 text-slate-500">
                        {product.sku}
                      </td>
                      <td className="px-6 py-4">
                        {formatMoney(product.price)}
                      </td>
                      <td className="px-6 py-4 text-rose-600 font-semibold">{product.quantityInStock}</td>
                      <td className="px-6 py-4">
                        <span className="kb-badge-rose px-3 py-1 text-xs">
                          Out of stock
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        {isAdmin ? (
                          <div className="inline-flex gap-2">
                            <button
                              type="button"
                              onClick={() => openEdit(product)}
                              className="kb-button-outline px-3 py-1 text-xs"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => openStock(product)}
                              className="kb-button-outline px-3 py-1 text-xs"
                            >
                              Restock
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Admin only</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      <Modal
        title={editingProduct ? "Edit product" : "Add product"}
        open={isFormOpen}
        onClose={() => setIsFormOpen(false)}
      >
        <form onSubmit={submitProduct} className="space-y-4">
          <div>
            <label className="kb-label">Name</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, name: event.target.value }))
              }
              className="kb-input mt-2"
            />
          </div>
          <div>
            <label className="kb-label">SKU</label>
            <input
              type="text"
              required
              value={form.sku}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, sku: event.target.value }))
              }
              className="kb-input mt-2"
            />
          </div>
          <div className="flex flex-wrap gap-4">
            <div className="min-w-[140px] flex-1">
              <label className="kb-label">Price</label>
              <input
                type="text"
                inputMode="decimal"
                required
                value={formatNumberInput(form.price)}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    price: cleanNumberInput(event.target.value)
                  }))
                }
                onFocus={(event) => {
                  if (String(form.price).replace(/[, ]/g, "") === "0") {
                    event.target.select();
                  }
                }}
                className="kb-input mt-2"
              />
            </div>
            <div className="min-w-[140px] flex-1">
              <label className="kb-label">Stock</label>
              <input
                type="number"
                min="0"
                required
                value={form.quantityInStock}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    quantityInStock: event.target.value
                  }))
                }
                onFocus={(event) => {
                  if (String(form.quantityInStock) === "0") {
                    event.target.select();
                  }
                }}
                className="kb-input mt-2"
              />
            </div>
            <div className="min-w-[140px] flex-1">
              <label className="kb-label">Low stock</label>
              <input
                type="number"
                min="0"
                required
                value={form.lowStockThreshold}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    lowStockThreshold: event.target.value
                  }))
                }
                onFocus={(event) => {
                  if (String(form.lowStockThreshold) === "0") {
                    event.target.select();
                  }
                }}
                className="kb-input mt-2"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={createProduct.isPending || updateProduct.isPending}
            className="kb-button w-full px-4 py-2 text-sm disabled:opacity-60"
          >
            {editingProduct ? "Save changes" : "Add product"}
          </button>
        </form>
      </Modal>

      <Modal
        title="Adjust stock"
        open={isStockOpen}
        onClose={() => setIsStockOpen(false)}
      >
        <div className="mb-4 text-sm text-slate-600">
          {editingProduct?.name}
        </div>
        <form onSubmit={submitStock} className="space-y-4">
          <div>
            <label className="kb-label">Type</label>
            <select
              value={stockForm.type}
              onChange={(event) =>
                setStockForm((prev) => ({
                  ...prev,
                  type: event.target.value
                }))
              }
              className="kb-select mt-2"
            >
              <option value="IN">Stock in</option>
              <option value="OUT">Stock out</option>
              <option value="ADJUST">Adjust</option>
            </select>
          </div>
          <div>
            <label className="kb-label">Quantity</label>
            <input
              type="number"
              min="0"
              required
              value={stockForm.quantity}
              onChange={(event) =>
                setStockForm((prev) => ({
                  ...prev,
                  quantity: event.target.value
                }))
              }
              onFocus={(event) => {
                if (String(stockForm.quantity) === "0") {
                  event.target.select();
                }
              }}
              className="kb-input mt-2"
            />
          </div>
          <div>
            <label className="kb-label">Note</label>
            <input
              type="text"
              value={stockForm.note}
              onChange={(event) =>
                setStockForm((prev) => ({ ...prev, note: event.target.value }))
              }
              className="kb-input mt-2"
            />
          </div>
          <button
            type="submit"
            disabled={createStockMovement.isPending}
            className="kb-button w-full px-4 py-2 text-sm disabled:opacity-60"
          >
            Update stock
          </button>
        </form>
      </Modal>
    </div>
  );
}
