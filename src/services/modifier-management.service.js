import { fetchModifiers, persistModifier } from '../repositories/modifier.repository';
import { invalidateProductCache } from './product-cache.service';
export const getManagedModifiers = fetchModifiers;
export async function saveManagedModifier(productId, group) {
 const result = await persistModifier(productId, group);
 if (!result.error) invalidateProductCache();
 return result;
}
