import { useState, useEffect } from "react";
import { useBoardContext } from "../shared/BoardContext.tsx";
import { useAuth } from "../shared/auth/AuthProvider.tsx";
import { Save, User as UserIcon, Mail, LogOut } from "lucide-react";

export const SettingsPage = () => {
  const { user: authUser, authEnabled, logout, refresh } = useAuth();
  const { state, ingestUsers, upsertUser } = useBoardContext();
  const user = authUser
    ? (state.usersById[authUser.id] ?? authUser)
    : undefined;
  const [formData, setFormData] = useState({ name: "", email: "" });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!authUser) return;
    ingestUsers([
      {
        id: authUser.id,
        name: authUser.name,
        avatar_url: authUser.avatar_url,
      },
    ]);
    setFormData({ name: authUser.name, email: authUser.email });
  }, [authUser, ingestUsers]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser) return;

    setSaving(true);
    setSaved(false);

    try {
      const res = await fetch(`/api/users/${authUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: formData.name }),
      });

      if (!res.ok) {
        throw new Error(`Save failed: ${res.status}`);
      }

      const updated = (await res.json()) as {
        id: number;
        name: string;
        avatar_url: string;
      };
      upsertUser(updated);
      await refresh();
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      console.error("Failed to save settings", err);
    } finally {
      setSaving(false);
    }
  };

  if (!authUser || !user) {
    return (
      <div className="flex-1 p-8">
        <div className="mx-auto max-w-2xl">
          <div className="h-8 w-48 bg-neutral-200 rounded animate-pulse mb-6" />
          <div className="h-64 bg-neutral-200 rounded-lg animate-pulse" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 p-8">
      <div className="mx-auto max-w-2xl">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-neutral-900 mb-2">Settings</h1>
          <p className="text-neutral-600">
            Manage your account settings and preferences
          </p>
        </div>

        <div className="bg-white rounded-lg border border-neutral-200 p-6">
          <form onSubmit={handleSubmit} className="space-y-6">
            <div>
              <label
                htmlFor="name"
                className="block text-sm font-medium text-neutral-700 mb-2"
              >
                <div className="flex items-center gap-2">
                  <UserIcon className="h-4 w-4" />
                  Display Name
                </div>
              </label>
              <input
                type="text"
                id="name"
                value={formData.name}
                onChange={(e) =>
                  setFormData({ ...formData, name: e.target.value })
                }
                className="w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500"
                required
              />
            </div>

            <div>
              <label
                htmlFor="email"
                className="block text-sm font-medium text-neutral-700 mb-2"
              >
                <div className="flex items-center gap-2">
                  <Mail className="h-4 w-4" />
                  Email
                </div>
              </label>
              <input
                type="email"
                id="email"
                value={formData.email}
                disabled
                className="w-full rounded-md border border-neutral-300 bg-neutral-50 px-3 py-2 text-sm text-neutral-500 cursor-not-allowed"
              />
              <p className="mt-1 text-xs text-neutral-500">
                Email is managed by your Google account
              </p>
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-neutral-200">
              <div>
                {saved && (
                  <p className="text-sm text-green-600">Settings saved!</p>
                )}
              </div>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                <Save className="h-4 w-4" />
                {saving ? "Saving..." : "Save Changes"}
              </button>
            </div>
          </form>
        </div>

        <div className="mt-6 bg-white rounded-lg border border-neutral-200 p-6">
          <h2 className="text-lg font-semibold text-neutral-900 mb-4">
            Profile Picture
          </h2>
          <div className="flex items-center gap-4">
            <div className="h-20 w-20 rounded-full overflow-hidden">
              <img
                src={user.avatar_url}
                alt={user.name}
                className="h-20 w-20 rounded-full object-cover"
              />
            </div>
            <p className="text-sm text-neutral-600">
              Your profile picture is managed by Google.
            </p>
          </div>
        </div>

        {authEnabled && (
          <div className="mt-6 bg-white rounded-lg border border-neutral-200 p-6">
            <h2 className="text-lg font-semibold text-neutral-900 mb-2">
              Session
            </h2>
            <p className="text-sm text-neutral-600 mb-4">
              Sign out of this browser session.
            </p>
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex items-center gap-2 px-4 py-2 border border-neutral-300 rounded-md text-sm font-medium text-neutral-700 hover:bg-neutral-50"
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
