import type { GaitParameters } from '../types';

const DB_NAME = 'ProstheticIO_DB';
const DB_VERSION = 1;
const STORE_NAME = 'gait_parameters';

export class GaitDatabase {
  private db: IDBDatabase | null = null;
  private isInitialized: boolean = false;
  private initPromise: Promise<void> | null = null;

  constructor() {}

  public async initialize(): Promise<void> {
    if (this.isInitialized && this.db) {
      return;
    }

    if (this.initPromise) {
      return this.initPromise;
    }

    this.initPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onerror = () => {
        reject(new Error(`Failed to open database: ${request.error?.message}`));
      };

      request.onsuccess = () => {
        this.db = request.result;
        this.isInitialized = true;
        resolve();
      };

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;

        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { 
            keyPath: 'id', 
            autoIncrement: true 
          });

          store.createIndex('timestamp', 'timestamp', { unique: false });
          store.createIndex('sessionId', 'sessionId', { unique: false });
          store.createIndex('stepCount', 'stepCount', { unique: false });
          store.createIndex('cadence', 'cadence', { unique: false });
        }
      };
    });

    return this.initPromise;
  }

  private async ensureInitialized(): Promise<void> {
    if (!this.isInitialized) {
      await this.initialize();
    }
    if (!this.db) {
      throw new Error('Database not initialized');
    }
  }

  public async saveGaitData(data: GaitParameters): Promise<string> {
    await this.ensureInitialized();

    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      const transaction = this.db.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);

      const dataToSave = {
        ...data,
        timestamp: data.timestamp || Date.now()
      };

      const request = store.put(dataToSave);

      request.onsuccess = () => {
        resolve(String(request.result));
      };

      request.onerror = () => {
        reject(new Error(`Failed to save gait data: ${request.error?.message}`));
      };
    });
  }

  public async getGaitDataById(id: string): Promise<GaitParameters | null> {
    await this.ensureInitialized();

    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      const transaction = this.db.transaction([STORE_NAME], 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(id);

      request.onsuccess = () => {
        resolve(request.result || null);
      };

      request.onerror = () => {
        reject(new Error(`Failed to get gait data: ${request.error?.message}`));
      };
    });
  }

  public async getAllGaitData(): Promise<GaitParameters[]> {
    await this.ensureInitialized();

    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      const transaction = this.db.transaction([STORE_NAME], 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.getAll();

      request.onsuccess = () => {
        const results: GaitParameters[] = request.result || [];
        results.sort((a, b) => b.timestamp - a.timestamp);
        resolve(results);
      };

      request.onerror = () => {
        reject(new Error(`Failed to get all gait data: ${request.error?.message}`));
      };
    });
  }

  public async getGaitDataBySession(sessionId: string): Promise<GaitParameters[]> {
    await this.ensureInitialized();

    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      const transaction = this.db.transaction([STORE_NAME], 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const index = store.index('sessionId');
      const request = index.getAll(IDBKeyRange.only(sessionId));

      request.onsuccess = () => {
        const results: GaitParameters[] = request.result || [];
        results.sort((a, b) => b.timestamp - a.timestamp);
        resolve(results);
      };

      request.onerror = () => {
        reject(new Error(`Failed to get gait data by session: ${request.error?.message}`));
      };
    });
  }

  public async getGaitDataByDateRange(
    startTime: number,
    endTime: number
  ): Promise<GaitParameters[]> {
    await this.ensureInitialized();

    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      const transaction = this.db.transaction([STORE_NAME], 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const index = store.index('timestamp');
      const range = IDBKeyRange.bound(startTime, endTime, false, false);
      const request = index.getAll(range);

      request.onsuccess = () => {
        const results: GaitParameters[] = request.result || [];
        results.sort((a, b) => b.timestamp - a.timestamp);
        resolve(results);
      };

      request.onerror = () => {
        reject(new Error(`Failed to get gait data by date range: ${request.error?.message}`));
      };
    });
  }

  public async deleteGaitData(id: string): Promise<boolean> {
    await this.ensureInitialized();

    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      const transaction = this.db.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.delete(id);

      request.onsuccess = () => {
        resolve(true);
      };

      request.onerror = () => {
        reject(new Error(`Failed to delete gait data: ${request.error?.message}`));
      };
    });
  }

  public async deleteGaitDataBySession(sessionId: string): Promise<number> {
    await this.ensureInitialized();

    const dataToDelete = await this.getGaitDataBySession(sessionId);
    
    for (const data of dataToDelete) {
      if (data.id) {
        await this.deleteGaitData(data.id);
      }
    }

    return dataToDelete.length;
  }

  public async clearAllData(): Promise<boolean> {
    await this.ensureInitialized();

    return new Promise((resolve, reject) => {
      if (!this.db) {
        reject(new Error('Database not initialized'));
        return;
      }

      const transaction = this.db.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.clear();

      request.onsuccess = () => {
        resolve(true);
      };

      request.onerror = () => {
        reject(new Error(`Failed to clear all data: ${request.error?.message}`));
      };
    });
  }

  public async getStats(): Promise<{
    totalRecords: number;
    totalSessions: number;
    earliestDate: number | null;
    latestDate: number | null;
  }> {
    await this.ensureInitialized();

    const allData = await this.getAllGaitData();
    
    if (allData.length === 0) {
      return {
        totalRecords: 0,
        totalSessions: 0,
        earliestDate: null,
        latestDate: null
      };
    }

    const sessionIds = new Set(allData.map(d => d.sessionId));
    const timestamps = allData.map(d => d.timestamp);

    return {
      totalRecords: allData.length,
      totalSessions: sessionIds.size,
      earliestDate: Math.min(...timestamps),
      latestDate: Math.max(...timestamps)
    };
  }

  public async exportToJSON(): Promise<string> {
    const allData = await this.getAllGaitData();
    return JSON.stringify(allData, null, 2);
  }

  public async importFromJSON(jsonString: string): Promise<number> {
    try {
      const data: GaitParameters[] = JSON.parse(jsonString);
      let count = 0;

      for (const item of data) {
        if (this.isValidGaitParameters(item)) {
          await this.saveGaitData(item);
          count++;
        }
      }

      return count;
    } catch (error) {
      throw new Error(`Failed to import data: ${(error as Error).message}`);
    }
  }

  private isValidGaitParameters(data: any): data is GaitParameters {
    if (typeof data !== 'object' || data === null) return false;
    
    const requiredFields = ['timestamp', 'sessionId', 'stepCount', 'cadence'];
    for (const field of requiredFields) {
      if (!(field in data)) return false;
    }

    if (typeof data.timestamp !== 'number') return false;
    if (typeof data.sessionId !== 'string') return false;
    if (typeof data.stepCount !== 'number') return false;
    if (typeof data.cadence !== 'number') return false;

    return true;
  }

  public close(): void {
    if (this.db) {
      this.db.close();
      this.db = null;
      this.isInitialized = false;
      this.initPromise = null;
    }
  }

  public getIsInitialized(): boolean {
    return this.isInitialized;
  }
}

export const gaitDatabase = new GaitDatabase();
