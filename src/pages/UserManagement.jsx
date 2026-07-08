import { useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Button } from '@/components/ui/button';
import { Shield, Save, RefreshCw, Users, Lock, Plus, UserCog, Building2 } from 'lucide-react';
import Breadcrumb from '@/components/Breadcrumb';
import AddRoleDialog from '@/components/AddRoleDialog';
import ProjectMultiSelect from '@/components/ProjectMultiSelect';

// Application screens / modules shown as columns in the matrix
const MODULES = [
  { key: 'dashboard', label: 'Dashboard' },
  { key: 'projects', label: 'Projects' },
  { key: 'towers', label: 'Towers' },
  { key: 'pod_configurator', label: 'POD Configurator' },
  { key: 'apartments', label: 'Apartments' },
  { key: 'floor_pours', label: 'Floor Pours' },
  { key: 'configuration', label: 'Configuration' },
  { key: 'floor_clearance', label: 'Floor Clearance Module' },
  { key: 'structural_tracker', label: 'Structural Tracker' },
  { key: 'factory', label: 'Factory' },
  { key: 'installation', label: 'Installation' },
  { key: 'site_reports', label: 'Site Reports' },
  { key: 'factory_reports', label: 'Factory Reports' },
  { key: 'holidays', label: 'Holiday Calendar' },
  { key: 'user_management', label: 'User Management' },
];

// Permission levels (Delete removed per requirement)
const PERMISSION_LEVELS = [
  { value: 'CRU', label: 'CRU', className: 'bg-emerald-500 text-white' },
  { value: 'CR', label: 'CR', className: 'bg-sky-500 text-white' },
  { value: 'RU', label: 'RU', className: 'bg-violet-500 text-white' },
  { value: 'R', label: 'R', className: 'bg-amber-500 text-white' },
  { value: 'NIL', label: 'NIL', className: 'bg-slate-300 text-slate-700' },
];

const permissionBadge = (level) => {
  const found = PERMISSION_LEVELS.find(p => p.value === level);
  return found || PERMISSION_LEVELS[PERMISSION_LEVELS.length - 1];
};

// Default role setup for the POD production tracking application
const DEFAULT_ROLES = [
  { role_name: 'ADMIN', role_color: '#e63946', order: 1, permissions: Object.fromEntries(MODULES.map(m => [m.key, 'CRU'])) },
  { role_name: 'POD-SITE PROJECT MANAGER', role_color: '#3a86ff', order: 2, permissions: {
    dashboard: 'CRU', projects: 'CRU', towers: 'CRU', pod_configurator: 'CRU',
    apartments: 'CRU', floor_pours: 'CRU', configuration: 'CRU', floor_clearance: 'CRU',
    structural_tracker: 'CRU', factory: 'R', installation: 'CRU', site_reports: 'CRU',
    factory_reports: 'R', holidays: 'CRU', user_management: 'R',
  } },
  { role_name: 'POD-SITE ENGINEER', role_color: '#00a896', order: 3, permissions: {
    dashboard: 'R', projects: 'R', towers: 'CRU', pod_configurator: 'R',
    apartments: 'CRU', floor_pours: 'CRU', configuration: 'CRU', floor_clearance: 'CRU',
    structural_tracker: 'CRU', factory: 'R', installation: 'CRU', site_reports: 'CRU',
    factory_reports: 'R', holidays: 'R', user_management: 'NIL',
  } },
  { role_name: 'POD-FACTORY PROJECT MANAGER', role_color: '#9d4edd', order: 4, permissions: {
    dashboard: 'CRU', projects: 'CRU', towers: 'CRU', pod_configurator: 'CRU',
    apartments: 'CRU', floor_pours: 'CRU', configuration: 'CRU', floor_clearance: 'CRU',
    structural_tracker: 'R', factory: 'CRU', installation: 'R', site_reports: 'R',
    factory_reports: 'CRU', holidays: 'CRU', user_management: 'R',
  } },
  { role_name: 'POD-FACTORY ENGINEER', role_color: '#fb8500', order: 5, permissions: {
    dashboard: 'R', projects: 'R', towers: 'R', pod_configurator: 'CRU',
    apartments: 'R', floor_pours: 'R', configuration: 'CRU', floor_clearance: 'R',
    structural_tracker: 'R', factory: 'CRU', installation: 'R', site_reports: 'R',
    factory_reports: 'CRU', holidays: 'NIL', user_management: 'NIL',
  } },
];

