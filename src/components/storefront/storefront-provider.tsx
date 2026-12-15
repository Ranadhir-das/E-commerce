"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { PublicUser } from "@/types/auth";
import type { CartSummaryDTO, WishlistItemDTO } from "@/types/storefront";

interface ActionResult {
  ok: boolean;
  error?: string;
  code?: string;
}

interface StorefrontContextValue {
  cart: CartSummaryDTO | null;
  cartLoading: boolean;
  cartDrawerOpen: boolean;
  setCartDrawerOpen: (open: boolean) => void;
  user: PublicUser | null;
  authChecked: boolean;
  wishlistItems: WishlistItemDTO[];
  isWishlisted: (productId: string) => boolean;
  refreshAll: () => Promise<void>;
  refreshCart: () => Promise<void>;
  addToCart: (
    variantId: string,
    quantity?: number,
    options?: { openDrawer?: boolean },
  ) => Promise<ActionResult>;
  updateCartItem: (cartItemId: string, quantity: number) => Promise<ActionResult>;
  removeCartItem: (cartItemId: string) => Promise<ActionResult>;
  applyCoupon: (code: string | null) => Promise<ActionResult>;
  toggleWishlist: (
    productId: string,
    variantId?: string | null,
  ) => Promise<ActionResult & { requiresAuth?: boolean; wishlisted?: boolean }>;
  removeWishlistItem: (wishlistItemId: string) => Promise<ActionResult>;
  moveWishlistToCart: (
    wishlistItemId: string,
    variantId?: string | null,
  ) => Promise<ActionResult>;
  signInWithPassword: (email: string, password: string) => Promise<ActionResult>;
  signOut: () => Promise<void>;
}

const StorefrontContext = createContext<StorefrontContextValue | null>(null);

async function parseApiEnvelope<T>(response: Response): Promise<{
  ok: boolean;
  data?: T;
  error?: string;
  code?: string;
}> {
  try {
    const json = (await response.json()) as {
      success?: boolean;
      data?: T;
      error?: { code?: string; message?: string };
    };
    if (response.ok && json.success) {
      return { ok: true, data: json.data };
    }
    return {
      ok: false,
      error: json.error?.message ?? "Request failed. Please try again.",
      code: json.error?.code ?? "REQUEST_FAILED",
    };
  } catch {
    return {
      ok: false,
      error: "Unable to read server response.",
      code: "PARSE_ERROR",
    };
  }
}

