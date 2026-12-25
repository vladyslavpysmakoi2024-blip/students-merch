import { QueryClient } from "@tanstack/react-query";
import { AxiosError } from "axios";
import { getClothingDetail } from "@features/clothing/api";
import { clothingKeys } from "@features/clothing/useClothing";
import { mergeCart } from "@features/cart/api";
import { CartItem } from "@shared/types/api";

// Кошик покупця без акаунта. Зберігаємо лише id та кількість: назви й ціни
// щоразу беремо з каталогу, щоб вони не застарівали.
const STORAGE_KEY = "guest_cart";
// Ключ перенесення саме цього вмісту: за ним сервер упізнає повторний запит
const MERGE_KEY = "guest_cart_key";

interface GuestCartEntry {
  product_id: number;
  quantity: number;
}

const read = (): GuestCartEntry[] => {
  try {
    const entries = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(entries) ? entries : [];
  } catch {
    return [];
  }
};

const write = (entries: GuestCartEntry[]) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  localStorage.removeItem(MERGE_KEY);
};

export const getGuestCart = async (
  queryClient: QueryClient,
): Promise<CartItem[]> => {
  const items = await Promise.all(
    read().map(async ({ product_id, quantity }): Promise<CartItem | null> => {
      try {
        // З кешу: інакше кожна зміна кількості слала б запит на кожен товар
        const item = await queryClient.fetchQuery({
          queryKey: clothingKeys.detail(String(product_id)),
          queryFn: () => getClothingDetail(product_id),
          staleTime: 60 * 1000,
        });
        return {
          cart_id: product_id,
          product_id,
          quantity,
          name: item.name || "",
          type: item.type,
          color: item.color,
          color_name: item.color_name,
          size: item.size,
          price: Number(item.price),
          photo: item.photos?.[0],
        };
      } catch (error) {
        // Товар видалили з каталогу; інші помилки показуємо, щоб не губити кошик
        if ((error as AxiosError).response?.status === 404) {
          removeGuestCartItem(product_id);
          return null;
        }
        throw error;
      }
    }),
  );
  return items.filter((item): item is CartItem => item !== null);
};

export const addToGuestCart = async ({ clothingId }: { clothingId: number }) => {
  const entries = read();
  const existing = entries.find((entry) => entry.product_id === clothingId);
  if (existing) existing.quantity += 1;
  else entries.push({ product_id: clothingId, quantity: 1 });
  write(entries);
};

// cart_id гостьового рядка — це id товару
export const updateGuestCartItemQuantity = async ({
  cartId,
  quantity,
}: {
  cartId: number;
  quantity: number;
}) =>
  write(
    read().map((entry) =>
      entry.product_id === cartId ? { ...entry, quantity } : entry,
    ),
  );

export const removeGuestCartItem = async (cartId: number) =>
  write(read().filter((entry) => entry.product_id !== cartId));

export const hasGuestCart = () => read().length > 0;

// Після входу переносить гостьовий кошик в акаунт. Повертає true, якщо було що переносити.
// Помилка не заважає входу: кошик лишається в браузері і спробується наступного разу.
// Повтор іде з тим самим ключем, тож сервер не поверне прибране з кошика акаунта.
export const moveGuestCartToAccount = async (): Promise<boolean> => {
  const sent = read();
  if (!sent.length) return false;
  try {
    // Не crypto.randomUUID: він недоступний на http поза localhost
    const key =
      localStorage.getItem(MERGE_KEY) ||
      `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    localStorage.setItem(MERGE_KEY, key);
    await mergeCart(
      key,
      sent.map(({ product_id, quantity }) => ({
        id_clothing: product_id,
        quantity,
      })),
    );
    // Додане чи змінене в іншій вкладці під час запиту лишається
    write(
      read().filter(
        (entry) =>
          !sent.some(
            ({ product_id, quantity }) =>
              product_id === entry.product_id && quantity === entry.quantity,
          ),
      ),
    );
  } catch (error) {
    console.error("Не вдалося перенести кошик в акаунт:", error);
  }
  return true;
};
