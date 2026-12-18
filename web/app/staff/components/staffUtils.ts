import { Employee, Position } from "../staffApi";

export function formatSnilsInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}-${digits.slice(3)}`;
  if (digits.length <= 9) {
    return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  return `${digits.slice(0, 3)}-${digits.slice(3, 6)}-${digits.slice(6, 9)} ${digits.slice(9)}`;
}

export function getEmployeePositions(employee: Employee): Position[] {
  if (employee.positions && employee.positions.length > 0) {
    return employee.positions;
  }
  if (employee.position) {
    return [employee.position];
  }
  return [];
}

export function formatFullName(employee: Employee): string {
  return `${employee.lastName || ""} ${employee.firstName || ""} ${employee.middleName || ""}`
    .replace(/\s+/g, " ")
    .trim();
}
