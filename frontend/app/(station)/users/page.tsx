"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Plus, Search, X } from "lucide-react";
import { api, errorMessage } from "@/lib/client";
import { locales, translateError } from "@/lib/i18n";
import type { Profile } from "@/lib/models";
import { useResource } from "@/lib/use-resource";
import { PageHeading } from "@/components/brand";
import { useWorkspace } from "@/components/session";

function UserDialog({
  user,
  close,
  saved,
}: {
  user?: Profile;
  close: () => void;
  saved: () => void;
}) {
  const { t } = useWorkspace();
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const data = new FormData(e.currentTarget);
    const payload = user
      ? { role: data.get("role"), is_active: data.get("status") === "active" }
      : Object.fromEntries(data);
    try {
      await api<Profile>(user ? "/users/" + user.id : "/users", {
        method: user ? "PATCH" : "POST",
        body: JSON.stringify(payload),
      });
      saved();
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="dialog"
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form onSubmit={submit}>
        <div className="dialog-head">
          <h2 id="dialog-title">{t(user ? "editAccess" : "addUser")}</h2>
          <button
            className="chart-link"
            type="button"
            aria-label={t("close")}
            disabled={busy}
            onClick={close}
          >
            <X size={16} />
          </button>
        </div>
        {user ? (
          <p className="subhead">
            {user.full_name} · {user.email}
          </p>
        ) : (
          <>
            <label className="field">
              {t("fullName")}
              <input name="full_name" maxLength={100} required />
            </label>
            <label className="field">
              {t("emailAddress")}
              <input name="email" type="email" required />
            </label>
            <label className="field">
              {t("initialPassword")}
              <input
                name="password"
                type="password"
                autoComplete="new-password"
                required
                minLength={12}
                maxLength={128}
              />
              <small>{t("passwordHint")}</small>
            </label>
          </>
        )}
        <label className="field">
          {t("role")}
          <select name="role" defaultValue={user?.role || "viewer"}>
            <option value="viewer">{t("viewer")}</option>
            <option value="admin">{t("admin")}</option>
          </select>
        </label>
        {user && (
          <label className="field">
            {t("accountStatus")}
            <select name="status" defaultValue={user.is_active ? "active" : "inactive"}>
              <option value="active">{t("active")}</option>
              <option value="inactive">{t("inactive")}</option>
            </select>
          </label>
        )}
        {error && (
          <p className="error" role="alert">
            {translateError(error, t)}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={close} disabled={busy}>
            {t("cancel")}
          </button>
          <button className="btn primary" disabled={busy}>
            {t(busy ? "saving" : user ? "saveChanges" : "createAccount")}
          </button>
        </div>
      </form>
    </dialog>
  );
}
export default function UsersPage() {
  const { profile, t } = useWorkspace();
  const [revision, reload] = useState(0);
  const response = useResource<Profile[]>(profile.role === "admin" ? "/users" : null, revision);
  const [search, setSearch] = useState("");
  const [editing, edit] = useState<"new" | Profile | null>(null);
  const [notice, setNotice] = useState<"accountCreated" | "accessUpdated" | null>(null);
  if (profile.role !== "admin")
    return (
      <PageHeading
        eyebrow={t("accessControl")}
        title={t("accessRestricted")}
        subtitle={t("adminRequired")}
      />
    );
  const users = response?.value,
    active = users?.filter((u) => u.is_active).length;
  const locale = locales[profile.language];
  const query = search.trim().toLocaleLowerCase(locale);
  const rows = users?.filter((u) =>
    [u.full_name, u.email, u.role, t(u.role)]
      .some((value) => value.toLocaleLowerCase(locale).includes(query)),
  );
  return (
    <>
      <PageHeading
        eyebrow={t("accessControl")}
        title={t("userManagement")}
        subtitle={t("usersSubtitle")}
      >
        <button className="btn primary" onClick={() => edit("new")}>
          <Plus size={15} />
          {t("addUser")}
        </button>
      </PageHeading>
      <div className="summary-strip">
        {[
          [t("totalUsers"), users?.length],
          [t("active"), active],
          [t("inactive"), users && active != null ? users.length - active : null],
        ].map(([label, n]) => (
          <div className="panel summary-cell" key={label}>
            <span>{label}</span>
            <strong>{n ?? "—"}</strong>
          </div>
        ))}
      </div>
      <section className="panel table-panel">
        <div className="table-header">
          <h2>{t("users")}</h2>
          <label className="search">
            <Search size={14} />
            <input
              aria-label={t("searchUsers")}
              placeholder={t("searchUsers")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
        </div>
        {response?.error && (
          <p className="inline-error" role="alert">
            {translateError(response.error, t)}{" "}
            <button className="btn" onClick={() => reload((v) => v + 1)}>
              {t("retry")}
            </button>
          </p>
        )}
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>{t("nameEmail")}</th>
                <th>{t("role")}</th>
                <th>{t("status")}</th>
                <th>{t("access")}</th>
              </tr>
            </thead>
            <tbody>
              {rows?.map((user) => (
                <tr key={user.id}>
                  <td>
                    <b>{user.full_name}</b>
                    <small>{user.email}</small>
                  </td>
                  <td>{t(user.role)}</td>
                  <td>
                    <span className={"status-text" + (user.is_active ? "" : " inactive")}>
                      <i className="dot" />
                      {t(user.is_active ? "active" : "inactive")}
                    </span>
                  </td>
                  <td>
                    <button
                      className="btn"
                      disabled={user.id === profile.id}
                      onClick={() => edit(user)}
                    >
                      {t("edit")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows?.length && (
          <p className="table-meta">
            {t(users
              ? "noMatchingUsers"
              : response?.error
                ? "usersUnavailable"
                : "loadingUsers")}
          </p>
        )}
      </section>
      {notice && (
        <p role="status" className="saved">
          {t(notice)}
        </p>
      )}
      {editing && (
        <UserDialog
          user={editing === "new" ? undefined : editing}
          close={() => edit(null)}
          saved={() => {
            setNotice(editing === "new" ? "accountCreated" : "accessUpdated");
            edit(null);
            reload((v) => v + 1);
          }}
        />
      )}
    </>
  );
}
