"use client";

import {
  useCallback,
  useEffect,
  useState,
  type FormEvent,
} from "react";

import { useRouter } from "next/navigation";

import {
  Users,
  UserPlus,
  Shield,
  ShieldCheck,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  Loader2,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  X,
  Save,
  Plus,
} from "lucide-react";

// ============================================
// TYPES
// ============================================

type Permission =
  | "orders.view"
  | "orders.confirm"
  | "orders.complete"
  | "orders.cancel";

interface StaffRole {
  id: string;
  name: string;
  description: string | null;
  is_system_role: boolean;
  created_at: string;
  permissions: string[];
  staff_count: number;
}

interface StaffMember {
  id: string;
  user_id: string;
  role_id: string;
  is_active: boolean;
  created_at: string;
  name: string;
  email: string;
  role_name: string;
  role_description: string | null;
  is_system_role: boolean;
  permissions: string[];
}

interface ApiResponse {
  success: boolean;
  error?: string;
  message?: string;
  roles?: StaffRole[];
  staff?: StaffMember[] | StaffMember;
}

interface StaffForm {
  name: string;
  email: string;
  password: string;
  roleId: string;
}

interface RoleForm {
  name: string;
  description: string;
  permissions: Permission[];
}

const PERMISSIONS: {
  value: Permission;
  label: string;
  description: string;
}[] = [
  {
    value: "orders.view",
    label: "View Orders",
    description: "Access the staff order dashboard.",
  },
  {
    value: "orders.confirm",
    label: "Confirm Orders",
    description: "Confirm pending customer orders.",
  },
  {
    value: "orders.complete",
    label: "Complete Orders",
    description: "Mark confirmed orders as completed.",
  },
  {
    value: "orders.cancel",
    label: "Cancel Orders",
    description: "Cancel orders with a reason.",
  },
];

const EMPTY_STAFF_FORM: StaffForm = {
  name: "",
  email: "",
  password: "",
  roleId: "",
};

const EMPTY_ROLE_FORM: RoleForm = {
  name: "",
  description: "",
  permissions: ["orders.view"],
};

// ============================================
// API HELPERS
// ============================================

async function requestApi(
  url: string,
  options: RequestInit = {}
): Promise<ApiResponse> {
  const response = await fetch(url, {
    ...options,
    credentials: "same-origin",
    cache: "no-store",
  });

  let data: ApiResponse;

  try {
    data = (await response.json()) as ApiResponse;
  } catch {
    throw new Error(
      `Server returned an invalid response (${response.status}).`
    );
  }

  if (!response.ok || !data.success) {
    throw new Error(
      data.error || "Unable to complete the request."
    );
  }

  return data;
}

function errorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "An unexpected error occurred.";
}

