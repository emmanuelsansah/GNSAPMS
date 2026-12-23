import React, { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { PageHeader, StatusText, ToastBanner } from '../components/ui/Primitives';
import { logAudit, safeGetDocs, safeSetDoc } from '../lib/firestoreService';
import { ParentLinkRecord, ROLE_LABELS, UserProfile, UserRole } from '../types/gnsapms';

export const UserManagementPage: React.FC = () => {
  const { profile, effectiveRole, isSuperAdmin } = useAuth();
  const { regions, districts, schools, students, parentLinks, refreshData } = useData();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const loadUsers = async () => {
    try {
      const list = await safeGetDocs<UserProfile>('users', [], 150);
      setUsers(list.sort((a, b) => a.fullName.localeCompare(b.fullName)));
    } catch (err) {
      setToast({ msg: err instanceof Error ? err.message : 'Unable to load users.', type: 'error' });
    }
  };

  useEffect(() => {
    if (['super_admin', 'minister', 'ges_hq', 'regional_director', 'district_director', 'headteacher'].includes(effectiveRole)) {
      loadUsers();
    }
  }, [effectiveRole]);

  const updateUser = async (target: UserProfile, patch: Partial<UserProfile>) => {
    if (!isSuperAdmin) return;
    setSaving(true);
    try {
      const updated: UserProfile = { ...target, ...patch, updatedAt: new Date().toISOString() };
      await safeSetDoc('users', target.uid, updated as unknown as Record<string, unknown>);
      await logAudit({
        actorRole: effectiveRole,
        action: 'USER_PERMISSION_UPDATED',
        entityType: 'user',
        entityId: target.uid,
        schoolId: updated.schoolId || undefined,
        regionId: updated.regionId || undefined,
        districtId: updated.districtId || undefined,
        summary: `Updated ${target.email}: role=${updated.role}, status=${updated.status}.`,
      });
      await loadUsers();
      setToast({ msg: `Updated permissions for ${target.email}.`, type: 'success' });
    } catch (err) {
      setToast({ msg: err instanceof Error ? err.message : 'Permission update failed.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleParentLinkDecision = async (link: ParentLinkRecord, decision: 'approved' | 'rejected') => {
    if (!profile) return;
    setSaving(true);
    try {
      const ts = new Date().toISOString();
      const matchedStudent = students.find(
        (s) => s.schoolId === link.schoolId && s.admissionNumber.toUpperCase() === link.admissionNumber.toUpperCase()
      );
      await safeSetDoc('parentLinks', link.id, {
        ...link,
        studentId: matchedStudent?.id || '',
        status: decision,
        verifiedBy: profile.uid,
        updatedAt: ts,
      });
      if (decision === 'approved' && matchedStudent) {
        await safeSetDoc('students', matchedStudent.id, {
          ...matchedStudent,
          linkedParentUid: link.parentUid,
          updatedAt: ts,
        });
      }
      await refreshData();
      setToast({ msg: `Parent link request ${decision}.`, type: 'success' });
    } catch (err) {
      setToast({ msg: err instanceof Error ? err.message : 'Action failed.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="User Management & Access Provisioning"
        subtitle="Only the Super Administrator can provision Ministry, GES HQ, Regional Director, or District Director accounts. Users cannot elevate their own roles."
      />
      {toast && <ToastBanner message={toast.msg} type={toast.type} onDismiss={() => setToast(null)} />}

      <div className="bg-white border border-slate-200 overflow-x-auto mb-8">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-bold text-[#0b1e3d] flex items-center gap-2">
          <ShieldCheck className="w-4 h-4" /> Registered Platform Accounts ({users.length})
        </div>
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-slate-600">
              <th className="text-left px-4 py-2.5 font-semibold">User</th>
              <th className="text-left px-4 py-2.5 font-semibold">Role</th>
              <th className="text-left px-4 py-2.5 font-semibold">Region Scope</th>
              <th className="text-left px-4 py-2.5 font-semibold">District Scope</th>
              <th className="text-left px-4 py-2.5 font-semibold">School Scope</th>
              <th className="text-left px-4 py-2.5 font-semibold">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {users.map((u) => (
              <tr key={u.uid}>
                <td className="px-4 py-2.5">
                  <div className="font-semibold text-[#0b1e3d]">{u.fullName}</div>
                  <div className="text-slate-500">{u.email}</div>
                </td>
                <td className="px-4 py-2.5">
                  {isSuperAdmin ? (
                    <select
                      disabled={saving}
                      value={u.role}
                      onChange={(e) => updateUser(u, { role: e.target.value as UserRole, status: 'active' })}
                      className="border border-slate-300 px-2 py-1 bg-white"
                    >
                      {Object.entries(ROLE_LABELS).map(([k, lbl]) => (
                        <option key={k} value={k}>{lbl}</option>
                      ))}
                    </select>
                  ) : (
                    ROLE_LABELS[u.role]
                  )}
                </td>
                <td className="px-4 py-2.5">
                  {isSuperAdmin ? (
                    <select
                      value={u.regionId || ''}
                      onChange={(e) => updateUser(u, { regionId: e.target.value })}
                      className="border border-slate-300 px-2 py-1 bg-white"
                    >
                      <option value="">—</option>
                      {regions.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                    </select>
                  ) : (regions.find((r) => r.id === u.regionId)?.name || '—')}
                </td>
                <td className="px-4 py-2.5">
                  {isSuperAdmin ? (
                    <select
                      value={u.districtId || ''}
                      onChange={(e) => updateUser(u, { districtId: e.target.value })}
                      className="border border-slate-300 px-2 py-1 bg-white"
                    >
                      <option value="">—</option>
                      {districts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                    </select>
                  ) : (districts.find((d) => d.id === u.districtId)?.name || '—')}
                </td>
                <td className="px-4 py-2.5">
                  {isSuperAdmin ? (
                    <select
                      value={u.schoolId || ''}
                      onChange={(e) => updateUser(u, { schoolId: e.target.value })}
                      className="border border-slate-300 px-2 py-1 bg-white"
                    >
                      <option value="">—</option>
                      {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  ) : (schools.find((s) => s.id === u.schoolId)?.name || '—')}
                </td>
                <td className="px-4 py-2.5">
                  {isSuperAdmin && u.uid !== profile?.uid ? (
                    <select
                      value={u.status}
                      onChange={(e) => updateUser(u, { status: e.target.value as UserProfile['status'] })}
                      className="border border-slate-300 px-2 py-1 bg-white"
                    >
                      <option value="active">Active</option>
                      <option value="pending">Pending</option>
                      <option value="suspended">Suspended</option>
                    </select>
                  ) : (
                    <StatusText status={u.status} />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Parent-Child Verification Queue */}
      <div className="bg-white border border-slate-200 overflow-x-auto">
        <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-bold text-[#0b1e3d]">
          Parent-Child Verification Requests ({parentLinks.length})
        </div>
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-slate-600">
              <th className="text-left px-4 py-2.5 font-semibold">Parent</th>
              <th className="text-left px-4 py-2.5 font-semibold">Admission No.</th>
              <th className="text-left px-4 py-2.5 font-semibold">School</th>
              <th className="text-left px-4 py-2.5 font-semibold">Status</th>
              <th className="text-right px-4 py-2.5 font-semibold">Decision</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {parentLinks.map((pl) => (
              <tr key={pl.id}>
                <td className="px-4 py-2.5">
                  <div className="font-semibold text-[#0b1e3d]">{pl.parentName}</div>
                  <div className="text-slate-500">{pl.parentEmail}</div>
                </td>
                <td className="px-4 py-2.5 font-mono">{pl.admissionNumber}</td>
                <td className="px-4 py-2.5">{schools.find((s) => s.id === pl.schoolId)?.name || pl.schoolId}</td>
                <td className="px-4 py-2.5"><StatusText status={pl.status} /></td>
                <td className="px-4 py-2.5 text-right space-x-2">
                  <button disabled={saving} onClick={() => handleParentLinkDecision(pl, 'approved')} className="text-[#006b3f] font-semibold hover:underline">Approve</button>
                  <button disabled={saving} onClick={() => handleParentLinkDecision(pl, 'rejected')} className="text-[#ce1126] font-semibold hover:underline">Reject</button>
                </td>
              </tr>
            ))}
            {parentLinks.length === 0 && (
              <tr><td colSpan={5} className="px-4 py-6 text-center text-slate-500">No pending parent link requests.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
