import { useState, useEffect, useCallback, useRef } from 'react';
import { dataService } from '../services/dataService';

/**
 * Custom hook for employee data with caching and automatic refresh
 * 
 * Features:
 * - Automatic data fetching on mount
 * - Background refresh
 * - Manual refresh capability
 * - Error handling with retry
 * - Loading states
 */
export const useEmployees = (options = {}) => {
  const { 
    autoFetch = true, 
    backgroundRefresh = true,
    onError,
    onSuccess 
  } = options;
  
  const [employees, setEmployees] = useState([]);
  const [admins, setAdmins] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [lastRefreshed, setLastRefreshed] = useState(null);
  
  // Use ref to prevent memory leaks
  const isMounted = useRef(true);
  const refreshInterval = useRef(null);
  
  /**
   * Fetch all user data (employees + admins)
   */
  const fetchAllUsers = useCallback(async (forceRefresh = false) => {
    if (!isMounted.current) return;
    
    setLoading(true);
    setError(null);
    
    try {
      const data = await dataService.getAllUsers({ 
        forceRefresh, 
        backgroundRefresh 
      });
      
      if (!isMounted.current) return;
      
      // Separate employees and admins
      const adminsOnly = data.filter(d => d.role === 'admin' || d.isAdmin === true);
      const employeesOnly = data.filter(d => d.role !== 'admin' && d.isAdmin !== true);
      
      setAllUsers(data);
      setEmployees(employeesOnly);
      setAdmins(adminsOnly);
      setLastRefreshed(new Date());
      
      if (onSuccess) {
        onSuccess({ employees: employeesOnly, admins: adminsOnly, allUsers: data });
      }
      
      return { employees: employeesOnly, admins: adminsOnly, allUsers: data };
    } catch (err) {
      if (!isMounted.current) return;
      
      console.error('❌ Error fetching users:', err);
      setError(err.message || 'Failed to load user data');
      
      if (onError) {
        onError(err);
      }
      
      throw err;
    } finally {
      if (isMounted.current) {
        setLoading(false);
      }
    }
  }, [backgroundRefresh, onError, onSuccess]);
  
  /**
   * Refresh data manually
   */
  const refresh = useCallback(async () => {
    return fetchAllUsers(true);
  }, [fetchAllUsers]);
  
  /**
   * Get employee by ID
   */
  const getEmployeeById = useCallback((id) => {
    return employees.find(emp => emp.id === id || emp.employee_id === id);
  }, [employees]);
  
  /**
   * Get admin by ID
   */
  const getAdminById = useCallback((id) => {
    return admins.find(admin => admin.id === id);
  }, [admins]);
  
  /**
   * Search employees by name, email, or position
   */
  const searchEmployees = useCallback((query) => {
    if (!query || query.trim() === '') return employees;
    
    const lowerQuery = query.toLowerCase();
    return employees.filter(emp => 
      (emp.name && emp.name.toLowerCase().includes(lowerQuery)) ||
      (emp.email && emp.email.toLowerCase().includes(lowerQuery)) ||
      (emp.position && emp.position.toLowerCase().includes(lowerQuery)) ||
      (emp.department && emp.department.toLowerCase().includes(lowerQuery))
    );
  }, [employees]);
  
  /**
   * Filter employees by department
   */
  const getEmployeesByDepartment = useCallback((department) => {
    if (!department || department === 'All Departments') return employees;
    return employees.filter(emp => emp.department === department);
  }, [employees]);
  
  /**
   * Get employees by status
   */
  const getEmployeesByStatus = useCallback((status) => {
    if (!status || status === 'All Status') return employees;
    return employees.filter(emp => 
      (emp.status || 'active').toLowerCase() === status.toLowerCase()
    );
  }, [employees]);
  
  // Initial fetch
  useEffect(() => {
    if (autoFetch) {
      fetchAllUsers();
    }
    
    return () => {
      isMounted.current = false;
      if (refreshInterval.current) {
        clearInterval(refreshInterval.current);
      }
    };
  }, [autoFetch, fetchAllUsers]);
  
  // Set up periodic background refresh (every 5 minutes)
  useEffect(() => {
    if (backgroundRefresh && autoFetch) {
      refreshInterval.current = setInterval(() => {
        console.log('🔄 Background refresh triggered');
        fetchAllUsers(false);
      }, 5 * 60 * 1000); // 5 minutes
    }
    
    return () => {
      if (refreshInterval.current) {
        clearInterval(refreshInterval.current);
      }
    };
  }, [backgroundRefresh, autoFetch, fetchAllUsers]);
  
  return {
    // Data
    employees,
    admins,
    allUsers,
    
    // State
    loading,
    error,
    lastRefreshed,
    
    // Actions
    refresh,
    fetchAllUsers,
    
    // Utilities
    getEmployeeById,
    getAdminById,
    searchEmployees,
    getEmployeesByDepartment,
    getEmployeesByStatus,
    
    // Stats
    totalEmployees: employees.length,
    totalAdmins: admins.length,
    totalUsers: allUsers.length
  };
};

export default useEmployees;
