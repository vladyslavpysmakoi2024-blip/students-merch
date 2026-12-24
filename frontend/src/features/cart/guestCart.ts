import { AxiosError } from "axios";
import { getClothingDetail } from "@features/clothing/api";
import { addToCart } from "@features/profile/api";
import { CartItem } from "@shared/types/api";

// Кошик покупця без акаунта. Зберігаємо лише id та кількість: назви й ціни
// щоразу беремо з каталогу, щоб вони не застарівали.
const STORAGE_KEY = "guest_cart";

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

const write = (entries: GuestCartEntry[]) =>
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));

export const getGuestCart = async (): Promise<CartItem[]> => {
  const items = await Promise.all(
    read().map(async ({ product_id, quantity }): Promise<CartItem | null> => {
      try {
        const item = await getClothingDetail(product_id);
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
        if ((error as AxiosError).response?.status === 404) return null;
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

// Після входу переносить гостьовий кошик в акаунт. Повертає true, якщо щось змінилось.
// Помилка не заважає входу: неперенесене лишається і спробується наступного разу.
export const moveGuestCartToAccount = async (): Promise<boolean> => {
  if (!read().length) return false;
  try {
    const items = await getGuestCart();
    write(items.map(({ product_id, quantity }) => ({ product_id, quantity })));
    for (const { product_id, quantity } of items) {
      // Прибираємо до запиту: перезавантаження сторінки не має додати товар двічі
      const before = read();
      await removeGuestCartItem(product_id);
      try {
        await addToCart({ clothingId: product_id, quantity });
      } catch (error) {
        write(before);
        throw error;
      }
    }
  } catch (error) {
    console.error("Не вдалося перенести кошик в акаунт:", error);
  }
  return true;
};
