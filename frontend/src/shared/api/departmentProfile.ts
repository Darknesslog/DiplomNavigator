import { getMe } from "./auth";
import { useMocks } from "./mockMode";
import type { StudentProfile, StudentProfileUpdate } from "./studentProfile";
export async function fetchDepartmentProfile(): Promise<StudentProfile> {
  const user = await getMe();
  if (user.role !== "zavkaf") throw new Error("Недостаточно прав");
  if (useMocks)
    return (await import("../mocks/mockAuth")).mockDepartmentProfile();
  return { ...user, phone: "", registeredAt: null, lastLogin: null };
}
export async function updateDepartmentProfile(
  input: StudentProfileUpdate,
): Promise<StudentProfile> {
  if (!useMocks)
    throw new Error(
      "Сохранение профиля пока не поддерживается серверным контрактом",
    );
  return (await import("../mocks/mockAuth")).mockUpdateDepartmentProfile(input);
}