export function StorefrontProvider({
  children,
  initialUser = null,
}: {
  children: ReactNode;
  initialUser?: PublicUser | null;
}) {
  const [cart, setCart] = useState<CartSummaryDTO | null>(null);
  const [cartLoading, setCartLoading] = useState(true);
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [user, setUser] = useState<PublicUser | null>(initialUser);
  const [authChecked, setAuthChecked] = useState(true);
  const [wishlistItems, setWishlistItems] = useState<WishlistItemDTO[]>([]);

  const refreshCart = useCallback(async () => {
    try {
      const res = await fetch("/api/v1/cart", { cache: "no-store" });
      const parsed = await parseApiEnvelope<{ cart: CartSummaryDTO }>(res);
      if (parsed.ok && parsed.data) {
        setCart(parsed.data.cart);
      }
    } finally {
      setCartLoading(false);
    }
  }, []);

  const refreshAll = useCallback(async () => {
    const [cartRes, meRes] = await Promise.all([
      fetch("/api/v1/cart", { cache: "no-store" }).catch(() => null),
      fetch("/api/v1/auth/me", { cache: "no-store" }).catch(() => null),
    ]);

    if (cartRes) {
      const parsedCart = await parseApiEnvelope<{ cart: CartSummaryDTO }>(cartRes);
      if (parsedCart.ok && parsedCart.data) {
        setCart(parsedCart.data.cart);
      }
    }
    setCartLoading(false);

    let signedInUser: PublicUser | null = null;
    if (meRes && meRes.ok) {
      const parsedMe = await parseApiEnvelope<{ user: PublicUser }>(meRes);
      if (parsedMe.ok && parsedMe.data) {
        signedInUser = parsedMe.data.user;
      }
    }
    setUser(signedInUser);
    setAuthChecked(true);

    if (signedInUser) {
      const wlRes = await fetch("/api/v1/wishlist", { cache: "no-store" }).catch(
        () => null,
      );
      if (wlRes && wlRes.ok) {
        const parsedWl = await parseApiEnvelope<{ items: WishlistItemDTO[] }>(wlRes);
        if (parsedWl.ok && parsedWl.data) {
          setWishlistItems(parsedWl.data.items);
        }
      }
    } else {
      setWishlistItems([]);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function hydrate() {
      const cartRes = await fetch("/api/v1/cart", { cache: "no-store" }).catch(
        () => null,
      );
      if (cancelled) return;

      if (cartRes) {
        const parsedCart = await parseApiEnvelope<{ cart: CartSummaryDTO }>(cartRes);
        if (!cancelled && parsedCart.ok && parsedCart.data) {
          setCart(parsedCart.data.cart);
        }
      }
      if (!cancelled) setCartLoading(false);

      if (initialUser) {
        const wlRes = await fetch("/api/v1/wishlist", { cache: "no-store" }).catch(
          () => null,
        );
        if (!cancelled && wlRes && wlRes.ok) {
          const parsedWl = await parseApiEnvelope<{ items: WishlistItemDTO[] }>(wlRes);
          if (!cancelled && parsedWl.ok && parsedWl.data) {
            setWishlistItems(parsedWl.data.items);
          }
        }
      }
    }

    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [initialUser]);

  const addToCart = useCallback(
    async (
      variantId: string,
      quantity = 1,
      options?: { openDrawer?: boolean },
    ): Promise<ActionResult> => {
      const res = await fetch("/api/v1/cart/items", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ variantId, quantity }),
      });
      const parsed = await parseApiEnvelope<{ cart: CartSummaryDTO }>(res);
      if (parsed.ok && parsed.data) {
        setCart(parsed.data.cart);
        if (options?.openDrawer) {
          setCartDrawerOpen(true);
        }
        return { ok: true };
      }
      return { ok: false, error: parsed.error, code: parsed.code };
    },
    [],
  );

  const updateCartItem = useCallback(
    async (cartItemId: string, quantity: number): Promise<ActionResult> => {
      const res = await fetch(`/api/v1/cart/items/${cartItemId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ quantity }),
      });
      const parsed = await parseApiEnvelope<{ cart: CartSummaryDTO }>(res);
      if (parsed.ok && parsed.data) {
        setCart(parsed.data.cart);
        return { ok: true };
      }
      return { ok: false, error: parsed.error, code: parsed.code };
    },
    [],
  );

  const removeCartItem = useCallback(
    async (cartItemId: string): Promise<ActionResult> => {
      const res = await fetch(`/api/v1/cart/items/${cartItemId}`, {
        method: "DELETE",
      });
      const parsed = await parseApiEnvelope<{ cart: CartSummaryDTO }>(res);
      if (parsed.ok && parsed.data) {
        setCart(parsed.data.cart);
        return { ok: true };
      }
      return { ok: false, error: parsed.error, code: parsed.code };
    },
    [],
  );

  const applyCoupon = useCallback(
    async (code: string | null): Promise<ActionResult> => {
      const res = await fetch("/api/v1/cart/coupon", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const parsed = await parseApiEnvelope<{ cart: CartSummaryDTO }>(res);
      if (parsed.ok && parsed.data) {
        setCart(parsed.data.cart);
        return { ok: true };
      }
      return { ok: false, error: parsed.error, code: parsed.code };
    },
    [],
  );

  const wishlistByProductId = useMemo(
    () => new Map(wishlistItems.map((i) => [i.productId, i])),
    [wishlistItems],
  );

  const isWishlisted = useCallback(
    (productId: string) => wishlistByProductId.has(productId),
    [wishlistByProductId],
  );

  const toggleWishlist = useCallback(
    async (productId: string, variantId?: string | null) => {
      if (!user) {
        return {
          ok: false,
          requiresAuth: true,
          error: "Sign in on the Wishlist page to save favourites across devices.",
          code: "UNAUTHENTICATED",
        };
      }

      const existing = wishlistByProductId.get(productId);
      if (existing) {
        const res = await fetch(`/api/v1/wishlist/${existing.id}`, {
          method: "DELETE",
        });
        const parsed = await parseApiEnvelope<{ items: WishlistItemDTO[] }>(res);
        if (parsed.ok && parsed.data) {
          setWishlistItems(parsed.data.items);
          return { ok: true, wishlisted: false };
        }
        return { ok: false, error: parsed.error, code: parsed.code };
      }

      const res = await fetch("/api/v1/wishlist", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ productId, variantId: variantId ?? undefined }),
      });
      const parsed = await parseApiEnvelope<{ item: WishlistItemDTO }>(res);
      if (parsed.ok && parsed.data) {
        setWishlistItems((prev) => [
          parsed.data!.item,
          ...prev.filter((i) => i.productId !== productId),
        ]);
        return { ok: true, wishlisted: true };
      }
      return { ok: false, error: parsed.error, code: parsed.code };
    },
    [user, wishlistByProductId],
  );

  const removeWishlistItem = useCallback(
    async (wishlistItemId: string): Promise<ActionResult> => {
      const res = await fetch(`/api/v1/wishlist/${wishlistItemId}`, {
        method: "DELETE",
      });
      const parsed = await parseApiEnvelope<{ items: WishlistItemDTO[] }>(res);
      if (parsed.ok && parsed.data) {
        setWishlistItems(parsed.data.items);
        return { ok: true };
      }
      return { ok: false, error: parsed.error, code: parsed.code };
    },
    [],
  );

  const moveWishlistToCart = useCallback(
    async (
      wishlistItemId: string,
      variantId?: string | null,
    ): Promise<ActionResult> => {
      const res = await fetch(`/api/v1/wishlist/${wishlistItemId}/move-to-cart`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(variantId ? { variantId } : {}),
      });
      const parsed = await parseApiEnvelope<{
        cart: CartSummaryDTO;
        items: WishlistItemDTO[];
      }>(res);
      if (parsed.ok && parsed.data) {
        setCart(parsed.data.cart);
        setWishlistItems(parsed.data.items);
        setCartDrawerOpen(true);
        return { ok: true };
      }
      return { ok: false, error: parsed.error, code: parsed.code };
    },
    [],
  );

  const signInWithPassword = useCallback(
    async (email: string, password: string): Promise<ActionResult> => {
      const res = await fetch("/api/v1/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const parsed = await parseApiEnvelope<{ user: PublicUser }>(res);
      if (parsed.ok && parsed.data) {
        await refreshAll();
        return { ok: true };
      }
      return { ok: false, error: parsed.error, code: parsed.code };
    },
    [refreshAll],
  );

  const signOut = useCallback(async () => {
    await fetch("/api/v1/auth/logout", { method: "POST" }).catch(() => null);
    setUser(null);
    setWishlistItems([]);
    await refreshCart();
  }, [refreshCart]);

  const value = useMemo<StorefrontContextValue>(
    () => ({
      cart,
      cartLoading,
      cartDrawerOpen,
      setCartDrawerOpen,
      user,
      authChecked,
      wishlistItems,
      isWishlisted,
      refreshAll,
      refreshCart,
      addToCart,
      updateCartItem,
      removeCartItem,
      applyCoupon,
      toggleWishlist,
      removeWishlistItem,
      moveWishlistToCart,
      signInWithPassword,
      signOut,
    }),
    [
      cart,
      cartLoading,
      cartDrawerOpen,
      user,
      authChecked,
      wishlistItems,
      isWishlisted,
      refreshAll,
      refreshCart,
      addToCart,
      updateCartItem,
      removeCartItem,
      applyCoupon,
      toggleWishlist,
      removeWishlistItem,
      moveWishlistToCart,
      signInWithPassword,
      signOut,
    ],
  );

  return (
    <StorefrontContext.Provider value={value}>
      {children}
    </StorefrontContext.Provider>
  );
}

export function useStorefront(): StorefrontContextValue {
  const ctx = useContext(StorefrontContext);
  if (!ctx) {
    throw new Error("useStorefront must be used inside StorefrontProvider.");
  }
  return ctx;
}
