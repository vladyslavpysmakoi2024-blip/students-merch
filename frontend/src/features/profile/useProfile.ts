import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  addFavorite,
  addToCart,
  getFavorites,
  getOrderDetail,
  getOrderReceipt,
  getOrders,
  removeFavorite,
} from "@features/profile/api";
import { useCurrentUser } from "@features/auth/useAuth";
import { addToGuestCart } from "@features/cart/guestCart";

export const profileKeys = {
  favorites: ["favorites"] as const,
  orders: ["orders"] as const,
  cart: ["cart"] as const,
};

export const useAddFavorite = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: addFavorite,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: profileKeys.favorites });
    },
  });
};

export const useFavorites = (enabled = true) => {
  const { data = [], isLoading, isError } = useQuery({
    queryKey: profileKeys.favorites,
    queryFn: getFavorites,
    enabled: Boolean(enabled),
  });

  return { favorites: data, isLoading, isError };
};

export const useRemoveFavorite = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: removeFavorite,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: profileKeys.favorites });
    },
  });
};

export const useOrders = () => {
  const { data = [], isLoading, isError } = useQuery({
    queryKey: profileKeys.orders,
    queryFn: getOrders,
  });

  return { orders: data, isLoading, isError };
};

export const useOrderDetail = (
  orderId?: number | string | null,
  enabled = false,
) => {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["order_detail", orderId],
    queryFn: () => getOrderDetail(orderId as number),
    enabled: Boolean(enabled && orderId),
  });

  return { order: data, isLoading, isError };
};

export const useOrderReceipt = (
  orderId?: number | string | null,
  enabled = false,
) => {
  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["order_receipt", orderId],
    queryFn: () => getOrderReceipt(orderId as number),
    enabled: Boolean(enabled && orderId),
  });

  return { receipt: data, isLoading, isError, error };
};

export const useAddToCart = () => {
  const queryClient = useQueryClient();
  const { isLoggedIn, isAuthUnknown } = useCurrentUser();

  return useMutation({
    mutationFn: async (item: { clothingId: number }) => {
      if (isAuthUnknown) throw new Error("Не вдалося перевірити вхід");
      return isLoggedIn ? addToCart(item) : addToGuestCart(item);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: profileKeys.cart });
    },
  });
};
