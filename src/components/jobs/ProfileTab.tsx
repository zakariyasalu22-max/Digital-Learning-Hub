import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, FileText, Loader2, Plus, ShieldCheck, Upload } from 'lucide-react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext';
import { useHub } from '../../context/HubContext';
import { db, OperationType, handleFirestoreError } from '../../firebase';
import { PublicProfileDoc } from '../../types/hub';

async function compressPhotoToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxDim = 320;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Canvas unavailable'));
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', 0.78));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not process image'));
    };
    img.src = url;
  });
}

export const ProfileTab: React.FC = () => {
  const { state } = useHub();
  const { user, account } = useAuth();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [profile, setProfile] = useState<PublicProfileDoc>({
    uid: user?.uid || '',
    fullName: account?.fullName || '',
    headline: '',
    about: '',
    location: '',
    photoDataUrl: '',
    skills: [],
    languages: [],
    education: [],
    experience: [],
    projects: [],
    verifiedCertIds: state.certificates.map((c) => c.certId),
    showEmail: false,
    showPhone: false,
    publicEmail: '',
    publicPhone: '',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });

  const [skillsText, setSkillsText] = useState('');
  const [langsText, setLangsText] = useState('');
  const [resumeFileName, setResumeFileName] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    const load = async () => {
      setLoading(true);
      try {
        const [pSnap, rSnap] = await Promise.all([
          getDoc(doc(db, 'profiles', user.uid)),
          getDoc(doc(db, 'profileResumes', user.uid)),
        ]);
        if (pSnap.exists()) {
          const data = pSnap.data() as PublicProfileDoc;
          setProfile(data);
          setSkillsText((data.skills || []).join(', '));
          setLangsText((data.languages || []).join(', '));
        } else {
          setProfile((prev) => ({
            ...prev,
            uid: user.uid,
            fullName: account?.fullName || user.displayName || '',
          }));
        }
        if (rSnap.exists()) {
          setResumeFileName((rSnap.data() as { fileName?: string }).fileName || 'Uploaded PDF');
        }
      } catch (err) {
        console.warn('Profile read warning:', err);
      } finally {
        setLoading(false);
      }
    };
    void load();
  }, [user?.uid]);

  if (!user || !account) return null;

  if (!account.is18Plus) {
    return (
      <div className="rounded-2xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 p-6 text-sm text-amber-900 dark:text-amber-200">
        Professional profiles are restricted to users aged 18+. You can continue using all courses and local Resume Builder anytime.
      </div>
    );
  }

  if (loading) {
    return (
      <div className="py-12 text-center">
        <Loader2 className="w-7 h-7 animate-spin text-blue-900 dark:text-teal-300 mx-auto" />
      </div>
    );
  }

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressPhotoToDataUrl(file);
      if (dataUrl.length > 210000) {
        setErrorMsg('Photo too large after compression.');
        return;
      }
      setProfile((prev) => ({ ...prev, photoDataUrl: dataUrl }));
    } catch {
      setErrorMsg('Could not read photo.');
    }
  };

  const handleResumeUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setErrorMsg('Resume must be a PDF file.');
      return;
    }
    if (file.size > 500 * 1024) {
      setErrorMsg('Resume PDF must be 500 KB or smaller.');
      return;
    }
    const reader = new FileReader();
    reader.onloadend = async () => {
      const dataUrl = String(reader.result || '');
      try {
        const existingSnap = await getDoc(doc(db, 'profileResumes', user.uid));
        const existingAllowed = existingSnap.exists()
          ? (existingSnap.data() as { allowedEmployerUids?: string[] }).allowedEmployerUids || []
          : [];
        await setDoc(doc(db, 'profileResumes', user.uid), {
          uid: user.uid,
          fileName: file.name.slice(0, 120),
          dataUrl,
          allowedEmployerUids: existingAllowed,
          updatedAt: new Date().toISOString(),
        });
        setResumeFileName(file.name);
        setStatusMsg('PDF resume uploaded securely.');
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `profileResumes/${user.uid}`);
      }
    };
    reader.onerror = () => {
      setErrorMsg('Could not read resume PDF file.');
    };
    reader.readAsDataURL(file);
  };

  const handleImportHubCerts = () => {
    const existingCertIds = new Set(
      (profile.education || []).filter((e) => e.source === 'hub').map((e) => e.certId)
    );
    const additions = state.certificates
      .filter((c) => !existingCertIds.has(c.certId))
      .map((c) => ({
        title: `${c.courseTitle} (${c.level})`,
        institution: 'Digital Learning Hub',
        year: new Date(c.issueDate).getFullYear().toString(),
        source: 'hub' as const,
        certId: c.certId,
      }));
    if (additions.length === 0) {
      setStatusMsg('All earned Hub certificates are already attached.');
      return;
    }
    setProfile((prev) => ({
      ...prev,
      education: [...additions, ...(prev.education || [])].slice(0, 15),
      verifiedCertIds: Array.from(
        new Set([...(prev.verifiedCertIds || []), ...state.certificates.map((c) => c.certId)])
      ).slice(0, 30),
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    setErrorMsg(null);
    const now = new Date().toISOString();
    const cleanProfile: PublicProfileDoc = {
      uid: user.uid,
      fullName: profile.fullName.trim().slice(0, 80) || account.fullName,
      headline: profile.headline.trim().slice(0, 140),
      about: (profile.about || '').trim().slice(0, 1500),
      location: (profile.location || '').trim().slice(0, 100),
      photoDataUrl: profile.photoDataUrl || '',
      skills: skillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 25),
      languages: langsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 15),
      education: (profile.education || []).slice(0, 15),
      experience: (profile.experience || []).slice(0, 15),
      projects: (profile.projects || []).slice(0, 15),
      verifiedCertIds: (profile.verifiedCertIds || []).slice(0, 30),
      showEmail: Boolean(profile.showEmail),
      showPhone: Boolean(profile.showPhone),
      publicEmail: profile.showEmail ? (user.email || profile.publicEmail || '').slice(0, 120) : '',
      publicPhone: profile.showPhone ? (user.phoneNumber || profile.publicPhone || '').slice(0, 30) : '',
      createdAt: profile.createdAt || now,
      updatedAt: now,
    };

    try {
      await setDoc(doc(db, 'profiles', user.uid), cleanProfile);
      setProfile(cleanProfile);
      setStatusMsg('Profile saved cleanly.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6 max-w-3xl">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-blue-50 dark:bg-slate-800 overflow-hidden flex items-center justify-center shrink-0">
            {profile.photoDataUrl ? (
              <img src={profile.photoDataUrl} alt={profile.fullName} className="w-full h-full object-cover" />
            ) : (
              <span className="font-display font-bold text-xl text-blue-900 dark:text-teal-300">
                {(profile.fullName || 'U').charAt(0).toUpperCase()}
              </span>
            )}
          </div>
          <div className="space-y-1.5">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Your 18+ Career Profile
            </h2>
            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              Upload Photo
              <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Full Name *</label>
            <input
              required
              minLength={2}
              maxLength={80}
              value={profile.fullName}
              onChange={(e) => setProfile({ ...profile, fullName: e.target.value })}
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">City / Location</label>
            <input
              maxLength={100}
              value={profile.location || ''}
              onChange={(e) => setProfile({ ...profile, location: e.target.value })}
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">Professional Headline</label>
          <input
            maxLength={140}
            placeholder="e.g. Digital Marketing Learner & Excel Specialist"
            value={profile.headline}
            onChange={(e) => setProfile({ ...profile, headline: e.target.value })}
            className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">About</label>
          <textarea
            rows={3}
            maxLength={1500}
            value={profile.about || ''}
            onChange={(e) => setProfile({ ...profile, about: e.target.value })}
            className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Skills (comma separated)</label>
            <input
              value={skillsText}
              onChange={(e) => setSkillsText(e.target.value)}
              placeholder="Excel, SEO, Web Design"
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Languages Known</label>
            <input
              value={langsText}
              onChange={(e) => setLangsText(e.target.value)}
              placeholder="English, Malayalam"
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />
          </div>
        </div>

        {/* Education & Hub Verified Certificates */}
        <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold">Education & Certificates</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleImportHubCerts}
                className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 dark:text-teal-300 cursor-pointer"
              >
                <Award className="w-3.5 h-3.5" />
                Attach Earned Hub Certificates
              </button>
              <button
                type="button"
                onClick={() =>
                  setProfile((prev) => ({
                    ...prev,
                    education: [
                      ...(prev.education || []),
                      { title: '', institution: '', year: '', source: 'self_declared' },
                    ],
                  }))
                }
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-900 dark:text-teal-300 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add School/College
              </button>
            </div>
          </div>

          {(profile.education || []).map((ed, idx) => (
            <div key={idx} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 space-y-2">
              <div className="flex items-center justify-between">
                <span
                  className={`inline-flex items-center gap-1 text-[11px] font-bold ${
                    ed.source === 'hub' ? 'text-teal-700 dark:text-teal-300' : 'text-slate-500'
                  }`}
                >
                  {ed.source === 'hub' && <ShieldCheck className="w-3.5 h-3.5" />}
                  {ed.source === 'hub' ? `Verified Hub Certificate (${ed.certId})` : 'Self-declared'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  disabled={ed.source === 'hub'}
                  placeholder="Course / Degree"
                  value={ed.title}
                  onChange={(e) => {
                    const next = [...(profile.education || [])];
                    next[idx] = { ...ed, title: e.target.value };
                    setProfile({ ...profile, education: next });
                  }}
                  className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
                <input
                  disabled={ed.source === 'hub'}
                  placeholder="Institution"
                  value={ed.institution}
                  onChange={(e) => {
                    const next = [...(profile.education || [])];
                    next[idx] = { ...ed, institution: e.target.value };
                    setProfile({ ...profile, education: next });
                  }}
                  className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
                <input
                  disabled={ed.source === 'hub'}
                  placeholder="Year"
                  value={ed.year}
                  onChange={(e) => {
                    const next = [...(profile.education || [])];
                    next[idx] = { ...ed, year: e.target.value };
                    setProfile({ ...profile, education: next });
                  }}
                  className="min-h-[38px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
              </div>
            </div>
          ))}
        </div>

        {/* Privacy toggles (Phone & Email hidden by default) */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <div className="text-xs font-bold">Contact Privacy (Hidden by default)</div>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(profile.showEmail)}
              onChange={(e) => setProfile({ ...profile, showEmail: e.target.checked })}
            />
            <span>Show my email on public profile ({user.email || 'not linked'})</span>
          </label>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(profile.showPhone)}
              onChange={(e) => setProfile({ ...profile, showPhone: e.target.checked })}
            />
            <span>Show my phone on public profile ({user.phoneNumber || 'not linked'})</span>
          </label>
        </div>

        {/* Confidential PDF Resume Attachment */}
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs">
            <div className="font-bold flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-blue-900 dark:text-teal-300" />
              Job Application PDF Resume (max 500 KB)
            </div>
            <div className="text-slate-500 mt-0.5">
              {resumeFileName ? `Uploaded: ${resumeFileName}` : 'Shared only when you apply for a job.'}
            </div>
          </div>
          <label className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            Upload Resume PDF
            <input type="file" accept="application/pdf,.pdf" onChange={handleResumeUpload} className="hidden" />
          </label>
        </div>

        {statusMsg && (
          <p className="text-xs font-semibold text-teal-700 dark:text-teal-300 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4" />
            {statusMsg}
          </p>
        )}
        {errorMsg && <p className="text-xs text-red-600">{errorMsg}</p>}

        <button
          type="submit"
          disabled={saving}
          className="min-h-[44px] px-6 rounded-xl bg-blue-900 hover:bg-blue-800 text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
        >
          {saving ? 'Saving...' : 'Save Profile'}
        </button>
      </div>
    </form>
  );
};
