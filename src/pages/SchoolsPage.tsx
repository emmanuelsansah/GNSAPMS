import React, { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useData } from '../context/DataContext';
import { PageHeader, StatusText, ToastBanner } from '../components/ui/Primitives';
import { createNotification, logAudit, safeSetDoc } from '../lib/firestoreService';
import { sanitizeId } from '../lib/academicEngine';
import { SchoolLevel, SchoolOwnership, SchoolRecord, SchoolStatus } from '../types/gnsapms';

export const SchoolsPage: React.FC = () => {
  const { profile, effectiveRole } = useAuth();
  const { regions, districts, schools, refreshData } = useData();

  const canRegister = ['super_admin', 'ges_hq', 'regional_director', 'district_director'].includes(effectiveRole);
  const canVerify = ['super_admin', 'ges_hq', 'regional_director', 'district_director'].includes(effectiveRole);

  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const [form, setForm] = useState({
    schoolCode: '',
    name: '',
    ownership: 'Public' as SchoolOwnership,
    level: 'KG, Primary & JHS' as SchoolLevel,
    regionId: '',
    districtId: '',
    town: '',
    address: '',
    gpsLocation: '',
    email: '',
    phone: '',
    headteacherName: '',
    logoUrl: '',
    registrationInfo: '',
  });

  const filteredDistricts = useMemo(
    () => districts.filter((d) => d.regionId === form.regionId),
    [districts, form.regionId]
  );

  const filteredSchools = useMemo(() => {
    const q = search.trim().toLowerCase();
    return schools.filter((s) => {
      if (statusFilter && s.status !== statusFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.schoolCode.toLowerCase().includes(q) ||
        s.town.toLowerCase().includes(q)
      );
    });
  }, [schools, search, statusFilter]);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    const normalizedCode = form.schoolCode.trim().toUpperCase();
    if (schools.some((s) => s.schoolCode.toUpperCase() === normalizedCode)) {
      setToast({ msg: `Duplicate School Code "${normalizedCode}" already exists.`, type: 'error' });
      return;
    }
    setSaving(true);
    try {
      const id = `sch-${sanitizeId(normalizedCode)}`;
      const ts = new Date().toISOString();
      const rec: SchoolRecord = {
        id,
        schoolCode: normalizedCode,
        name: form.name.trim(),
        ownership: form.ownership,
        level: form.level,
        regionId: form.regionId,
        districtId: form.districtId,
        town: form.town.trim(),
        address: form.address.trim(),
        gpsLocation: form.gpsLocation.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        headteacherName: form.headteacherName.trim(),
        logoUrl: form.logoUrl.trim(),
        registrationInfo: form.registrationInfo.trim() || 'Platform registration — not official GES accreditation.',
        status: ['super_admin', 'ges_hq'].includes(effectiveRole) ? 'Approved' : 'Pending',
        isDemo: false,
        createdBy: profile.uid,
        createdAt: ts,
        updatedAt: ts,
      };
      await safeSetDoc('schools', id, rec as unknown as Record<string, unknown>);
      await logAudit({
        actorRole: effectiveRole,
        action: 'SCHOOL_REGISTERED',
        entityType: 'school',
        entityId: id,
        schoolId: id,
        regionId: rec.regionId,
        districtId: rec.districtId,
        summary: `Registered school ${rec.name} (${rec.schoolCode}) with status ${rec.status}.`,
      });
      await createNotification({
        regionId: rec.regionId,
        districtId: rec.districtId,
        schoolId: id,
        title: 'New School Registered',
        message: `${rec.name} (${rec.schoolCode}) has been submitted with status ${rec.status}.`,
        category: 'school',
      });
      setShowForm(false);
      setForm({
        schoolCode: '', name: '', ownership: 'Public', level: 'KG, Primary & JHS',
        regionId: '', districtId: '', town: '', address: '', gpsLocation: '',
        email: '', phone: '', headteacherName: '', logoUrl: '', registrationInfo: '',
      });
      await refreshData();
      setToast({ msg: `School "${rec.name}" registered (${rec.status}).`, type: 'success' });
    } catch (err) {
      setToast({ msg: err instanceof Error ? err.message : 'Registration failed.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (school: SchoolRecord, nextStatus: SchoolStatus) => {
    setSaving(true);
    try {
      const updated = { ...school, status: nextStatus, updatedAt: new Date().toISOString() };
      await safeSetDoc('schools', school.id, updated as unknown as Record<string, unknown>);
      await logAudit({
        actorRole: effectiveRole,
        action: 'SCHOOL_STATUS_UPDATED',
        entityType: 'school',
        entityId: school.id,
        schoolId: school.id,
        regionId: school.regionId,
        districtId: school.districtId,
        summary: `Changed status of ${school.name} from ${school.status} to ${nextStatus}.`,
      });
      await refreshData();
      setToast({ msg: `${school.name} status updated to ${nextStatus}.`, type: 'success' });
    } catch (err) {
      setToast({ msg: err instanceof Error ? err.message : 'Status update failed.', type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Schools & Verification"
        subtitle="Platform registration and verification workflow. Platform registration does not represent official GES accreditation or licensing."
        actions={
          canRegister ? (
            <button
              onClick={() => setShowForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#006b3f] text-white hover:bg-[#005230]"
            >
              <Plus className="w-4 h-4" />
              {showForm ? 'Close Form' : 'Register School'}
            </button>
          ) : undefined
        }
      />

      {toast && <ToastBanner message={toast.msg} type={toast.type} onDismiss={() => setToast(null)} />}

      {showForm && (
        <form onSubmit={handleRegister} className="bg-white border border-slate-200 p-6 mb-6 space-y-4">
          <h2 className="text-sm font-bold text-[#0b1e3d]">Register New Pre-Tertiary School</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Unique School Code *</label>
              <input
                required
                type="text"
                value={form.schoolCode}
                onChange={(e) => setForm({ ...form, schoolCode: e.target.value })}
                placeholder="e.g. GH-AS-002"
                className="w-full border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">School Name *</label>
              <input
                required
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Full official school name"
                className="w-full border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Ownership *</label>
              <select
                value={form.ownership}
                onChange={(e) => setForm({ ...form, ownership: e.target.value as SchoolOwnership })}
                className="w-full border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="Public">Public</option>
                <option value="Private">Private</option>
                <option value="Mission">Mission</option>
                <option value="Other">Other</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">School Level *</label>
              <select
                value={form.level}
                onChange={(e) => setForm({ ...form, level: e.target.value as SchoolLevel })}
                className="w-full border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="KG Only">KG Only</option>
                <option value="Primary Only">Primary Only</option>
                <option value="JHS Only">JHS Only</option>
                <option value="KG & Primary">KG &amp; Primary</option>
                <option value="Primary & JHS">Primary &amp; JHS</option>
                <option value="KG, Primary & JHS">KG, Primary &amp; JHS</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Region *</label>
              <select
                required
                value={form.regionId}
                onChange={(e) => setForm({ ...form, regionId: e.target.value, districtId: '' })}
                className="w-full border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="">Select Region...</option>
                {regions.map((r) => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">District *</label>
              <select
                required
                value={form.districtId}
                onChange={(e) => setForm({ ...form, districtId: e.target.value })}
                className="w-full border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="">Select District...</option>
                {filteredDistricts.map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Town / Community *</label>
              <input
                required
                type="text"
                value={form.town}
                onChange={(e) => setForm({ ...form, town: e.target.value })}
                className="w-full border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Headteacher Name</label>
              <input
                type="text"
                value={form.headteacherName}
                onChange={(e) => setForm({ ...form, headteacherName: e.target.value })}
                className="w-full border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Address</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">GhanaPost GPS Address</label>
              <input
                type="text"
                value={form.gpsLocation}
                onChange={(e) => setForm({ ...form, gpsLocation: e.target.value })}
                placeholder="e.g. AK-039-5028"
                className="w-full border border-slate-300 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">School Phone</label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">School Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1">Authorized School Logo URL (optional)</label>
              <input
                type="url"
                value={form.logoUrl}
                onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
                placeholder="https://..."
                className="w-full border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex gap-2 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-semibold bg-[#0b1e3d] text-white hover:bg-[#152e59] disabled:opacity-60"
            >
              {saving ? 'Registering...' : 'Submit School Registration'}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 text-xs font-medium border border-slate-300 text-slate-700 bg-white"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Search & Status Filters */}
      <div className="bg-white border border-slate-200 p-4 mb-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by school name, code, or town..."
            className="w-full border border-slate-300 pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="border border-slate-300 px-3 py-2 text-sm bg-white"
        >
          <option value="">All Statuses</option>
          <option value="Pending">Pending</option>
          <option value="Under Review">Under Review</option>
          <option value="Approved">Approved</option>
          <option value="Rejected">Rejected</option>
          <option value="Suspended">Suspended</option>
        </select>
      </div>

      {/* Schools Table */}
      <div className="bg-white border border-slate-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
              <th className="text-left px-4 py-2.5 font-semibold">Code</th>
              <th className="text-left px-4 py-2.5 font-semibold">School</th>
              <th className="text-left px-4 py-2.5 font-semibold">Region / District</th>
              <th className="text-left px-4 py-2.5 font-semibold">Level</th>
              <th className="text-left px-4 py-2.5 font-semibold">Ownership</th>
              <th className="text-left px-4 py-2.5 font-semibold">Status</th>
              {canVerify && <th className="text-right px-4 py-2.5 font-semibold">Verification Action</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredSchools.map((s) => (
              <tr key={s.id} className="hover:bg-slate-50">
                <td className="px-4 py-3 font-mono text-xs">{s.schoolCode}</td>
                <td className="px-4 py-3">
                  <div className="font-semibold text-[#0b1e3d]">{s.name}</div>
                  <div className="text-xs text-slate-500">
                    {s.town} {s.headteacherName ? `· ${s.headteacherName}` : ''}
                  </div>
                </td>
                <td className="px-4 py-3 text-xs text-slate-600">
                  <div>{regions.find((r) => r.id === s.regionId)?.name || s.regionId}</div>
                  <div className="text-slate-500">{districts.find((d) => d.id === s.districtId)?.name || s.districtId}</div>
                </td>
                <td className="px-4 py-3 text-xs text-slate-700">{s.level}</td>
                <td className="px-4 py-3 text-xs text-slate-700">{s.ownership}</td>
                <td className="px-4 py-3"><StatusText status={s.status} /></td>
                {canVerify && (
                  <td className="px-4 py-3 text-right">
                    <select
                      value={s.status}
                      disabled={saving}
                      onChange={(e) => handleStatusChange(s, e.target.value as SchoolStatus)}
                      className="border border-slate-300 px-2 py-1 text-xs bg-white"
                    >
                      <option value="Pending">Pending</option>
                      <option value="Under Review">Under Review</option>
                      <option value="Approved">Approved</option>
                      <option value="Rejected">Rejected</option>
                      <option value="Suspended">Suspended</option>
                    </select>
                  </td>
                )}
              </tr>
            ))}
            {filteredSchools.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">
                  No schools registered matching this filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
