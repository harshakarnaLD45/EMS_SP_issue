import { employeeApi, adminApi } from '../utils/supabase';

/**
 * Centralized Data Service for EMS Application
 * 
 * Provides:
 * - Consistent data fetching across components
 * - In-memory caching with TTL
 * - Request deduplication
 * - Error retry logic
 * - Background refresh
 */

// Cache storage
const cache = new Map();
const pendingRequests = new Map();

const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes
const STALE_DURATION = 2 * 60 * 1000; // 2 minutes (refresh after this)
const MAX_RETRIES = 3;
const RETRY_DELAY = 1000; // 1 second

/**
 * Generate cache key from request parameters
 */
const generateCacheKey = (endpoint, params = {}) => {
  const sortedParams = Object.keys(params)
    .sort()
    .map(key => `${key}:${params[key]}`)
    .join('|');
  return `${endpoint}|${sortedParams}`;
};

/**
 * Check if cached data is valid
 */
const isCacheValid = (cacheEntry) => {
  if (!cacheEntry) return false;
  const now = Date.now();
  return now - cacheEntry.timestamp < CACHE_DURATION;
};

/**
 * Check if cached data is stale (needs refresh)
 */
const isCacheStale = (cacheEntry) => {
  if (!cacheEntry) return true;
  const now = Date.now();
  return now - cacheEntry.timestamp > STALE_DURATION;
};

/**
 * Delay utility for retries
 */
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Execute fetch with retry logic
 */
const fetchWithRetry = async (fetchFn, retries = MAX_RETRIES) => {
  try {
    return await fetchFn();
  } catch (error) {
    if (retries > 0) {
      console.warn(`⚠️ Fetch failed, retrying... (${retries} attempts left)`);
      await delay(RETRY_DELAY);
      return fetchWithRetry(fetchFn, retries - 1);
    }
    throw error;
  }
};

/**
 * Main data fetcher with caching and deduplication
 */
const fetchData = async (endpoint, fetchFn, params = {}, options = {}) => {
  const cacheKey = generateCacheKey(endpoint, params);
  const { forceRefresh = false, backgroundRefresh = false } = options;
  
  // Check cache first (unless forcing refresh)
  if (!forceRefresh) {
    const cached = cache.get(cacheKey);
    if (isCacheValid(cached)) {
      console.log(`📦 Cache hit: ${endpoint}`);
      // Trigger background refresh if data is stale
      if (isCacheStale(cached) && backgroundRefresh) {
        console.log(`🔄 Background refresh: ${endpoint}`);
        fetchData(endpoint, fetchFn, params, { forceRefresh: true }).catch(console.error);
      }
      return cached.data;
    }
  }
  
  // Check for pending request (deduplication)
  if (pendingRequests.has(cacheKey)) {
    console.log(`⏳ Waiting for pending request: ${endpoint}`);
    return pendingRequests.get(cacheKey);
  }
  
  // Create new request
  console.log(`🌐 Fetching: ${endpoint}`);
  const requestPromise = fetchWithRetry(fetchFn)
    .then(data => {
      // Store in cache
      cache.set(cacheKey, {
        data,
        timestamp: Date.now()
      });
      pendingRequests.delete(cacheKey);
      return data;
    })
    .catch(error => {
      pendingRequests.delete(cacheKey);
      throw error;
    });
  
  pendingRequests.set(cacheKey, requestPromise);
  return requestPromise;
};

/**
 * Clear specific cache entry or all cache
 */
export const clearCache = (endpoint, params) => {
  if (endpoint) {
    const cacheKey = generateCacheKey(endpoint, params);
    cache.delete(cacheKey);
  } else {
    cache.clear();
  }
};

/**
 * Data Service API
 */
export const dataService = {
  /**
   * Get all employees with caching
   */
  async getEmployees(options = {}) {
    return fetchData('employees', () => employeeApi.getEmployees(), {}, options);
  },
  
  /**
   * Get all admins with caching
   */
  async getAdmins(options = {}) {
    return fetchData('admins', () => adminApi.getAdmins(), {}, options);
  },
  
  /**
   * Get combined employees and admins with caching
   */
  async getAllUsers(options = {}) {
    return fetchData('allUsers', () => adminApi.getAllEmployeesAndAdmins(), {}, options);
  },
  
  /**
   * Get employee by ID with caching
   */
  async getEmployeeById(employeeId, options = {}) {
    return fetchData('employeeById', () => employeeApi.getEmployeeById(employeeId), { id: employeeId }, options);
  },
  
  /**
   * Get dashboard stats with short cache
   */
  async getDashboardStats(options = {}) {
    // Use shorter cache for stats
    const shortCacheOptions = { ...options, ttl: 60000 }; // 1 minute
    return fetchData('dashboardStats', () => adminApi.getDashboardStats(), {}, shortCacheOptions);
  },
  
  /**
   * Invalidate cache for specific endpoints
   */
  invalidateEmployees() {
    clearCache('employees');
    clearCache('allUsers');
  },
  
  invalidateAdmins() {
    clearCache('admins');
    clearCache('allUsers');
  },
  
  invalidateAll() {
    clearCache();
  },
  
  /**
   * Get cache statistics for debugging
   */
  getCacheStats() {
    return {
      size: cache.size,
      keys: Array.from(cache.keys()),
      entries: Array.from(cache.entries()).map(([key, entry]) => ({
        key,
        age: Date.now() - entry.timestamp,
        isValid: isCacheValid(entry),
        isStale: isCacheStale(entry)
      }))
    };
  }
};

export default dataService;
