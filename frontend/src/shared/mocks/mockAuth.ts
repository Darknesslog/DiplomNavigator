import { MOCK_USERS } from "./user";
import type { LoginResponse, UserProfile } from "../api/auth";
import { sessionKey, useMocks } from "../api/mockMode";

export function mockLogin(email: string, password: string): LoginResponse {
  const user = Object.values(MOCK_USERS).find((item) => item.email === email);
  if (!useMocks || !user || password !== "demo")
    throw new Error("Неверный тестовый логин или пароль");
  return {
    access_token: `mock:${user.role}`,
    token_type: "bearer",
    expires_in: 3600,
  };
}

export function mockProfile(): UserProfile {
  const token = localStorage.getItem(sessionKey);
  const user = Object.values(MOCK_USERS).find(
    (item) => token === `mock:${item.role}`,
  );
  if (!useMocks || !user) throw new Error("Нет тестовой сессии");
  return {
    ...user,
    ...departmentEdits.get(user.id),
    is_active: true,
    department_id: 1,
    department_name: "Кафедра информационных систем",
    student_id: user.role === "student" ? user.id : null,
    supervisor_id: user.role === "nauchruk" ? user.id : null,
  };
}

import type {
  StudentProfile,
  StudentProfileUpdate,
} from "../api/studentProfile";
const departmentEdits = new Map<number, StudentProfileUpdate>();
export function mockDepartmentProfile(): StudentProfile {
  const user = mockProfile();
  if (user.role !== "zavkaf") throw new Error("Недостаточно прав");
  return {
    ...user,
    phone: "",
    registeredAt: null,
    lastLogin: null,
    ...departmentEdits.get(user.id),
  };
}
export function mockUpdateDepartmentProfile(
  input: StudentProfileUpdate,
): StudentProfile {
  const user = mockProfile();
  if (user.role !== "zavkaf") throw new Error("Недостаточно прав");
  if (
    !input.first_name.trim() ||
    !input.last_name.trim() ||
    !/^\S+@\S+\.\S+$/.test(input.email)
  )
    throw new Error("Проверьте имя и почту");
  departmentEdits.set(user.id, { ...input });
  return mockDepartmentProfile();
}
