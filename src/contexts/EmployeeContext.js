import React, { createContext, useContext, useCallback } from 'react';
import { useEmployees as useEmployeesHook } from '../hooks/useEmployees';
import { dataService } from '../services/dataService';

const EmployeeContext = createContext();

export function EmployeeProvider({ children }) {
  // Use the new robust useEmployees hook
  const {
    employees,
    admins,
    allUsers,
    loading,
    error,
    lastRefreshed,
    refresh,
    getEmployeeById,
    getAdminById,
    searchEmployees,
    getEmployeesByDepartment,
    getEmployeesByStatus,
    totalEmployees,
    totalAdmins,
    totalUsers
  } = useEmployeesHook({
    autoFetch: true,
    backgroundRefresh: true,
    onError: (err) => {
      console.error('❌ EmployeeContext: Error loading employees:', err);
    },
    onSuccess: ({ employees, admins }) => {
      console.log('✅ EmployeeContext: Successfully loaded employee data', {
        employees: employees.length,
        admins: admins.length
      });
    }
  });

  /**
   * Add a new employee with cache invalidation
   */
  const addEmployee = useCallback(async (employeeData) => {
    try {
      // Validate required fields
      if (!employeeData.first_name || !employeeData.last_name) {
        throw new Error('First name and last name are required');
      }
      
      if (!employeeData.email) {
        throw new Error('Email is required');
      }
      
      if (!employeeData.department) {
        throw new Error('Department is required');
      }
      
      if (!employeeData.position) {
        throw new Error('Position is required');
      }
      
      const { employeeApi } = await import('../utils/supabase');
      const newEmployee = await employeeApi.createEmployee(employeeData);
      
      // Invalidate cache and refresh
      dataService.invalidateEmployees();
      await refresh();
      
      return newEmployee;
    } catch (err) {
      console.error('❌ Error adding employee:', err);
      throw err;
    }
  }, [refresh]);

  /**
   * Update an employee with cache invalidation
   */
  const updateEmployee = useCallback(async (employeeId, updates) => {
    try {
      const { employeeApi } = await import('../utils/supabase');
      const updatedEmployee = await employeeApi.updateEmployee(employeeId, updates);
      
      // Invalidate cache and refresh
      dataService.invalidateEmployees();
      await refresh();
      
      return updatedEmployee;
    } catch (err) {
      console.error('❌ Error updating employee:', err);
      throw err;
    }
  }, [refresh]);

  /**
   * Delete an employee with cache invalidation
   */
  const deleteEmployee = useCallback(async (employeeId) => {
    try {
      const { employeeApi } = await import('../utils/supabase');
      await employeeApi.deleteEmployee(employeeId);
      
      // Invalidate cache and refresh
      dataService.invalidateEmployees();
      await refresh();
    } catch (err) {
      console.error('❌ Error deleting employee:', err);
      throw err;
    }
  }, [refresh]);

  /**
   * Refresh employees data
   */
  const refreshEmployees = useCallback(async () => {
    dataService.invalidateEmployees();
    return refresh();
  }, [refresh]);

  // Utility functions for the data structure
  const getEmployeeFullName = useCallback((employee) => {
    if (!employee) return 'Unknown Employee';
    if (employee.first_name && employee.last_name) {
      return `${employee.first_name} ${employee.last_name}`.trim();
    }
    return employee.name || 'Unknown Employee';
  }, []);

  const getEmployeesByPosition = useCallback((position) => {
    return employees.filter(emp => emp.position === position);
  }, [employees]);

  const getPositionOptions = useCallback((department) => {
    const positionMap = {
      'Administration': ['General Manager', 'IT Manager'],
      'Development': ['Front End Developer', 'Back End Developer', 'Application Developer', 'Web Developer', 'AI Developer', 'PLC Programmer', 'Embedded System Engineer'],
      'Design': ['UX/UI Designer'],
      'Interns': ['Front End Developer', 'Back End Developer', 'Application Developer', 'Web Developer', 'AI Developer', 'UX/UI Designer', 'PLC Programmer', 'Embedded System Engineer']
    };
    return positionMap[department] || [];
  }, []);

  const value = {
    // Data
    employees,
    admins,
    loading,
    error,
    lastRefreshed,
    
    // CRUD Operations
    addEmployee,
    updateEmployee,
    deleteEmployee,
    refreshEmployees: refresh,
    
    // Utility functions
    getEmployeeFullName,
    getEmployeesByDepartment,
    getEmployeesByPosition,
    getPositionOptions,
    getEmployeeById,
    getAdminById,
    searchEmployees,
    getEmployeesByStatus,
    
    // Stats
    totalEmployees,
    totalAdmins,
    totalUsers
  };

  return (
    <EmployeeContext.Provider value={value}>
      {children}
    </EmployeeContext.Provider>
  );
}

export function useEmployees() {
  const context = useContext(EmployeeContext);
  if (!context) {
    throw new Error('useEmployees must be used within an EmployeeProvider');
  }
  return context;
}

// Alias for backward compatibility
export const useEmployeesContext = useEmployees;

export default EmployeeContext;
