import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import api from "../lib/api.js";
import { formatMoney } from "../lib/format.js";
import LoadingState from "../components/LoadingState.jsx";
import Icon from "../components/Icon.jsx";
import {
  addLocalSale,
  getProducts,
  updateProductStock,
  upsertProducts,
  enqueueRequest
} from "../lib/offlineDb.js";

const paymentOptions = ["CASH", "TRANSFER", "POS", "PAY_LATER"];

export default function SalesPOS() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState([]);
  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [amountReceived, setAmountReceived] = useState("");
  const [dueDate, setDueDate] = useState("");

  const formatNumberInput = (value) => {
    if (value === "") return "";
    const [intPart, fracPart] = value.split(".");
    const intNumber = Number(intPart || 0);
    const formattedInt = Number.isNaN(intNumber)
      ? intPart
      : intNumber.toLocaleString("en-US");
    return fracPart !== undefined ? `${formattedInt}.${fracPart}` : formattedInt;
  };

  const cleanNumberInput = (value) => {
    const cleaned = value.replace(/[^\d.]/g, "");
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

  const createSale = useMutation({
    mutationFn: async (payload) => {
      if (!navigator.onLine) {
        const tempId = `local-${Date.now()}`;
        const receiptNumber = `OFFLINE-${new Date()
          .toISOString()
          .slice(0, 10)
          .replace(/-/g, "")}-${String(
            Number(localStorage.getItem("kudibase_offline_receipt") || 0) + 1
          ).padStart(4, "0")}`;
        localStorage.setItem(
          "kudibase_offline_receipt",
          String(
            Number(localStorage.getItem("kudibase_offline_receipt") || 0) + 1
          )
        );

        const createdAt = new Date().toISOString();
        const items = cart.map((item) => ({
          id: `${tempId}-${item.id}`,
          productId: item.id,
          product: { id: item.id, name: item.name },
          quantity: item.quantity,
          unitPriceSnapshot: item.price,
          lineTotal: item.price * item.quantity
        }));

        const totalAmount = items.reduce((sum, item) => sum + item.lineTotal, 0);
        const debt =
          payload.paymentMethod === "PAY_LATER"
            ? {
              balance: totalAmount - (payload.amountReceived || 0),
              dueDate: payload.dueDate
            }
            : null;

        await addLocalSale({
          id: tempId,
          receipt: { receiptNumber },
          receiptNumber,
          customerName: payload.customerName || null,
          customerPhone: payload.customerPhone || null,
          paymentMethod: payload.paymentMethod,
          totalAmount,
          createdAt,
          items,
          debt,
          source: "offline"
        });

        for (const item of cart) {
          const nextQty = Math.max(0, (item.available || 0) - item.quantity);
          await updateProductStock(item.id, nextQty);
        }

        await enqueueRequest({
          type: "sale",
          method: "post",
          url: "/api/sales",
          body: payload,
          tempId
        });

        return { sale: { id: tempId } };
      }

      const response = await api.post("/api/sales", payload);
      return response.data;
    },
    onSuccess: (data) => {
      toast.success("Sale completed");
      queryClient.invalidateQueries({ queryKey: ["sales"] });
      queryClient.invalidateQueries({ queryKey: ["debts"] });
      queryClient.invalidateQueries({ queryKey: ["products"] });
      setCart([]);
      setCustomerName("");
      setCustomerPhone("");
      setAmountReceived("");
      setDueDate("");
      navigate(`/receipts/${data.sale.id}`);
    },
    onError: (error) => {
      const message =
        error?.response?.data?.message || "Unable to complete sale.";
      toast.error(message);
    }
  });

  const products = productsQuery.data || [];

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return products;
    return products.filter((product) =>
      [product.name, product.sku].some((field) =>
        field?.toLowerCase().includes(query)
      )
    );
  }, [products, search]);

  const cartTotal = useMemo(() => {
    return cart.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0
    );
  }, [cart]);

  const addToCart = (product) => {
    setCart((prev) => {
      const existing = prev.find((item) => item.id === product.id);
      if (existing) {
        if (existing.quantity + 1 > product.quantityInStock) {
          toast.error("Cannot exceed available stock.");
          return prev;
        }
        return prev.map((item) =>
          item.id === product.id
            ? { ...item, quantity: item.quantity + 1 }
            : item
        );
      }
      if (product.quantityInStock <= 0) {
        toast.error("Product is out of stock.");
        return prev;
      }
      return [
        ...prev,
        {
          id: product.id,
          name: product.name,
          sku: product.sku,
          price: Number(product.price),
          quantity: 1,
          available: product.quantityInStock
        }
      ];
    });
  };

  const updateCartQuantity = (id, nextQuantity) => {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.id !== id) return item;
          const capped = Math.min(nextQuantity, item.available || 0);
          if (nextQuantity > capped) {
            toast.error("Cannot exceed available stock.");
          }
          return { ...item, quantity: capped };
        })
        .filter((item) => item.quantity > 0)
    );
  };

  const checkout = () => {
    if (cart.length === 0) {
      toast.error("Add at least one item");
      return;
    }

    if (paymentMethod === "PAY_LATER") {
      if (!customerName.trim() || !customerPhone.trim() || !dueDate) {
        toast.error("Customer name, phone, and due date are required.");
        return;
      }
    }

    const receivedNumber = amountReceived ? Number(amountReceived) : 0;
    if (Number.isNaN(receivedNumber) || receivedNumber < 0) {
      toast.error("Enter a valid amount received.");
      return;
    }
    if (receivedNumber > cartTotal) {
      toast.error("Amount received cannot exceed total.");
      return;
    }

    const payload = {
      items: cart.map((item) => ({
        productId: item.id,
        quantity: item.quantity
      })),
      paymentMethod,
      customerName: customerName.trim() || undefined,
      customerPhone: customerPhone.trim() || undefined,
      amountReceived: receivedNumber || undefined,
      dueDate: dueDate || undefined
    };

    createSale.mutate(payload);
  };

  if (productsQuery.isLoading) {
    return <LoadingState label="Loading products..." />;
  }
  if (productsQuery.isError) {
    return (
      <div className="kb-panel p-8 text-sm text-slate-600">
        Unable to load products. Please refresh.
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
      <section className="space-y-4">
        <div>
          <h1 className="kb-title">Sales POS</h1>
          <p className="mt-1 text-sm text-slate-600">
            Search products and build a cart.
          </p>
        </div>

        <div className="kb-hero p-4 sm:p-6 shadow-sm">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white px-3 py-2">
              <Icon name="search" size={18} className="text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search products or SKU"
                className="w-full bg-transparent text-sm focus:outline-none"
              />
            </div>
            <div className="text-sm text-slate-500">
              {filteredProducts.length} items
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {filteredProducts.map((product) => (
              <button
                key={product.id}
                type="button"
                onClick={() => addToCart(product)}
                disabled={product.quantityInStock <= 0}
                className="flex w-full flex-col rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-emerald-200 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      {product.name}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      {product.sku}
                    </div>
                  </div>
                  <span className="text-xs text-slate-500">
                    Stock: {product.quantityInStock}
                  </span>
                </div>
                <div className="mt-4 flex items-center justify-between text-sm">
                  <span className="font-semibold">
                    {formatMoney(product.price)}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs text-emerald-700">
                    <Icon name="add" size={16} />
                    {product.quantityInStock <= 0 ? "Out of stock" : "Add"}
                  </span>
                </div>
              </button>
            ))}
            {filteredProducts.length === 0 && (
              <div className="col-span-full rounded-xl border border-dashed border-slate-200 px-4 py-6 text-sm text-slate-500">
                No products found. Try a different search.
              </div>
            )}
          </div>
        </div>
      </section>

      <aside className="space-y-4">
        <div className="kb-surface p-4 sm:p-6 shadow-sm">
          <h2 className="text-lg font-semibold">Cart</h2>
          <div className="mt-4 space-y-3">
            {cart.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 px-4 py-6 text-sm text-slate-500">
                Cart is empty.
              </div>
            ) : (
              cart.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-slate-200 px-4 py-3"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="text-sm font-semibold">{item.name}</div>
                      <div className="text-xs text-slate-500">{item.sku}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => updateCartQuantity(item.id, 0)}
                      className="text-xs text-slate-400 hover:text-slate-600"
                    >
                      Remove
                    </button>
                  </div>
                  <div className="mt-3 flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          updateCartQuantity(item.id, item.quantity - 1)
                        }
                        className="h-7 w-7 rounded-full border border-slate-200 text-slate-600"
                      >
                        -
                      </button>
                      <span className="w-8 text-center font-semibold">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateCartQuantity(item.id, item.quantity + 1)
                        }
                        className="h-7 w-7 rounded-full border border-slate-200 text-slate-600"
                      >
                        +
                      </button>
                    </div>
                    <span className="font-semibold">
                      {formatMoney(item.price * item.quantity)}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="mt-4 border-t border-slate-200 pt-4 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Total</span>
              <span className="text-lg font-semibold">
                {formatMoney(cartTotal)}
              </span>
            </div>
          </div>
        </div>

        <div className="kb-surface p-4 sm:p-6 shadow-sm">
          <h2 className="text-lg font-semibold">Checkout</h2>
          <div className="mt-4 space-y-3">
            <label className="kb-label">Payment Method</label>
            <div className="flex flex-wrap gap-2">
              {paymentOptions.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setPaymentMethod(option)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${paymentMethod === option
                      ? "bg-emerald-700 text-white"
                      : "border border-slate-200 text-slate-600 hover:bg-emerald-50"
                    }`}
                >
                  {option.replace("_", " ")}
                </button>
              ))}
            </div>

            {paymentMethod === "PAY_LATER" ? (
              <>
                <div>
                  <label className="kb-label">Customer Name</label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(event) => setCustomerName(event.target.value)}
                    className="kb-input mt-2"
                  />
                </div>
                <div>
                  <label className="kb-label">Customer Phone</label>
                  <input
                    type="text"
                    value={customerPhone}
                    onChange={(event) => setCustomerPhone(event.target.value)}
                    className="kb-input mt-2"
                  />
                </div>
                <div>
                  <label className="kb-label">Amount received</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={formatNumberInput(amountReceived)}
                    onChange={(event) =>
                      setAmountReceived(cleanNumberInput(event.target.value))
                    }
                    className="kb-input mt-2"
                  />
                </div>
                <div>
                  <label className="kb-label">Due date</label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(event) => setDueDate(event.target.value)}
                    className="kb-input mt-2"
                  />
                </div>
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
                  This sale will be recorded as a debt for the remaining balance.
                </div>
              </>
            ) : null}

            <button
              type="button"
              onClick={checkout}
              disabled={createSale.isPending}
              className="kb-button w-full px-4 py-2 text-sm disabled:opacity-60"
            >
              {createSale.isPending ? "Processing..." : "Checkout"}
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
