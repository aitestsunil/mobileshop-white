import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export interface CartItem {
  productId: string;
  slug: string;
  title: string;
  price: number; // integer paise
  stock: number;
  thumbnailUrl: string | null;
  qty: number;
}

interface CartContextValue {
  items: CartItem[];
  count: number;
  subtotal: number;
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  addItem: (item: Omit<CartItem, "qty">, qty?: number) => void;
  updateQty: (productId: string, qty: number) => void;
  removeItem: (productId: string) => void;
  clearCart: () => void;
  revalidateCart: () => Promise<void>;
}

const STORAGE_KEY = "ms_store_cart_v1";
const CartContext = createContext<CartContextValue | null>(null);

function loadFromStorage(): CartItem[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as CartItem[]) : [];
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(() => loadFromStorage());
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota errors
    }
  }, [items]);

  const addItem = useCallback((item: Omit<CartItem, "qty">, qty = 1) => {
    setItems((prev) => {
      const existing = prev.find((i) => i.productId === item.productId);
      if (existing) {
        const nextQty = Math.min(item.stock, existing.qty + qty);
        return prev.map((i) =>
          i.productId === item.productId
            ? { ...i, ...item, qty: Math.max(1, nextQty) }
            : i,
        );
      }
      if (item.stock <= 0) return prev;
      return [...prev, { ...item, qty: Math.min(item.stock, Math.max(1, qty)) }];
    });
    setDrawerOpen(true);
  }, []);

  const updateQty = useCallback((productId: string, qty: number) => {
    setItems((prev) =>
      prev
        .map((i) => {
          if (i.productId !== productId) return i;
          if (qty <= 0) return null;
          return { ...i, qty: Math.min(i.stock, qty) };
        })
        .filter((i): i is CartItem => i !== null),
    );
  }, []);

  const removeItem = useCallback((productId: string) => {
    setItems((prev) => prev.filter((i) => i.productId !== productId));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const revalidateCart = useCallback(async () => {
    const snapshot = loadFromStorage();
    if (snapshot.length === 0) return;

    const updated: CartItem[] = [];
    for (const item of snapshot) {
      try {
        const res = await fetch(`/api/public/products/${encodeURIComponent(item.slug)}`);
        if (!res.ok) continue;
        const data = (await res.json()) as {
          product?: {
            id: string;
            title: string;
            price: number;
            stock: number;
            status: string;
            thumbnailUrl: string | null;
          };
        };
        const p = data.product;
        if (!p || p.status !== "active" || p.stock <= 0) continue;
        updated.push({
          productId: p.id,
          slug: item.slug,
          title: p.title,
          price: p.price,
          stock: p.stock,
          thumbnailUrl: p.thumbnailUrl,
          qty: Math.min(p.stock, item.qty),
        });
      } catch {
        updated.push(item);
      }
    }
    setItems(updated);
  }, []);

  const count = useMemo(
    () => items.reduce((sum, i) => sum + i.qty, 0),
    [items],
  );
  const subtotal = useMemo(
    () => items.reduce((sum, i) => sum + i.price * i.qty, 0),
    [items],
  );

  return (
    <CartContext.Provider
      value={{
        items,
        count,
        subtotal,
        drawerOpen,
        setDrawerOpen,
        addItem,
        updateQty,
        removeItem,
        clearCart,
        revalidateCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart must be used inside CartProvider");
  }
  return ctx;
}
