// Статусы пользователей по нарастанию прав: гость < зарегистрированный < комментатор < редактор < админ.
export type UserRole = "guest" | "reader" | "commenter" | "editor" | "admin";
export const ROLES: UserRole[] = ["guest", "reader", "commenter", "editor", "admin"];
export const ROLE_LABELS: Record<UserRole, string> = { guest: "Гость", reader: "Зарегистрированный", commenter: "Комментатор", editor: "Редактор", admin: "Администратор" };
/** Роли, которые админ может назначить (админ задаётся секретом, гость — не пользователь). */
export const ASSIGNABLE_ROLES = ["reader", "commenter", "editor"] as const;
export type AssignableRole = (typeof ASSIGNABLE_ROLES)[number];

export const isRole = (value: unknown): value is UserRole => typeof value === "string" && (ROLES as string[]).includes(value);
/** Роль из БД; неизвестное значение — самый низкий уровень пользователя. */
export const normalizeRole = (value: unknown): Exclude<UserRole, "guest"> => (isRole(value) && value !== "guest" ? value : "reader");
export const hasRole = (role: UserRole, atLeast: UserRole) => ROLES.indexOf(role) >= ROLES.indexOf(atLeast);
export const canComment = (role: UserRole) => hasRole(role, "commenter");
export const canEditRole = (role: UserRole) => hasRole(role, "editor");