function displayRoleName(name: string): string {
  return name
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

// Password requirements must match /api/admin/staff validation.
function getStaffPasswordErrors(password: string): string[] {
  const errors: string[] = [];
  if (password.length < 12) errors.push("At least 12 characters");
  if (password.length > 128) errors.push("No more than 128 characters");
  if (!/[A-Z]/.test(password)) errors.push("One uppercase letter (A–Z)");
  if (!/[a-z]/.test(password)) errors.push("One lowercase letter (a–z)");
  if (!/[0-9]/.test(password)) errors.push("One number (0–9)");
  if (!/[^a-zA-Z0-9]/.test(password)) errors.push("One special character (!@#$% etc.)");
  return errors;
}

const PASSWORD_RULES = [
  { label: "12–128 characters", check: (value: string) => value.length >= 12 && value.length <= 128 },
  { label: "One uppercase letter (A–Z)", check: (value: string) => /[A-Z]/.test(value) },
  { label: "One lowercase letter (a–z)", check: (value: string) => /[a-z]/.test(value) },
  { label: "One number (0–9)", check: (value: string) => /[0-9]/.test(value) },
  { label: "One special character (!@#$% etc.)", check: (value: string) => /[^a-zA-Z0-9]/.test(value) },
];

// ============================================
// MAIN COMPONENT
// ============================================

export default function StaffManager() {
  const router = useRouter();

  const [roles, setRoles] = useState<StaffRole[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [activeTab, setActiveTab] = useState<
    "staff" | "roles"
  >("staff");

  const [staffForm, setStaffForm] =
    useState<StaffForm>(EMPTY_STAFF_FORM);

  const [roleForm, setRoleForm] =
    useState<RoleForm>(EMPTY_ROLE_FORM);

  const [showPassword, setShowPassword] =
    useState(false);
  const [passwordTouched, setPasswordTouched] = useState(false);
  const [staffSubmitAttempted, setStaffSubmitAttempted] = useState(false);
  const [passwordFieldError, setPasswordFieldError] = useState("");

  const [editingStaff, setEditingStaff] =
    useState<StaffMember | null>(null);

  const [selectedRoleId, setSelectedRoleId] =
    useState("");

  const [editingRole, setEditingRole] =
    useState<StaffRole | null>(null);

  const [deletingRole, setDeletingRole] =
    useState<StaffRole | null>(null);

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  function clearMessages() {
    setError("");
    setSuccess("");
  }

  // ==========================================
  // FETCH STAFF AND ROLES
  // ==========================================

  const loadData = useCallback(async () => {
    setLoading(true);

    try {
      const [rolesResult, staffResult] =
        await Promise.all([
          requestApi("/api/admin/roles"),
          requestApi("/api/admin/staff"),
        ]);

      setRoles(rolesResult.roles ?? []);

      setStaff(
        Array.isArray(staffResult.staff)
          ? staffResult.staff
          : []
      );
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // ==========================================
  // VALIDATE STAFF FORM
  // ==========================================

  function validateStaffForm(): string | null {
    const name = staffForm.name.trim();
    const email = normalizeEmail(staffForm.email);
    const password = staffForm.password;

    if (name.length < 2 || name.length > 100) {
      return "Staff name must contain 2–100 characters.";
    }

    if (
      email.length > 255 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      return "Enter a valid email address.";
    }

    const passwordErrors = getStaffPasswordErrors(password);
    if (passwordErrors.length > 0) {
      return `Password requirements not met: ${passwordErrors.join("; ")}.`;
    }

    const role = roles.find(
      (item) => item.id === staffForm.roleId
    );

    if (!role || role.is_system_role) {
      return "Select a valid custom staff role.";
    }

    if (!role.permissions.includes("orders.view")) {
      return "The selected role must allow viewing orders.";
    }

    return null;
  }

  // ==========================================
  // CREATE STAFF ACCOUNT
  // ==========================================

  async function handleCreateStaff(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (saving) return;

    clearMessages();
    setStaffSubmitAttempted(true);
    setPasswordTouched(true);
    setPasswordFieldError("");

    const validationError = validateStaffForm();

    if (validationError) {
      setError(validationError);
      if (getStaffPasswordErrors(staffForm.password).length > 0) {
        setPasswordFieldError(
          `Missing: ${getStaffPasswordErrors(staffForm.password).join("; ")}.`
        );
      }
      return;
    }

    setSaving(true);

    try {
      await requestApi("/api/admin/staff", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: staffForm.name.trim(),
          email: normalizeEmail(staffForm.email),
          password: staffForm.password,
          roleId: staffForm.roleId,
        }),
      });

      setSuccess(
        `Staff account for ${staffForm.name.trim()} created successfully.`
      );

      setStaffForm(EMPTY_STAFF_FORM);
      setShowPassword(false);
      setPasswordTouched(false);
      setStaffSubmitAttempted(false);
      setPasswordFieldError("");

      await loadData();
      router.refresh();
    } catch (err) {
      const message = errorMessage(err);
      setError(message);
      if (/password/i.test(message)) {
        setPasswordFieldError(message);
      }
    } finally {
      setSaving(false);
    }
  }

  // ==========================================
  // UPDATE STAFF
  // ==========================================

  async function updateStaff(
    member: StaffMember,
    payload: {
      roleId?: string;
      isActive?: boolean;
    }
  ) {
    if (saving) return;

    clearMessages();
    setSaving(true);

    try {
      await requestApi(
        `/api/admin/staff/${member.id}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        }
      );

      setEditingStaff(null);

      setSuccess(
        `${member.name}'s staff account updated successfully.`
      );

      await loadData();
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  // ==========================================
  // DEACTIVATE STAFF ACCESS
  // ==========================================

  async function deactivateStaff(
    member: StaffMember
  ) {
    if (saving) return;

    if (
      !window.confirm(
        `Deactivate ${member.name}'s staff account? Their existing login sessions will be revoked.`
      )
    ) {
      return;
    }

    clearMessages();
    setSaving(true);

    try {
      await requestApi(
        `/api/admin/staff/${member.id}`,
        {
          method: "DELETE",
        }
      );

      setSuccess(
        `${member.name}'s staff access has been deactivated.`
      );

      await loadData();
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  // ==========================================
  // ROLE FORM HELPERS
  // ==========================================

  function togglePermission(permission: Permission) {
    setRoleForm((previous) => {
      const exists =
        previous.permissions.includes(permission);

      return {
        ...previous,
        permissions: exists
          ? previous.permissions.filter(
              (item) => item !== permission
            )
          : [...previous.permissions, permission],
      };
    });
  }

  function openRoleEditor(role: StaffRole) {
    if (role.is_system_role) return;

    clearMessages();

    setEditingRole(role);

    setRoleForm({
      name: displayRoleName(role.name),
      description: role.description ?? "",
      permissions: PERMISSIONS.filter((permission) =>
        role.permissions.includes(permission.value)
      ).map((permission) => permission.value),
    });
  }

  function closeRoleEditor() {
    if (saving) return;

    setEditingRole(null);
    setRoleForm(EMPTY_ROLE_FORM);
    clearMessages();
  }

  function validateRoleForm(): string | null {
    const name = roleForm.name.trim();

    if (
      name.length < 2 ||
      name.length > 100 ||
      !/^[a-zA-Z][a-zA-Z0-9 _-]*$/.test(name)
    ) {
      return (
        "Role name must contain 2–100 characters " +
        "and use letters, numbers, spaces, hyphens or underscores."
      );
    }

    if (roleForm.description.length > 500) {
      return "Role description is too long.";
    }

    if (roleForm.permissions.length === 0) {
      return "Select at least one permission.";
    }

    if (
      !roleForm.permissions.includes("orders.view")
    ) {
      return (
        "Staff roles must include View Orders " +
        "to be assignable to employees."
      );
    }

    return null;
  }

  // ==========================================
  // CREATE OR UPDATE ROLE
  // ==========================================

  async function handleSaveRole(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (saving) return;

    clearMessages();

    const validationError = validateRoleForm();

    if (validationError) {
      setError(validationError);
      return;
    }

    setSaving(true);

    try {
      const payload = {
        name: roleForm.name.trim(),
        description: roleForm.description.trim(),
        permissions: roleForm.permissions,
      };

      if (editingRole) {
        await requestApi(
          `/api/admin/roles/${editingRole.id}`,
          {
            method: "PATCH",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify(payload),
          }
        );

        setSuccess("Staff role updated successfully.");
      } else {
        await requestApi("/api/admin/roles", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        });

        setSuccess("Staff role created successfully.");
      }

      setRoleForm(EMPTY_ROLE_FORM);
      setEditingRole(null);

      await loadData();
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  // ==========================================
  // DELETE CUSTOM ROLE
  // ==========================================

  async function handleDeleteRole() {
    if (!deletingRole || saving) return;

    const role = deletingRole;

    clearMessages();
    setSaving(true);

    try {
      await requestApi(
        `/api/admin/roles/${role.id}`,
        {
          method: "DELETE",
        }
      );

      setDeletingRole(null);

      setSuccess(
        `Role "${displayRoleName(role.name)}" deleted.`
      );

      await loadData();
      router.refresh();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  // ==========================================
  // STATISTICS
  // ==========================================

  const activeStaffCount = staff.filter(
    (member) =>
      member.is_active && !member.is_system_role
  ).length;

  const inactiveStaffCount = staff.filter(
    (member) =>
      !member.is_active && !member.is_system_role
  ).length;

  const customRoles = roles.filter(
    (role) => !role.is_system_role
  );

  const manageableStaff = staff.filter(
    (member) => !member.is_system_role
  );

  // ==========================================
  // UI
  // ==========================================

  return (
    <div className="space-y-7">
      {/* HEADER */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-[#a66a42]">
            Brew & Bean Administration
          </p>

          <h1 className="text-3xl font-extrabold text-[#321e18]">
            Staff & Roles
          </h1>

          <p className="mt-2 text-sm text-stone-500">
            Manage employee accounts, access and permissions.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            clearMessages();
            void loadData();
          }}
          disabled={loading || saving}
          className="inline-flex items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm font-semibold text-[#321e18] hover:bg-stone-50 disabled:opacity-50"
        >
          <RefreshCw
            size={17}
            className={loading ? "animate-spin" : ""}
          />
          Refresh
        </button>
      </div>

      {/* FEEDBACK */}
      {success && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700"
        >
          <CheckCircle2 size={20} />
          {success}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"
        >
          <AlertCircle
            size={20}
            className="mt-0.5 shrink-0"
          />
          <span>{error}</span>
        </div>
      )}

      {/* STATISTICS */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <Users
            size={25}
            className="mb-3 text-[#a66a42]"
          />
          <p className="text-sm text-stone-500">
            Active Employees
          </p>
          <p className="mt-2 text-3xl font-bold text-[#321e18]">
            {activeStaffCount}
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <EyeOff
            size={25}
            className="mb-3 text-stone-500"
          />
          <p className="text-sm text-stone-500">
            Inactive Employees
          </p>
          <p className="mt-2 text-3xl font-bold text-[#321e18]">
            {inactiveStaffCount}
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <Shield
            size={25}
            className="mb-3 text-[#a66a42]"
          />
          <p className="text-sm text-stone-500">
            Custom Staff Roles
          </p>
          <p className="mt-2 text-3xl font-bold text-[#321e18]">
            {customRoles.length}
          </p>
        </div>
      </div>

      {/* TABS */}
      <div
        role="tablist"
        aria-label="Staff management sections"
        className="flex gap-2 border-b border-stone-200"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "staff"}
          onClick={() => {
            clearMessages();
            setActiveTab("staff");
          }}
          className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-bold ${
            activeTab === "staff"
              ? "border-[#a66a42] text-[#321e18]"
              : "border-transparent text-stone-500"
          }`}
        >
          <Users size={17} />
          Employees
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "roles"}
          onClick={() => {
            clearMessages();
            setActiveTab("roles");
          }}
          className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-bold ${
            activeTab === "roles"
              ? "border-[#a66a42] text-[#321e18]"
              : "border-transparent text-stone-500"
          }`}
        >
          <ShieldCheck size={17} />
          Roles & Permissions
        </button>
      </div>

      {/* =====================================
          STAFF TAB
      ===================================== */}
      {activeTab === "staff" && (
        <div className="space-y-7">
          {/* CREATE STAFF */}
          <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
            <div className="mb-6 flex items-center gap-3">
              <div className="rounded-xl bg-[#f8f4ed] p-3 text-[#a66a42]">
                <UserPlus size={22} />
              </div>

              <div>
                <h2 className="text-xl font-bold text-[#321e18]">
                  Create Staff Account
                </h2>

                <p className="mt-1 text-sm text-stone-500">
                  Create a separate employee login.
                </p>
              </div>
            </div>

            {customRoles.length === 0 && (
              <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                No custom roles exist yet. Open the
                Roles & Permissions tab and create a
                waiter or salesman role first.
              </div>
            )}

            <form
              onSubmit={handleCreateStaff}
              noValidate
              className="grid gap-5 md:grid-cols-2"
            >
              {/* NAME */}
              <div>
                <label
                  htmlFor="staff-name"
                  className="mb-2 block text-sm font-semibold"
                >
                  Full Name *
                </label>

                <input
                  id="staff-name"
                  required
                  minLength={2}
                  maxLength={100}
                  value={staffForm.name}
                  onChange={(event) =>
                    setStaffForm((previous) => ({
                      ...previous,
                      name: event.target.value,
                    }))
                  }
                  placeholder="e.g. Ali Hassan"
                  className="w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-[#a66a42]"
                />
              </div>

              {/* EMAIL */}
              <div>
                <label
                  htmlFor="staff-email"
                  className="mb-2 block text-sm font-semibold"
                >
                  Staff Email *
                </label>

                <input
                  id="staff-email"
                  type="email"
                  required
                  maxLength={255}
                  value={staffForm.email}
                  onChange={(event) =>
                    setStaffForm((previous) => ({
                      ...previous,
                      email: event.target.value,
                    }))
                  }
                  placeholder="employee@example.com"
                  autoComplete="off"
                  className="w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-[#a66a42]"
                />
              </div>

              {/* PASSWORD */}
              <div>
                <label
                  htmlFor="staff-password"
                  className="mb-2 block text-sm font-semibold"
                >
                  Temporary Password *
                </label>

                <div className="relative">
                  <KeyRound
                    size={18}
                    aria-hidden="true"
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-stone-400"
                  />

                  <input
                    id="staff-password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={12}
                    maxLength={128}
                    value={staffForm.password}
                    aria-invalid={Boolean(passwordFieldError) || ((passwordTouched || staffSubmitAttempted) && getStaffPasswordErrors(staffForm.password).length > 0)}
                    aria-describedby="staff-password-rules staff-password-error"
                    onBlur={() => setPasswordTouched(true)}
                    onChange={(event) => {
                      setStaffForm((previous) => ({
                        ...previous,
                        password: event.target.value,
                      }));
                      setPasswordFieldError("");
                      setPasswordTouched(true);
                    }}
                    autoComplete="new-password"
                    placeholder="Strong temporary password"
                    className="w-full rounded-xl border border-stone-300 py-3 pl-11 pr-12 outline-none focus:border-[#a66a42]"
                  />

                  <button
                    type="button"
                    onClick={() =>
                      setShowPassword((previous) => !previous)
                    }
                    aria-label={
                      showPassword
                        ? "Hide password"
                        : "Show password"
                    }
                    aria-pressed={showPassword}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-2 text-stone-500 hover:bg-stone-100"
                  >
                    {showPassword ? (
                      <EyeOff size={19} />
                    ) : (
                      <Eye size={19} />
                    )}
                  </button>
                </div>

                <div
                  id="staff-password-rules"
                  className="mt-3 rounded-xl border border-stone-200 bg-[#faf7f2] p-4"
                >
                  <p className="mb-3 text-xs font-bold text-[#321e18]">
                    Password requirements
                  </p>
                  <ul className="space-y-2">
                    {PASSWORD_RULES.map((rule) => {
                      const passed = rule.check(staffForm.password);
                      return (
                        <li key={rule.label} className="flex items-center gap-2 text-xs">
                          {passed ? (
                            <CheckCircle2 size={16} className="shrink-0 text-emerald-600" />
                          ) : (
                            <X size={16} className="shrink-0 text-stone-400" />
                          )}
                          <span className={passed ? "font-medium text-emerald-700" : "text-stone-600"}>
                            {rule.label}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                  {staffForm.password.length > 0 &&
                    getStaffPasswordErrors(staffForm.password).length === 0 && (
                      <p className="mt-3 flex items-center gap-2 text-xs font-semibold text-emerald-700">
                        <CheckCircle2 size={16} /> All password requirements met
                      </p>
                    )}
                </div>
                <div id="staff-password-error" aria-live="polite">
                  {passwordFieldError && (
                    <p role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                      {passwordFieldError}
                    </p>
                  )}
                </div>
              </div>

              {/* ROLE */}
              <div>
                <label
                  htmlFor="staff-role"
                  className="mb-2 block text-sm font-semibold"
                >
                  Assigned Role *
                </label>

                <select
                  id="staff-role"
                  required
                  value={staffForm.roleId}
                  onChange={(event) =>
                    setStaffForm((previous) => ({
                      ...previous,
                      roleId: event.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-stone-300 bg-white px-4 py-3 outline-none focus:border-[#a66a42]"
                >
                  <option value="">
                    Select staff role
                  </option>

                  {customRoles
                    .filter((role) =>
                      role.permissions.includes("orders.view")
                    )
                    .map((role) => (
                      <option
                        key={role.id}
                        value={role.id}
                      >
                        {displayRoleName(role.name)}
                      </option>
                    ))}
                </select>
              </div>

              {/* SUBMIT */}
              <div className="md:col-span-2">
                {staffSubmitAttempted && error && (
                  <p role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                    {error}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={
                    saving ||
                    loading ||
                    customRoles.length === 0
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-[#321e18] px-6 py-3 font-bold text-white hover:bg-[#503428] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? (
                    <Loader2
                      size={18}
                      className="animate-spin"
                    />
                  ) : (
                    <UserPlus size={18} />
                  )}

                  Create Staff Account
                </button>
              </div>
            </form>
          </section>

          {/* STAFF LIST */}
          <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
            <div className="border-b border-stone-100 p-6">
              <h2 className="text-xl font-bold text-[#321e18]">
                Staff Accounts
              </h2>

              <p className="mt-2 text-sm text-stone-500">
                Active and inactive employee accounts.
                Super Admin accounts are excluded from editing.
              </p>
            </div>

            {loading ? (
              <div className="flex items-center justify-center gap-3 p-12 text-stone-500">
                <Loader2
                  size={22}
                  className="animate-spin"
                />
                Loading employees...
              </div>
            ) : manageableStaff.length === 0 ? (
              <div className="p-12 text-center">
                <Users
                  size={40}
                  className="mx-auto mb-3 text-stone-300"
                />
                <p className="font-semibold text-[#321e18]">
                  No employees yet
                </p>
                <p className="mt-2 text-sm text-stone-500">
                  Create your first staff account above.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-stone-100">
                {manageableStaff.map((member) => (
                  <div
                    key={member.id}
                    className="flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between"
                  >
                    <div className="flex items-start gap-4">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#f8f4ed] text-[#a66a42]">
                        <Users size={23} />
                      </div>

                      <div className="min-w-0">
                        <h3 className="font-bold text-[#321e18]">
                          {member.name}
                        </h3>

                        <p className="mt-1 break-all text-sm text-stone-500">
                          {member.email}
                        </p>

                        <div className="mt-3 flex flex-wrap gap-2">
                          <span className="rounded-full bg-stone-100 px-3 py-1 text-xs font-medium text-stone-700">
                            {displayRoleName(member.role_name)}
                          </span>

                          <span
                            className={`rounded-full px-3 py-1 text-xs font-semibold ${
                              member.is_active
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-red-50 text-red-700"
                            }`}
                          >
                            {member.is_active
                              ? "Active"
                              : "Inactive"}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => {
                          clearMessages();
                          setEditingStaff(member);
                          setSelectedRoleId(member.role_id);
                        }}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#f8f4ed] px-4 py-2.5 text-sm font-semibold text-[#321e18] hover:bg-[#e7dac9] disabled:opacity-50"
                      >
                        <Pencil size={16} />
                        Change Role
                      </button>

                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => {
                          if (member.is_active) {
                            void deactivateStaff(member);
                          } else {
                            void updateStaff(member, {
                              isActive: true,
                            });
                          }
                        }}
                        className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold disabled:opacity-50 ${
                          member.is_active
                            ? "bg-red-50 text-red-700 hover:bg-red-100"
                            : "bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                        }`}
                      >
                        {member.is_active ? (
                          <EyeOff size={16} />
                        ) : (
                          <Eye size={16} />
                        )}

                        {member.is_active
                          ? "Deactivate"
                          : "Activate"}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* =====================================
          ROLES TAB
      ===================================== */}
      {activeTab === "roles" && (
        <div className="space-y-7">
          {/* CREATE ROLE */}
          <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
            <div className="mb-6 flex items-center gap-3">
              <div className="rounded-xl bg-[#f8f4ed] p-3 text-[#a66a42]">
                <Plus size={22} />
              </div>

              <div>
                <h2 className="text-xl font-bold text-[#321e18]">
                  Create Custom Role
                </h2>

                <p className="mt-1 text-sm text-stone-500">
                  Define responsibilities before creating staff accounts.
                </p>
              </div>
            </div>

            <form
              onSubmit={handleSaveRole}
              className="space-y-5"
            >
              <div className="grid gap-5 md:grid-cols-2">
                <div>
                  <label
                    htmlFor="role-name"
                    className="mb-2 block text-sm font-semibold"
                  >
                    Role Name *
                  </label>

                  <input
                    id="role-name"
                    required
                    minLength={2}
                    maxLength={100}
                    disabled={saving || !!editingRole}
                    value={editingRole ? "" : roleForm.name}
                    onChange={(event) =>
                      setRoleForm((previous) => ({
                        ...previous,
                        name: event.target.value,
                      }))
                    }
                    placeholder="e.g. Waiter"
                    className="w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-[#a66a42] disabled:opacity-50"
                  />
                </div>

                <div>
                  <label
                    htmlFor="role-description"
                    className="mb-2 block text-sm font-semibold"
                  >
                    Description
                  </label>

                  <input
                    id="role-description"
                    maxLength={500}
                    disabled={saving || !!editingRole}
                    value={
                      editingRole ? "" : roleForm.description
                    }
                    onChange={(event) =>
                      setRoleForm((previous) => ({
                        ...previous,
                        description: event.target.value,
                      }))
                    }
                    placeholder="e.g. Handles customer orders"
                    className="w-full rounded-xl border border-stone-300 px-4 py-3 outline-none focus:border-[#a66a42] disabled:opacity-50"
                  />
                </div>
              </div>

              <div>
                <p className="mb-3 text-sm font-semibold text-stone-700">
                  Role Permissions *
                </p>

                <div className="grid gap-3 md:grid-cols-2">
                  {PERMISSIONS.map((permission) => (
                    <label
                      key={permission.value}
                      className="flex items-start gap-3 rounded-xl border border-stone-200 p-4"
                    >
                      <input
                        type="checkbox"
                        checked={
                          !editingRole &&
                          roleForm.permissions.includes(
                            permission.value
                          )
                        }
                        disabled={saving || !!editingRole}
                        onChange={() =>
                          togglePermission(permission.value)
                        }
                        className="mt-1 h-4 w-4 accent-[#321e18]"
                      />

                      <span>
                        <span className="block text-sm font-semibold text-[#321e18]">
                          {permission.label}
                        </span>

                        <span className="mt-1 block text-xs leading-5 text-stone-500">
                          {permission.description}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={saving || !!editingRole}
                className="inline-flex items-center gap-2 rounded-xl bg-[#321e18] px-6 py-3 font-bold text-white hover:bg-[#503428] disabled:opacity-50"
              >
                {saving ? (
                  <Loader2
                    size={18}
                    className="animate-spin"
                  />
                ) : (
                  <Plus size={18} />
                )}
                Create Role
              </button>
            </form>
          </section>

          {/* ROLES LIST */}
          <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
            <div className="border-b border-stone-100 p-6">
              <h2 className="text-xl font-bold text-[#321e18]">
                Existing Roles
              </h2>

              <p className="mt-2 text-sm text-stone-500">
                Manage custom employee roles and permissions.
              </p>
            </div>

            {loading ? (
              <div className="flex items-center justify-center gap-3 p-12 text-stone-500">
                <Loader2
                  size={22}
                  className="animate-spin"
                />
                Loading roles...
              </div>
            ) : roles.length === 0 ? (
              <div className="p-12 text-center text-sm text-stone-500">
                No staff roles found.
              </div>
            ) : (
              <div className="divide-y divide-stone-100">
                {roles.map((role) => (
                  <div
                    key={role.id}
                    className="flex flex-col gap-4 p-5 lg:flex-row lg:items-start lg:justify-between"
                  >
                    <div className="flex items-start gap-4">
                      <div className="rounded-xl bg-[#f8f4ed] p-3 text-[#a66a42]">
                        <ShieldCheck size={22} />
                      </div>

                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-bold text-[#321e18]">
                            {displayRoleName(role.name)}
                          </h3>

                          {role.is_system_role && (
                            <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                              Protected System Role
                            </span>
                          )}
                        </div>

                        <p className="mt-2 text-sm text-stone-500">
                          {role.description ||
                            "No description provided."}
                        </p>

                        <p className="mt-2 text-xs font-medium text-stone-500">
                          {role.staff_count} assigned account(s)
                        </p>

                        <div className="mt-3 flex flex-wrap gap-2">
                          {role.permissions.map((permission) => (
                            <span
                              key={permission}
                              className="rounded-lg bg-[#f8f4ed] px-3 py-1.5 text-xs font-semibold text-[#6b442d]"
                            >
                              {permission}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    {!role.is_system_role && (
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => openRoleEditor(role)}
                          className="inline-flex items-center gap-2 rounded-lg bg-[#f8f4ed] px-4 py-2.5 text-sm font-semibold text-[#321e18] hover:bg-[#e7dac9] disabled:opacity-50"
                        >
                          <Pencil size={16} />
                          Edit
                        </button>

                        <button
                          type="button"
                          disabled={
                            saving ||
                            Number(role.staff_count) > 0
                          }
                          onClick={() => {
                            clearMessages();
                            setDeletingRole(role);
                          }}
                          title={
                            Number(role.staff_count) > 0
                              ? "Reassign employees before deleting this role."
                              : "Delete this role"
                          }
                          className="inline-flex items-center gap-2 rounded-lg bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                        >
                          <Trash2 size={16} />
                          Delete
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* =====================================
          CHANGE STAFF ROLE MODAL
      ===================================== */}
      {editingStaff && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-staff-title"
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="mb-5 flex items-center justify-between">
              <h2
                id="edit-staff-title"
                className="text-xl font-bold text-[#321e18]"
              >
                Change Staff Role
              </h2>

              <button
                type="button"
                disabled={saving}
                onClick={() => setEditingStaff(null)}
                aria-label="Close"
                className="rounded-lg p-2 hover:bg-stone-100"
              >
                <X size={21} />
              </button>
            </div>

            <p className="mb-5 text-sm text-stone-600">
              Assign a new role to{" "}
              <strong>{editingStaff.name}</strong>.
              Their existing sessions will be revoked after
              a role change.
            </p>

            <form
              onSubmit={(event) => {
                event.preventDefault();

                if (selectedRoleId) {
                  void updateStaff(editingStaff, {
                    roleId: selectedRoleId,
                  });
                }
              }}
              className="space-y-5"
            >
              <div>
                <label
                  htmlFor="change-staff-role"
                  className="mb-2 block text-sm font-semibold"
                >
                  New Role
                </label>

                <select
                  id="change-staff-role"
                  required
                  value={selectedRoleId}
                  onChange={(event) =>
                    setSelectedRoleId(event.target.value)
                  }
                  className="w-full rounded-xl border border-stone-300 bg-white px-4 py-3"
                >
                  {customRoles
                    .filter((role) =>
                      role.permissions.includes("orders.view")
                    )
                    .map((role) => (
                      <option
                        key={role.id}
                        value={role.id}
                      >
                        {displayRoleName(role.name)}
                      </option>
                    ))}
                </select>
              </div>

              <button
                type="submit"
                disabled={saving || !selectedRoleId}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#321e18] py-3 font-bold text-white disabled:opacity-50"
              >
                {saving ? (
                  <Loader2
                    size={18}
                    className="animate-spin"
                  />
                ) : (
                  <Save size={18} />
                )}
                Save Staff Role
              </button>
            </form>
          </div>
        </div>
      )}

      {/* =====================================
          EDIT ROLE MODAL
      ===================================== */}
      {editingRole && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/60 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-role-title"
            className="my-auto w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
          >
            <div className="mb-5 flex items-center justify-between">
              <h2
                id="edit-role-title"
                className="text-xl font-bold text-[#321e18]"
              >
                Edit Staff Role
              </h2>

              <button
                type="button"
                disabled={saving}
                onClick={closeRoleEditor}
                aria-label="Close"
                className="rounded-lg p-2 hover:bg-stone-100"
              >
                <X size={21} />
              </button>
            </div>

            <form
              onSubmit={handleSaveRole}
              className="max-h-[75vh] space-y-5 overflow-y-auto pr-1"
            >
              <div>
                <label
                  htmlFor="edit-role-name"
                  className="mb-2 block text-sm font-semibold"
                >
                  Role Name
                </label>

                <input
                  id="edit-role-name"
                  required
                  minLength={2}
                  maxLength={100}
                  value={roleForm.name}
                  onChange={(event) =>
                    setRoleForm((previous) => ({
                      ...previous,
                      name: event.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-stone-300 p-3"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-role-description"
                  className="mb-2 block text-sm font-semibold"
                >
                  Description
                </label>

                <textarea
                  id="edit-role-description"
                  rows={3}
                  maxLength={500}
                  value={roleForm.description}
                  onChange={(event) =>
                    setRoleForm((previous) => ({
                      ...previous,
                      description: event.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-stone-300 p-3"
                />
              </div>

              <div>
                <p className="mb-3 text-sm font-semibold">
                  Permissions
                </p>

                <div className="space-y-3">
                  {PERMISSIONS.map((permission) => (
                    <label
                      key={permission.value}
                      className="flex items-start gap-3 rounded-xl border border-stone-200 p-3"
                    >
                      <input
                        type="checkbox"
                        checked={roleForm.permissions.includes(
                          permission.value
                        )}
                        onChange={() =>
                          togglePermission(permission.value)
                        }
                        className="mt-1 h-4 w-4 accent-[#321e18]"
                      />

                      <span>
                        <span className="block text-sm font-semibold">
                          {permission.label}
                        </span>

                        <span className="text-xs text-stone-500">
                          {permission.description}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#321e18] py-3 font-bold text-white disabled:opacity-50"
              >
                {saving ? (
                  <Loader2
                    size={18}
                    className="animate-spin"
                  />
                ) : (
                  <Save size={18} />
                )}
                Save Role Changes
              </button>
            </form>
          </div>
        </div>
      )}

      {/* =====================================
          DELETE ROLE CONFIRMATION
      ===================================== */}
      {deletingRole && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-role-title"
            className="w-full max-w-md rounded-2xl bg-white p-7 shadow-2xl"
          >
            <h2
              id="delete-role-title"
              className="text-xl font-bold text-[#321e18]"
            >
              Delete Custom Role?
            </h2>

            <p className="mt-3 text-sm leading-6 text-stone-600">
              Are you sure you want to delete{" "}
              <strong>
                {displayRoleName(deletingRole.name)}
              </strong>
              ? This cannot be undone.
            </p>

            <div className="mt-7 flex gap-3">
              <button
                type="button"
                disabled={saving}
                onClick={() => setDeletingRole(null)}
                className="flex-1 rounded-xl border border-stone-300 py-3 font-semibold"
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={
                  saving ||
                  Number(deletingRole.staff_count) > 0
                }
                onClick={() => void handleDeleteRole()}
                className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-red-600 py-3 font-semibold text-white disabled:opacity-50"
              >
                {saving ? (
                  <Loader2
                    size={18}
                    className="animate-spin"
                  />
                ) : (
                  <Trash2 size={18} />
                )}
                Delete Role
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}