"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import Image from "next/image";
import { Heart, LogOut, ShoppingBag, Trash2 } from "lucide-react";
import { useStorefront } from "@/components/storefront/storefront-provider";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState, LoadingIndicator } from "@/components/ui/feedback";
import { TextInput } from "@/components/ui/form-controls";
import { formatInrFromPaise } from "@/lib/money";

export function WishlistPageClient() {
  const {
    user,
    authChecked,
    wishlistItems,
    removeWishlistItem,
    moveWishlistToCart,
    signInWithPassword,
    signOut,
  } = useStorefront();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  if (!authChecked) {
    return (
      <div className="py-12">
        <LoadingIndicator label="Checking your saved wishlist…" />
      </div>
    );
  }

  async function handleSignIn(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSigningIn(true);
    setAuthError(null);
    const res = await signInWithPassword(email, password);
    setSigningIn(false);
    if (!res.ok) {
      setAuthError(res.error ?? "Invalid email or password.");
    } else {
      setPassword("");
    }
  }

  if (!user) {
    return (
      <div
        id="sign-in"
        data-testid="wishlist-auth-required"
        className="mx-auto max-w-lg rounded-[12px] border border-[#E4DCC8] bg-white p-6 sm:p-8"
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#F2ECE0] text-[#12372A]">
          <Heart className="h-5 w-5" aria-hidden="true" />
        </div>
        <h2 className="mt-4 font-serif text-2xl font-semibold text-[#202820]">
          Sign in to access your Wishlist
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-[#4F584F]">
          Your saved favourites are tied securely to your account so you can revisit them
          anytime and move items directly into your shopping bag. Any items already in your
          shopping bag will merge automatically when you sign in.
        </p>

        {authError && (
          <div className="mt-4">
            <Alert variant="error">{authError}</Alert>
          </div>
        )}

        <form onSubmit={handleSignIn} className="mt-5 space-y-4">
          <TextInput
            id="wishlist-signin-email"
            label="Email Address"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
          />
          <TextInput
            id="wishlist-signin-password"
            label="Password"
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
          />
          <Button
            type="submit"
            variant="primary"
            size="md"
            loading={signingIn}
            className="w-full"
          >
            Sign In
          </Button>
        </form>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFE8D8] pt-4 text-xs text-[#4F584F]">
          <Link
            href="/register?next=/wishlist"
            className="font-semibold text-[#12372A] underline decoration-[#C6A15B] underline-offset-4"
          >
            Create an account
          </Link>
          <Link
            href="/forgot-password"
            className="font-medium text-[#12372A] underline-offset-4 hover:underline"
          >
            Forgot password?
          </Link>
          <ButtonLink href="/shop" variant="ghost" size="sm">
            Continue browsing
          </ButtonLink>
        </div>
      </div>
    );
  }

  async function handleMoveToCart(itemId: string, variantId?: string | null) {
    setBusyId(itemId);
    setActionNotice(null);
    const res = await moveWishlistToCart(itemId, variantId);
    setBusyId(null);
    if (!res.ok && res.error) {
      setActionNotice(res.error);
    }
  }

  async function handleRemove(itemId: string) {
    setBusyId(itemId);
    setActionNotice(null);
    const res = await removeWishlistItem(itemId);
    setBusyId(null);
    if (!res.ok && res.error) {
      setActionNotice(res.error);
    }
  }

  return (
    <div className="space-y-6" data-testid="wishlist-authenticated">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#E4DCC8] bg-white px-5 py-3.5 text-sm">
        <p className="text-[#4F584F]">
          Signed in as <strong className="text-[#202820]">{user.name}</strong> ({user.email})
        </p>
        <Button variant="ghost" size="sm" onClick={() => void signOut()}>
          <LogOut className="h-4 w-4" aria-hidden="true" />
          Sign Out
        </Button>
      </div>

      {actionNotice && <Alert variant="warning">{actionNotice}</Alert>}

      {wishlistItems.length === 0 ? (
        <EmptyState
          title="Your wishlist is empty"
          description="Tap the heart icon on any formulation to save it here for quick comparison and one-click addition to your shopping bag."
          action={
            <ButtonLink href="/shop" variant="primary" size="md">
              Explore Formulations
            </ButtonLink>
          }
        />
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {wishlistItems.map((item) => (
            <article
              key={item.id}
              data-testid={`wishlist-item-${item.productSlug}`}
              className="flex flex-col overflow-hidden rounded-[10px] border border-[#E4DCC8] bg-white"
            >
              <Link
                href={`/products/${item.productSlug}`}
                className="relative aspect-square overflow-hidden border-b border-[#EFE8D8] bg-[#F2ECE0]"
              >
                {item.imageUrl && (
                  <Image
                    src={item.imageUrl}
                    alt={item.imageAlt}
                    width={600}
                    height={600}
                    unoptimized={item.imageUrl.endsWith(".svg")}
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    className="h-full w-full object-cover"
                  />
                )}
                {!item.isAvailable && (
                  <div className="absolute top-3 left-3">
                    <Badge tone="danger">Unavailable</Badge>
                  </div>
                )}
              </Link>

              <div className="flex flex-1 flex-col p-5">
                <p className="text-xs font-medium uppercase tracking-[0.12em] text-[#355838]">
                  {item.categoryName}
                </p>
                <h2 className="mt-1 font-serif text-lg font-semibold text-[#202820]">
                  <Link
                    href={`/products/${item.productSlug}`}
                    className="hover:text-[#12372A]"
                  >
                    {item.productTitle}
                  </Link>
                </h2>

                {item.selectedVariant && (
                  <p className="mt-1 text-xs text-[#4F584F]">
                    {item.selectedVariant.packLabel} ·{" "}
                    <strong className="text-[#12372A]">
                      {formatInrFromPaise(item.selectedVariant.pricePaise)}
                    </strong>
                  </p>
                )}

                {item.availabilityMessage && (
                  <p className="mt-2 text-xs font-medium text-[#8F1919]">
                    {item.availabilityMessage}
                  </p>
                )}

                <div className="mt-auto flex gap-2 pt-4">
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={!item.isAvailable || busyId === item.id}
                    loading={busyId === item.id}
                    onClick={() =>
                      handleMoveToCart(item.id, item.selectedVariant?.id)
                    }
                    className="flex-1"
                  >
                    <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                    Move to Bag
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busyId === item.id}
                    onClick={() => handleRemove(item.id)}
                    aria-label={`Remove ${item.productTitle} from wishlist`}
                    className="text-[#8F1919] hover:bg-[#FDF0F0]"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
