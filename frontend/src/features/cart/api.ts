import { api } from "@shared/api/instance";
import { CartItem, PromoItem } from "@shared/types/api";

export const getCart = async (): Promise<CartItem[]> => {
  const res = await api.get<CartItem[]>("/cart");
  return res.data;
};

export const mergeCart = async (
  key: string,
  items: { id_clothing: number; quantity: number }[],
) => {
  const res = await api.post("/cart/merge", { key, items });
  return res.data;
};

export const updateCartItemQuantity = async ({
  cartId,
  quantity,
}: {
  cartId: number;
  quantity: number;
}) => {
  const res = await api.patch(`/cart/${cartId}`, { quantity });
  return res.data;
};

export const removeCartItem = async (cartId: number) => {
  const res = await api.delete(`/cart/${cartId}`);
  return res.data;
};

export const applyPromoCode = async (promo: string): Promise<PromoItem> => {
  const res = await api.post<PromoItem>("/promo/apply", { promo });
  return res.data;
};

export const addPackageToCart = async ({
  packageId,
  tshirtId,
  toteId,
}: {
  packageId?: string | number;
  tshirtId?: string | number;
  toteId?: string | number;
} = {}) => {
  const res = await api.post("/cart/package", {
    package_id: packageId,
    tshirt_id: tshirtId,
    tote_id: toteId,
  });
  return res.data;
};

export interface GuestContacts {
  guest_name: string;
  guest_phone: string;
  guest_email: string;
}

export const createOrder = async ({
  clothingIds,
  price,
  promo,
  guest,
}: {
  clothingIds: number[];
  price: string;
  promo?: string;
  guest?: GuestContacts;
}): Promise<{ payment_url?: string | null }> => {
  const res = await api.post(guest ? "/orders/guest" : "/orders", {
    id_clothing: clothingIds,
    price,
    promo,
    ...guest,
  });
  return res.data;
};