export default function UserManagement() {
  const [roles, setRoles] = useState([]);
  const [users, setUsers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState([]);
  const [error, setError] = useState('');
  const [currentUser, setCurrentUser] = useState(null);
  const [showAddRole, setShowAddRole] = useState(false);
  const [updatingUserId, setUpdatingUserId] = useState(null);

  useEffect(() => {
    load();
  }, []);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      // Fetch current user first to determine admin status
      let me = null;
      try {
        me = await base44.auth.me();
        setCurrentUser(me);
      } catch (_) {
        setCurrentUser(null);
      }

      const isAdmin = me?.role === 'admin';

      // Load roles + projects in parallel; load users only if admin
      const [existing, projectList, userList] = await Promise.all([
        base44.entities.UserRolePermission.filter({}, 'order'),
        base44.entities.Project.list(),
        isAdmin
          ? base44.entities.User.list().catch(() => [])
          : Promise.resolve([]),
      ]);

      if (existing.length === 0) {
        const created = await base44.entities.UserRolePermission.bulkCreate(DEFAULT_ROLES);
        setRoles(created);
      } else {
        const expectedNames = DEFAULT_ROLES.map(r => r.role_name);
        const existingNames = existing.map(r => r.role_name);
        const matches = expectedNames.length === existingNames.length &&
          expectedNames.every(n => existingNames.includes(n));
        if (!matches) {
          await base44.entities.UserRolePermission.deleteMany({});
          const created = await base44.entities.UserRolePermission.bulkCreate(DEFAULT_ROLES);
          setRoles(created);
        } else {
          setRoles(existing);
        }
      }
      setUsers(userList);
      setProjects(projectList);
    } catch (e) {
      setError(e.message || String(e));
    } finally {
      setLoading(false);
    }
  };

  const handleRoleCreated = (newRole) => {
    setRoles((prev) => [...prev, newRole]);
  };

  const assignRole = async (userId, roleName) => {
    setUpdatingUserId(userId);
    try {
      await base44.entities.User.update(userId, { assigned_role: roleName });
      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, assigned_role: roleName } : u)));
    } catch (e) {
      setError('Failed to assign role: ' + e.message);
    } finally {
      setUpdatingUserId(null);
    }
  };

  const assignProjects = async (userId, projectIds) => {
    setUpdatingUserId(userId);
    try {
      await base44.entities.User.update(userId, { assigned_projects: projectIds });
      setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, assigned_projects: projectIds } : u)));
    } catch (e) {
      setError('Failed to assign projects: ' + e.message);
    } finally {
      setUpdatingUserId(null);
    }
  };

  const startEdit = () => {
    setDraft(JSON.parse(JSON.stringify(roles)));
    setEditing(true);
  };

  const cancelEdit = () => {
    setEditing(false);
    setDraft([]);
  };

  const cyclePermission = (roleIdx, moduleKey) => {
    const current = draft[roleIdx].permissions[moduleKey] || 'NIL';
    const idx = PERMISSION_LEVELS.findIndex(p => p.value === current);
    const next = PERMISSION_LEVELS[(idx + 1) % PERMISSION_LEVELS.length].value;
    setDraft(prev => prev.map((r, i) =>
      i === roleIdx ? { ...r, permissions: { ...r.permissions, [moduleKey]: next } } : r
    ));
  };

  const setPermission = (roleIdx, moduleKey, value) => {
    setDraft(prev => prev.map((r, i) =>
      i === roleIdx ? { ...r, permissions: { ...r.permissions, [moduleKey]: value } } : r
    ));
  };

  const save = async () => {
    setSaving(true);
    setError('');
    try {
      await base44.entities.UserRolePermission.bulkUpdate(
        draft.map(r => ({ id: r.id, permissions: r.permissions }))
      );
      setRoles(draft);
      setEditing(false);
      setDraft([]);
    } catch (e) {
      setError('Failed to save: ' + e.message);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const matrix = editing ? draft : roles;
  const isAdmin = currentUser?.role === 'admin';
  const nextOrder = roles.length > 0 ? Math.max(...roles.map(r => r.order || 0)) + 1 : 1;

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <Breadcrumb items={[{ label: 'User Management' }]} />

      {/* Header bar */}
      <div className="bg-primary text-primary-foreground rounded-t-lg px-6 py-4 mb-0">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Shield className="w-5 h-5" />
            <h1 className="text-lg font-semibold font-heading">User Role Permission Matrix</h1>
          </div>
          <div className="flex items-center gap-2">
            {!editing ? (
              <>
                <Button size="sm" variant="secondary" onClick={load} className="gap-1.5">
                  <RefreshCw className="w-3.5 h-3.5" /> Refresh
                </Button>
                <Button size="sm" variant="secondary" onClick={startEdit} className="gap-1.5">
                  <Lock className="w-3.5 h-3.5" /> Edit Matrix
                </Button>
                {isAdmin && (
                  <Button size="sm" onClick={() => setShowAddRole(true)} className="gap-1.5">
                    <Plus className="w-3.5 h-3.5" /> Add Role
                  </Button>
                )}
              </>
            ) : (
              <>
                <Button size="sm" variant="secondary" onClick={cancelEdit} disabled={saving}>
                  Cancel
                </Button>
                <Button size="sm" variant="secondary" onClick={save} disabled={saving} className="gap-1.5">
                  <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : 'Save'}
                </Button>
              </>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-destructive/10 border border-destructive/30 rounded-b text-sm text-destructive mb-4">
          {error}
        </div>
      )}

      {/* Permission Matrix */}
      <div className="bg-card border border-t-0 border-border rounded-b-lg overflow-auto">
        <table className="w-full text-sm border-collapse min-w-max">
          <thead className="bg-muted/40 sticky top-0 z-10">
            <tr>
              <th className="px-4 py-3 text-center font-semibold text-foreground border-b border-border min-w-[60px]">S.No</th>
              <th className="px-4 py-3 text-left font-semibold text-foreground border-b border-border min-w-[180px]">Role</th>
              {MODULES.map(m => (
                <th key={m.key} className="px-3 py-3 text-center font-semibold text-foreground border-b border-border min-w-[90px]">
                  {m.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matrix.length === 0 ? (
              <tr>
                <td colSpan={MODULES.length + 2} className="px-4 py-8 text-center text-muted-foreground">
                  No roles configured.
                </td>
              </tr>
            ) : (
              matrix.map((role, rIdx) => (
                <tr key={role.id || rIdx} className={rIdx % 2 === 0 ? 'bg-card' : 'bg-muted/5'}>
                  <td className="px-4 py-3 border-b border-border text-center text-muted-foreground">{rIdx + 1}</td>
                  <td className="px-4 py-3 border-b border-border">
                    <span
                      className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold text-white"
                      style={{ backgroundColor: role.role_color || '#64748b' }}
                    >
                      {role.role_name}
                    </span>
                  </td>
                  {MODULES.map(m => {
                    const level = role.permissions?.[m.key] || 'NIL';
                    const badge = permissionBadge(level);
                    return (
                      <td key={m.key} className="px-3 py-3 border-b border-border text-center">
                        {editing ? (
                          <select
                            value={level}
                            onChange={e => setPermission(rIdx, m.key, e.target.value)}
                            onDoubleClick={() => cyclePermission(rIdx, m.key)}
                            className={`px-2 py-1 rounded text-xs font-semibold border-0 cursor-pointer ${badge.className}`}
                          >
                            {PERMISSION_LEVELS.map(p => (
                              <option key={p.value} value={p.value}>{p.label}</option>
                            ))}
                          </select>
                        ) : (
                          <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${badge.className}`}>
                            {badge.label}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Legend */}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <span className="text-xs font-medium text-muted-foreground">Permission Levels:</span>
        {PERMISSION_LEVELS.map(p => (
          <span key={p.value} className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${p.className}`}>
            {p.label}
          </span>
        ))}
        <span className="text-xs text-muted-foreground ml-2">
          CRU = Create · Read · Update (Delete disabled)
        </span>
      </div>

      {/* Users List */}
      <div className="mt-8 bg-card border border-border rounded-lg">
        <div className="px-5 py-4 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-primary" />
            <h2 className="text-sm font-semibold text-foreground">Users ({users.length})</h2>
          </div>
          {isAdmin && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Building2 className="w-3.5 h-3.5" />
              <span>Assign Role & Projects per user</span>
            </div>
          )}
        </div>
        {users.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            {currentUser?.role === 'admin'
              ? 'No users found.'
              : 'You need admin privileges to view and manage users.'}
          </div>
        ) : (
          <div className="divide-y divide-border">
            {users.map(u => {
              const assignedRole = roles.find(r => r.role_name === u.assigned_role);
              const isSelf = currentUser?.id === u.id;
              return (
                <div key={u.id} className="flex items-center justify-between gap-4 px-5 py-3 flex-wrap">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-xs font-semibold text-primary">
                      {(u.full_name || u.email || '?').charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-foreground">
                        {u.full_name || 'Unnamed'}
                        {isSelf && <span className="ml-2 text-xs text-muted-foreground font-normal">(You)</span>}
                      </p>
                      <p className="text-xs text-muted-foreground">{u.email}</p>
                      {!isAdmin && (u.assigned_projects || []).length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {projects.filter(p => (u.assigned_projects || []).includes(p.id)).map(p => (
                            <span key={p.id} className="text-[10px] px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground border border-border">
                              {p.name}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${u.role === 'admin' ? 'bg-red-50 text-red-600 border border-red-200' : 'bg-slate-100 text-slate-600 border border-slate-200'}`}>
                      {u.role || 'user'}
                    </span>
                    {isAdmin && (
                      <div className="flex items-center gap-3">
                        <div className="flex items-center gap-1.5">
                          <UserCog className="w-3.5 h-3.5 text-muted-foreground" />
                          <select
                            value={u.assigned_role || ''}
                            disabled={updatingUserId === u.id}
                            onChange={e => assignRole(u.id, e.target.value)}
                            className="px-2.5 py-1 rounded-full text-xs font-semibold border border-border bg-background cursor-pointer focus:outline-none focus:ring-1 focus:ring-ring disabled:opacity-50"
                            style={assignedRole ? { color: assignedRole.role_color } : {}}
                          >
                            <option value="">— Select Role —</option>
                            {roles.map(r => (
                              <option key={r.id} value={r.role_name}>{r.role_name}</option>
                            ))}
                          </select>
                        </div>
                        <ProjectMultiSelect
                          projects={projects}
                          selected={u.assigned_projects || []}
                          disabled={updatingUserId === u.id}
                          onChange={(ids) => assignProjects(u.id, ids)}
                        />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {showAddRole && (
        <AddRoleDialog
          open={showAddRole}
          onClose={() => setShowAddRole(false)}
          onCreated={handleRoleCreated}
          nextOrder={nextOrder}
        />
      )}
    </div>
  );
}