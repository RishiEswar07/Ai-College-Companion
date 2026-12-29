import { useEffect, useState } from 'react';
import { UserCircle, Plus, X, Save, Loader2 } from 'lucide-react';
import DashboardLayout from '../layouts/DashboardLayout';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import Badge from '../components/common/Badge';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { profileApi } from '../services/api';

function TagInput({ label, placeholder, items, setItems, disabled }) {
  const [draft, setDraft] = useState('');

  const addItem = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    if (items.some((i) => i.toLowerCase() === trimmed.toLowerCase())) {
      setDraft('');
      return;
    }
    setItems([...items, trimmed]);
    setDraft('');
  };

  return (
    <div>
      <label className="label-text">{label}</label>
      <div className="flex gap-2">
        <input
          type="text"
          value={draft}
          disabled={disabled}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addItem();
            }
          }}
          placeholder={placeholder}
          className="input-field"
        />
        <Button type="button" variant="secondary" onClick={addItem} disabled={disabled}>
          <Plus className="h-4 w-4" />
          Add
        </Button>
      </div>
      {items.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {items.map((item) => (
            <span
              key={item}
              className="inline-flex items-center gap-1 rounded-full border border-violet-200 bg-violet-50 px-3 py-1 text-xs font-medium text-violet-800 dark:border-violet-800/70 dark:bg-violet-950/60 dark:text-violet-300"
            >
              {item}
              <button
                type="button"
                disabled={disabled}
                onClick={() => setItems(items.filter((i) => i !== item))}
                className="rounded-full p-0.5 hover:bg-violet-200/70 dark:hover:bg-violet-900"
                aria-label={`Remove ${item}`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export default function ProfilePage() {
  const { user, updateProfile, setUser, setStudentProfile } = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [profile, setProfile] = useState({
    name: user?.name || '',
    department: '',
    graduationYear: '',
    cgpa: '',
    currentArrears: '0',
    previousArrears: '0',
  });
  const [technicalSkills, setTechnicalSkills] = useState([]);
  const [programmingLanguages, setProgrammingLanguages] = useState([]);

  useEffect(() => {
    let active = true;
    const loadProfile = async () => {
      try {
        const data = await profileApi.get();
        if (!active) return;
        setUser(data.user);
        setStudentProfile(data.profile || null);
        setProfile({
          name: data.user?.name || '',
          department: data.profile?.department || '',
          graduationYear: data.profile?.graduationYear ? String(data.profile.graduationYear) : '',
          cgpa: data.profile?.cgpa !== null && data.profile?.cgpa !== undefined ? String(data.profile.cgpa) : '',
          currentArrears: String(data.profile?.currentArrears ?? 0),
          previousArrears: String(data.profile?.previousArrears ?? 0),
        });
        setTechnicalSkills(data.profile?.technicalSkills || []);
        setProgrammingLanguages(data.profile?.programmingLanguages || []);
      } catch (err) {
        if (active) {
          toast.error(err.userMessage || 'Failed to load profile from database.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    loadProfile();
    return () => {
      active = false;
    };
  }, [setUser, setStudentProfile, toast]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (profile.cgpa !== '' && (Number(profile.cgpa) < 0 || Number(profile.cgpa) > 10)) {
      toast.error('CGPA must be between 0.0 and 10.0.');
      return;
    }

    setSaving(true);
    try {
      await updateProfile({
        name: profile.name.trim(),
        department: profile.department.trim(),
        graduationYear: profile.graduationYear === '' ? null : Number(profile.graduationYear),
        cgpa: profile.cgpa === '' ? null : Number(profile.cgpa),
        currentArrears: Number(profile.currentArrears || 0),
        previousArrears: Number(profile.previousArrears || 0),
        technicalSkills,
        programmingLanguages,
      });
      toast.success('Profile saved to Supabase PostgreSQL.', 'Saved');
    } catch (err) {
      toast.error(err.userMessage || 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <DashboardLayout
      title="Student Profile"
      subtitle="Academic details used by the Placement Assistant for eligibility checks"
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="p-6 lg:col-span-4">
          <div className="flex flex-col items-center text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-600 to-navy-800 text-white shadow-glow">
              <UserCircle className="h-11 w-11" />
            </div>
            <h2 className="mt-4 font-display text-lg font-bold text-navy-900 dark:text-white">
              {profile.name || user?.name || 'User'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {user?.email}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {profile.department || 'Department not set'}
            </p>
            <div className="mt-3 flex gap-2">
              <Badge tone={user?.role === 'ADMIN' ? 'amber' : 'violet'}>
                Role: {user?.role || 'STUDENT'}
              </Badge>
              <Badge tone="emerald">Synced</Badge>
            </div>
          </div>

          <div className="mt-6 space-y-2.5 border-t border-slate-200/80 pt-5 text-xs dark:border-navy-800">
            <div className="flex justify-between">
              <span className="text-slate-500">CGPA</span>
              <span className="font-mono font-semibold text-navy-900 dark:text-white">
                {profile.cgpa || '—'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Current Arrears</span>
              <span className="font-mono font-semibold text-navy-900 dark:text-white">
                {profile.currentArrears}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Previous Arrears</span>
              <span className="font-mono font-semibold text-navy-900 dark:text-white">
                {profile.previousArrears}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Graduation Year</span>
              <span className="font-mono font-semibold text-navy-900 dark:text-white">
                {profile.graduationYear || '—'}
              </span>
            </div>
          </div>
        </Card>

        <Card className="p-6 lg:col-span-8">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-lg font-bold text-navy-900 dark:text-white">
                Academic &amp; Technical Details
              </h3>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Keep these accurate so Module 3 (Placement Assistant) can evaluate eligibility against company PDFs.
              </p>
            </div>
            {loading && <Loader2 className="h-5 w-5 animate-spin text-violet-600" />}
          </div>

          <form onSubmit={handleSave} className="mt-6 space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="prof-name" className="label-text">Full Name</label>
                <input
                  id="prof-name"
                  type="text"
                  disabled={loading || saving}
                  value={profile.name}
                  onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                  placeholder="Enter your full name"
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor="prof-dept" className="label-text">Department</label>
                <input
                  id="prof-dept"
                  type="text"
                  disabled={loading || saving}
                  value={profile.department}
                  onChange={(e) => setProfile({ ...profile, department: e.target.value })}
                  placeholder="e.g., Computer Science & Engineering"
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor="prof-year" className="label-text">Graduation Year</label>
                <input
                  id="prof-year"
                  type="number"
                  min="2000"
                  max="2040"
                  disabled={loading || saving}
                  value={profile.graduationYear}
                  onChange={(e) => setProfile({ ...profile, graduationYear: e.target.value })}
                  placeholder="e.g., 2027"
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor="prof-cgpa" className="label-text">CGPA (0 - 10)</label>
                <input
                  id="prof-cgpa"
                  type="number"
                  step="0.01"
                  min="0"
                  max="10"
                  disabled={loading || saving}
                  value={profile.cgpa}
                  onChange={(e) => setProfile({ ...profile, cgpa: e.target.value })}
                  placeholder="e.g., 7.85"
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor="prof-curr-arr" className="label-text">Current Arrears</label>
                <input
                  id="prof-curr-arr"
                  type="number"
                  min="0"
                  disabled={loading || saving}
                  value={profile.currentArrears}
                  onChange={(e) => setProfile({ ...profile, currentArrears: e.target.value })}
                  className="input-field"
                />
              </div>
              <div>
                <label htmlFor="prof-prev-arr" className="label-text">Previous Arrears</label>
                <input
                  id="prof-prev-arr"
                  type="number"
                  min="0"
                  disabled={loading || saving}
                  value={profile.previousArrears}
                  onChange={(e) => setProfile({ ...profile, previousArrears: e.target.value })}
                  className="input-field"
                />
              </div>
            </div>

            <TagInput
              label="Technical Skills"
              placeholder="e.g., React, PostgreSQL, Docker (press Enter)"
              items={technicalSkills}
              setItems={setTechnicalSkills}
              disabled={loading || saving}
            />

            <TagInput
              label="Programming Languages"
              placeholder="e.g., Python, JavaScript, Java (press Enter)"
              items={programmingLanguages}
              setItems={setProgrammingLanguages}
              disabled={loading || saving}
            />

            <div className="flex justify-end pt-2">
              <Button type="submit" size="lg" disabled={loading} isLoading={saving}>
                <Save className="h-4 w-4" />
                {saving ? 'Saving...' : 'Save Profile'}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </DashboardLayout>
  );
}
