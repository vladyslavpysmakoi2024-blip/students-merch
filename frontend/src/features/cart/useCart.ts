import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getCart,
  updateCartItemQuantity,
  removeCartItem,
  applyPromoCode,
  addPackageToCart,
  createOrder,
} from "@features/cart/api";
import {
  getGuestCart,
  removeGuestCartItem,
  updateGuestCartItemQuantity,
} from "@features/cart/guestCart";
import { useCurrentUser } from "@features/auth/useAuth";

export const cartKeys = {
  all: ["cart"] as const,
};

export const useCart = () => {
  const { isLoggedIn, isLoading: isUserLoading } = useCurrentUser();
  const { data = [], isLoading, isError } = useQuery({
    queryKey: [...cartKeys.all, isLoggedIn ? "user" : "guest"],
    queryFn: isLoggedIn ? getCart : getGuestCart,
    enabled: !isUserLoading,
  });

  return { cart: data, isLoading: isUserLoading || isLoading, isError };
};

export const useUpdateCartItemQuantity = () => {
  const queryClient = useQueryClient();
  const { isLoggedIn } = useCurrentUser();

  return useMutation({
    mutationFn: isLoggedIn
      ? updateCartItemQuantity
      : updateGuestCartItemQuantity,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: cartKeys.all });
    },
  });
};

export const useRemoveCartItem = () => {
  const queryClient = useQueryClient();
  const { isLoggedIn } = useCurrentUser();

  return useMutation({
    mutationFn: isLoggedIn ? removeCartItem : removeGuestCartItem,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: cartKeys.all });
    },
  });
};

export const useApplyPromoCode = () => {
  return useMutation({
    mutationFn: applyPromoCode,
  });
};

export const useAddPackageToCart = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: addPackageToCart,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: cartKeys.all });
    },
  });
};

export const useCreateOrder = () => {
  return useMutation({
    mutationFn: createOrder,
  });
};
