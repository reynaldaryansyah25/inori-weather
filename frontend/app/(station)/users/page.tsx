"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Plus, Search, X } from "lucide-react";
import { api, errorMessage } from "@/lib/client";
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
          <h2 id="dialog-title">{user ? "Edit access" : "Add user"}</h2>
          <button
            className="chart-link"
            type="button"
            aria-label="Close"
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
              Full name
              <input name="full_name" maxLength={100} required />
            </label>
            <label className="field">
              Email address
              <input name="email" type="email" required />
            </label>
            <label className="field">
              Initial password
              <input
                name="password"
                type="password"
                autoComplete="new-password"
                required
                minLength={10}
                maxLength={128}
              />
              <small>10–128 characters</small>
            </label>
          </>
        )}
        <label className="field">
          Role
          <select name="role" defaultValue={user?.role || "viewer"}>
            <option value="viewer">Viewer</option>
            <option value="admin">Administrator</option>
          </select>
        </label>
        {user && (
          <label className="field">
            Account status
            <select name="status" defaultValue={user.is_active ? "active" : "inactive"}>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </label>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="btn" onClick={close} disabled={busy}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? "Saving…" : user ? "Save changes" : "Create account"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
export default function UsersPage() {
  const { profile } = useWorkspace();
  const [revision, reload] = useState(0);
  const response = useResource<Profile[]>(profile.role === "admin" ? "/users" : null, revision);
  const [search, setSearch] = useState("");
  const [editing, edit] = useState<"new" | Profile | null>(null);
  const [notice, setNotice] = useState("");
  if (profile.role !== "admin")
    return (
      <PageHeading
        eyebrow="Administration / Access control"
        title="Access restricted"
        subtitle="Administrator access is required to manage accounts."
      />
    );
  const users = response?.value,
    active = users?.filter((u) => u.is_active).length;
  const rows = users?.filter((u) =>
    (u.full_name + " " + u.email + " " + u.role)
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  return (
    <>
      <PageHeading
        eyebrow="Administration / Access control"
        title="User management"
        subtitle="Station access for Inori staff and external partners."
      >
        <button className="btn primary" onClick={() => edit("new")}>
          <Plus size={15} />
          Add user
        </button>
      </PageHeading>
      <div className="summary-strip">
        {[
          ["Total users", users?.length],
          ["Active", active],
          ["Inactive", users && active != null ? users.length - active : null],
        ].map(([label, n]) => (
          <div className="panel summary-cell" key={label}>
            <span>{label}</span>
            <strong>{n ?? "—"}</strong>
          </div>
        ))}
      </div>
      <section className="panel table-panel">
        <div className="table-header">
          <h2>Users</h2>
          <label className="search">
            <Search size={14} />
            <input
              aria-label="Search users"
              placeholder="Search users"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
        </div>
        {response?.error && (
          <p className="inline-error" role="alert">
            {response.error}{" "}
            <button className="btn" onClick={() => reload((v) => v + 1)}>
              Retry
            </button>
          </p>
        )}
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Name / email</th>
                <th>Role</th>
                <th>Status</th>
                <th>Access</th>
              </tr>
            </thead>
            <tbody>
              {rows?.map((user) => (
                <tr key={user.id}>
                  <td>
                    <b>{user.full_name}</b>
                    <small>{user.email}</small>
                  </td>
                  <td>{user.role === "admin" ? "Administrator" : "Viewer"}</td>
                  <td>
                    <span className={"status-text" + (user.is_active ? "" : " inactive")}>
                      <i className="dot" />
                      {user.is_active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td>
                    <button
                      className="btn"
                      disabled={user.id === profile.id}
                      onClick={() => edit(user)}
                    >
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows?.length && (
          <p className="table-meta">
            {users
              ? "No matching users."
              : response?.error
                ? "Users unavailable."
                : "Loading users…"}
          </p>
        )}
      </section>
      {notice && (
        <p role="status" className="saved">
          {notice}
        </p>
      )}
      {editing && (
        <UserDialog
          user={editing === "new" ? undefined : editing}
          close={() => edit(null)}
          saved={() => {
            setNotice(editing === "new" ? "Account created." : "Access updated.");
            edit(null);
            reload((v) => v + 1);
          }}
        />
      )}
    </>
  );
}
