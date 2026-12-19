import { get, set, del } from 'idb-keyval';
import type { PersistenceService } from './contracts';
import type { AppState } from '../types/models';

// One atomic write includes queued payloads and photos. A refresh cannot see
// an empty queue without its corresponding published incidents.
const key = 'mineguard:v2';
export const localPersistenceService: PersistenceService = {
  async loadState() {
    return (await get<AppState>(key)) ?? null;
  },
  async saveState(state) {
    await set(key, state);
  },
  async resetState() {
    await del(key);
  },
};
