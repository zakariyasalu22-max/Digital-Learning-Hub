import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Briefcase,
  Building2,
  CheckCircle2,
  Flag,
  Loader2,
  MapPin,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext';
import { useHub } from '../../context/HubContext';
import { getCourseById } from '../../data/courses';
import { getT } from '../../data/translations';
import { db } from '../../firebase';
import { api } from '../../services/api';
import {
  CourseLevel,
  EmployerDoc,
  JobApplicationDoc,
  JobListingDoc,
  JobType,
  PublicProfileDoc,
} from '../../types/hub';

interface JobsTabProps {
  onOpenCourse: (courseId: string, level?: CourseLevel) => void;
}

export const JobsTab: React.FC<JobsTabProps> = ({ onOpenCourse }) => {
  const { state } = useHub();
  const t = getT('en');
  const { user, account, getIdToken } = useAuth();

  const [subMode, setSubMode] = useState<'browse' | 'applications' | 'employer'>('browse');
  const [jobs, setJobs] = useState<JobListingDoc[]>([]);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [myApps, setMyApps] = useState<JobApplicationDoc[]>([]);
  const [myEmployer, setMyEmployer] = useState<EmployerDoc | null>(null);
  const [employerApps, setEmployerApps] = useState<JobApplicationDoc[]>([]);
  const [myProfile, setMyProfile] = useState<PublicProfileDoc | null>(null);

  const [searchQ, setSearchQ] = useState('');
  const [remoteOnly, setRemoteOnly] = useState(false);
  const [typeFilter, setTypeFilter] = useState<JobType | 'all'>('all');
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // AI Match
  const [matching, setMatching] = useState(false);
  const [aiMatches, setAiMatches] = useState<
    Record<string, { reason: string; missingSkills: string[]; suggestedCourseIds: string[] }>
  >({});

  // Employer forms
  const [empForm, setEmpForm] = useState({
    companyName: '',
    industry: '',
    location: '',
    website: '',
    description: '',
    contactEmail: '',
  });
  const [newJob, setNewJob] = useState({
    title: '',
    description: '',
    skills: '',
    location: '',
    isRemote: false,
    jobType: 'full_time' as JobType,
    salary: '',
    lastDate: '',
  });
  const [busy, setBusy] = useState(false);

  const loadJobsData = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [jobsSnap, savedSnap, appsSnap, empSnap, profSnap] = await Promise.all([
        getDocs(query(collection(db, 'jobs'), where('status', '==', 'open'), orderBy('createdAt', 'desc'))),
        getDocs(query(collection(db, 'savedJobs'), where('uid', '==', user.uid))),
        getDocs(query(collection(db, 'jobApplications'), where('applicantUid', '==', user.uid))),
        getDoc(doc(db, 'employers', user.uid)),
        getDoc(doc(db, 'profiles', user.uid)),
      ]);
      setJobs(jobsSnap.docs.map((d) => d.data() as JobListingDoc));
      setSavedIds(new Set(savedSnap.docs.map((d) => (d.data() as { jobId: string }).jobId)));
      setMyApps(appsSnap.docs.map((d) => d.data() as JobApplicationDoc));
      if (empSnap.exists()) {
        const eData = empSnap.data() as EmployerDoc;
        setMyEmployer(eData);
        setEmpForm({
          companyName: eData.companyName,
          industry: eData.industry,
          location: eData.location,
          website: eData.website || '',
          description: eData.description,
          contactEmail: eData.contactEmail || '',
        });
        const eAppsSnap = await getDocs(
          query(collection(db, 'jobApplications'), where('employerUid', '==', user.uid))
        );
        setEmployerApps(eAppsSnap.docs.map((d) => d.data() as JobApplicationDoc));
      }
      if (profSnap.exists()) {
        setMyProfile(profSnap.data() as PublicProfileDoc);
      }
    } catch (err) {
      console.warn('Load jobs error:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadJobsData();
  }, [user?.uid]);

  const filteredJobs = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return jobs.filter((j) => {
      if (remoteOnly && !j.isRemote) return false;
      if (typeFilter !== 'all' && j.jobType !== typeFilter) return false;
      if (!q) return true;
      return `${j.title} ${j.companyName} ${j.location} ${j.skills.join(' ')}`
        .toLowerCase()
        .includes(q);
    });
  }, [jobs, searchQ, remoteOnly, typeFilter]);

  if (!user || !account) return null;

  if (!account.is18Plus) {
    return (
      <div className="rounded-2xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 p-6 text-sm text-amber-900 dark:text-amber-200">
        Job applications and employer tools are restricted to users aged 18+. All learning courses remain 100% open.
      </div>
    );
  }

  const handleToggleSave = async (job: JobListingDoc) => {
    const savedId = `${user.uid}_${job.jobId}`;
    try {
      if (savedIds.has(job.jobId)) {
        await deleteDoc(doc(db, 'savedJobs', savedId));
        setSavedIds((prev) => {
          const next = new Set(prev);
          next.delete(job.jobId);
          return next;
        });
      } else {
        await setDoc(doc(db, 'savedJobs', savedId), {
          uid: user.uid,
          jobId: job.jobId,
          createdAt: new Date().toISOString(),
        });
        setSavedIds((prev) => new Set(prev).add(job.jobId));
      }
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not update saved jobs.');
    }
  };

  const handleApply = async (job: JobListingDoc) => {
    setBusy(true);
    setStatusMsg(null);
    try {
      const appId = `${job.jobId}_${user.uid}`;
      const resumeSnap = await getDoc(doc(db, 'profileResumes', user.uid));
      const hasResume = resumeSnap.exists();
      if (hasResume) {
        await updateDoc(doc(db, 'profileResumes', user.uid), {
          allowedEmployerUids: arrayUnion(job.employerUid),
          updatedAt: new Date().toISOString(),
        }).catch(() => {});
      }
      const now = new Date().toISOString();
      const appDoc: JobApplicationDoc = {
        appId,
        jobId: job.jobId,
        employerUid: job.employerUid,
        applicantUid: user.uid,
        applicantName: myProfile?.fullName || account.fullName,
        headline: myProfile?.headline || '',
        jobTitle: job.title,
        companyName: job.companyName,
        hasResume,
        status: 'applied',
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(doc(db, 'jobApplications', appId), appDoc);
      setMyApps((prev) => [appDoc, ...prev.filter((a) => a.appId !== appId)]);
      setStatusMsg(`Applied to ${job.title} at ${job.companyName}!`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not apply.');
    } finally {
      setBusy(false);
    }
  };

  const handleReportJob = async (job: JobListingDoc) => {
    try {
      const reason = 'Suspicious / possible fee-asking or scam job listing';
      const reportId = `rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await setDoc(doc(db, 'safetyReports', reportId), {
        reportId,
        reporterUid: user.uid,
        targetType: 'job',
        targetId: job.jobId,
        reason,
        status: 'pending',
        createdAt: new Date().toISOString(),
      });
      setStatusMsg('Job reported to Owner Admin for safety review.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not submit report.');
    }
  };

  const handleAiMatch = async () => {
    if (jobs.length === 0) return;
    setMatching(true);
    setStatusMsg(null);
    try {
      const token = await getIdToken();
      if (!token) return;
      const completedTitles = state.certificates.map((c) => c.courseTitle);
      const res = await api.matchJobs(token, {
        skills: myProfile?.skills || [],
        completedCourseTitles: completedTitles,
        jobs: jobs.slice(0, 15).map((j) => ({
          jobId: j.jobId,
          title: j.title,
          companyName: j.companyName,
          skills: j.skills,
        })),
        uiLang: 'en',
      });
      const map: Record<string, { reason: string; missingSkills: string[]; suggestedCourseIds: string[] }> = {};
      res.matches.forEach((m) => {
        map[m.jobId] = {
          reason: m.reason,
          missingSkills: m.missingSkills,
          suggestedCourseIds: m.suggestedCourseIds,
        };
      });
      setAiMatches(map);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'AI Match unavailable right now.');
    } finally {
      setMatching(false);
    }
  };

  const handleRegisterEmployer = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setStatusMsg(null);
    const now = new Date().toISOString();
    try {
      if (myEmployer) {
        await updateDoc(doc(db, 'employers', user.uid), {
          companyName: empForm.companyName.trim(),
          industry: empForm.industry.trim(),
          location: empForm.location.trim(),
          website: empForm.website.trim(),
          description: empForm.description.trim(),
          contactEmail: empForm.contactEmail.trim(),
          updatedAt: now,
        });
        setMyEmployer({ ...myEmployer, ...empForm, updatedAt: now });
        setStatusMsg('Employer details updated.');
      } else {
        const docData: EmployerDoc = {
          uid: user.uid,
          companyName: empForm.companyName.trim(),
          industry: empForm.industry.trim(),
          location: empForm.location.trim(),
          website: empForm.website.trim(),
          description: empForm.description.trim(),
          contactEmail: empForm.contactEmail.trim(),
          verificationStatus: 'pending',
          createdAt: now,
          updatedAt: now,
        };
        await setDoc(doc(db, 'employers', user.uid), docData);
        setMyEmployer(docData);
        setStatusMsg('Employer verification request sent to Admin!');
      }
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Employer save failed.');
    } finally {
      setBusy(false);
    }
  };

  const handlePostJob = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!myEmployer || myEmployer.verificationStatus !== 'approved') return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const token = await getIdToken();
      if (token) {
        const safety = await api.screenSafety(token, {
          contentType: 'job',
          text: `${newJob.title}\n${newJob.description}`,
        });
        if (!safety.safe || safety.asksForMoney) {
          setStatusMsg(
            safety.reason ||
              'Job blocked by safety check: listings may never ask applicants for money or fees.'
          );
          setBusy(false);
          return;
        }
      }
      const jobId = `job_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const now = new Date().toISOString();
      const jobDoc: JobListingDoc = {
        jobId,
        employerUid: user.uid,
        companyName: myEmployer.companyName,
        title: newJob.title.trim(),
        description: newJob.description.trim(),
        skills: newJob.skills
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 15),
        location: newJob.location.trim(),
        isRemote: newJob.isRemote,
        jobType: newJob.jobType,
        salary: newJob.salary.trim(),
        lastDate: newJob.lastDate,
        status: 'open',
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(doc(db, 'jobs', jobId), jobDoc);
      setJobs((prev) => [jobDoc, ...prev]);
      setNewJob({
        title: '',
        description: '',
        skills: '',
        location: '',
        isRemote: false,
        jobType: 'full_time',
        salary: '',
        lastDate: '',
      });
      setStatusMsg('Job posted live!');
      setSubMode('browse');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not post job.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Persistent Anti-Scam Safety Banner */}
      <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3.5 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
        <span>{t.jobsNetwork.scamWarning}</span>
      </div>

      {/* Mode Switch */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSubMode('browse')}
          className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold cursor-pointer ${
            subMode === 'browse'
              ? 'bg-blue-900 text-white'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
          }`}
        >
          Browse Jobs ({jobs.length})
        </button>
        <button
          type="button"
          onClick={() => setSubMode('applications')}
          className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold cursor-pointer ${
            subMode === 'applications'
              ? 'bg-blue-900 text-white'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
          }`}
        >
          My Applications ({myApps.length})
        </button>
        <button
          type="button"
          onClick={() => setSubMode('employer')}
          className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold cursor-pointer ${
            subMode === 'employer'
              ? 'bg-blue-900 text-white'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
          }`}
        >
          <Building2 className="w-3.5 h-3.5 inline mr-1" />
          Employer Portal
        </button>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/30 p-3 text-xs font-semibold text-teal-800 dark:text-teal-200">
          {statusMsg}
        </div>
      )}

      {/* 1. Browse Jobs */}
      {subMode === 'browse' && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Search job title, skill, city..."
                className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as JobType | 'all')}
              className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
            >
              <option value="all">All Job Types</option>
              <option value="full_time">Full Time</option>
              <option value="part_time">Part Time</option>
              <option value="internship">Internship</option>
              <option value="freelance">Freelance</option>
              <option value="contract">Contract</option>
            </select>
            <label className="inline-flex items-center gap-2 px-3 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={remoteOnly}
                onChange={(e) => setRemoteOnly(e.target.checked)}
              />
              Remote
            </label>
            <button
              type="button"
              disabled={matching || jobs.length === 0}
              onClick={() => void handleAiMatch()}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {matching ? 'Matching...' : 'AI Skill Match'}
            </button>
          </div>

          {loading ? (
            <div className="py-10 text-center">
              <Loader2 className="w-7 h-7 animate-spin mx-auto text-blue-900 dark:text-teal-300" />
            </div>
          ) : filteredJobs.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
              <Briefcase className="w-9 h-9 text-slate-400 mx-auto" />
              <p className="font-semibold text-slate-900 dark:text-white">No open jobs yet</p>
              <p className="text-xs text-slate-500">
                Approved employers can post verified openings in the Employer Portal tab.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredJobs.map((job) => {
                const applied = myApps.some((a) => a.jobId === job.jobId);
                const saved = savedIds.has(job.jobId);
                const matchInfo = aiMatches[job.jobId];
                return (
                  <div
                    key={job.jobId}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div>
                        <div className="text-xs font-semibold text-teal-700 dark:text-teal-300">
                          {job.companyName} · {job.jobType.replace('_', ' ')}
                          {job.isRemote ? ' · Remote' : ''}
                        </div>
                        <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                          {job.title}
                        </h3>
                        <div className="text-xs text-slate-500 flex flex-wrap gap-3 mt-1">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5" />
                            {job.location}
                          </span>
                          {job.salary && <span>{job.salary}</span>}
                          <span>Apply by {job.lastDate}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleToggleSave(job)}
                          className={`min-h-[38px] px-3 rounded-xl border text-xs font-semibold cursor-pointer ${
                            saved ? 'border-teal-600 text-teal-700' : 'border-slate-300 dark:border-slate-700'
                          }`}
                        >
                          <Bookmark className="w-3.5 h-3.5 inline mr-1" />
                          {saved ? 'Saved' : 'Save'}
                        </button>
                        <button
                          type="button"
                          disabled={applied || busy}
                          onClick={() => void handleApply(job)}
                          className="min-h-[38px] px-4 rounded-xl bg-blue-900 hover:bg-blue-800 disabled:bg-teal-600 text-white text-xs font-semibold cursor-pointer"
                        >
                          {applied ? 'Applied ✓' : 'Apply'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleReportJob(job)}
                          title="Report suspicious job"
                          className="min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-red-600 cursor-pointer"
                        >
                          <Flag className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <p className="text-sm text-slate-700 dark:text-slate-300 whitespace-pre-line">
                      {job.description}
                    </p>

                    {job.skills.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {job.skills.map((s) => (
                          <span
                            key={s}
                            className="px-2.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium"
                          >
                            {s}
                          </span>
                        ))}
                      </div>
                    )}

                    {matchInfo && (
                      <div className="rounded-xl border border-blue-200 dark:border-teal-800 bg-blue-50/70 dark:bg-teal-950/30 p-3.5 text-xs space-y-1.5">
                        <div className="font-bold text-blue-900 dark:text-teal-300">
                          AI Skill Match: {matchInfo.reason}
                        </div>
                        {matchInfo.missingSkills.length > 0 && (
                          <div>Missing skills: {matchInfo.missingSkills.join(', ')}</div>
                        )}
                        {matchInfo.suggestedCourseIds.length > 0 && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {matchInfo.suggestedCourseIds.map((cId) => {
                              const c = getCourseById(cId);
                              if (!c) return null;
                              return (
                                <button
                                  key={cId}
                                  type="button"
                                  onClick={() => onOpenCourse(cId)}
                                  className="px-2.5 py-1 rounded-lg bg-blue-900 text-white font-semibold cursor-pointer"
                                >
                                  Learn {c.title.en} →
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 2. My Applications */}
      {subMode === 'applications' && (
        <div className="space-y-3">
          {myApps.length === 0 ? (
            <p className="text-sm text-slate-500">You have not applied for any jobs yet.</p>
          ) : (
            myApps.map((app) => (
              <div
                key={app.appId}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="font-bold text-sm">{app.jobTitle || app.jobId}</div>
                  <div className="text-xs text-slate-500">{app.companyName}</div>
                </div>
                <span className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold uppercase">
                  {app.status}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {/* 3. Employer Mode */}
      {subMode === 'employer' && (
        <div className="space-y-6 max-w-3xl">
          <form
            onSubmit={handleRegisterEmployer}
            className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-base">Employer Registration</h2>
              {myEmployer && (
                <span className="text-xs font-bold uppercase px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                  Status: {myEmployer.verificationStatus}
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                required
                minLength={2}
                placeholder="Company Name *"
                value={empForm.companyName}
                onChange={(e) => setEmpForm({ ...empForm, companyName: e.target.value })}
                className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
              <input
                required
                minLength={2}
                placeholder="Industry *"
                value={empForm.industry}
                onChange={(e) => setEmpForm({ ...empForm, industry: e.target.value })}
                className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
              <input
                required
                minLength={2}
                placeholder="City / Location *"
                value={empForm.location}
                onChange={(e) => setEmpForm({ ...empForm, location: e.target.value })}
                className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
              <input
                type="email"
                placeholder="Contact Email"
                value={empForm.contactEmail}
                onChange={(e) => setEmpForm({ ...empForm, contactEmail: e.target.value })}
                className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
            </div>
            <textarea
              required
              minLength={10}
              rows={2}
              placeholder="Short description of your company *"
              value={empForm.description}
              onChange={(e) => setEmpForm({ ...empForm, description: e.target.value })}
              className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
            />
            <button
              type="submit"
              disabled={busy}
              className="min-h-[42px] px-5 rounded-xl bg-blue-900 text-white text-xs font-semibold cursor-pointer"
            >
              {myEmployer ? 'Update Employer Info' : 'Request Employer Approval'}
            </button>
          </form>

          {myEmployer?.verificationStatus === 'approved' && (
            <form
              onSubmit={handlePostJob}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
            >
              <h2 className="font-display font-bold text-base flex items-center gap-1.5">
                <Plus className="w-4 h-4 text-teal-600" />
                Post a New Job
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  required
                  minLength={3}
                  placeholder="Job Title *"
                  value={newJob.title}
                  onChange={(e) => setNewJob({ ...newJob, title: e.target.value })}
                  className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
                <input
                  required
                  minLength={2}
                  placeholder="Location *"
                  value={newJob.location}
                  onChange={(e) => setNewJob({ ...newJob, location: e.target.value })}
                  className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
                <select
                  value={newJob.jobType}
                  onChange={(e) => setNewJob({ ...newJob, jobType: e.target.value as JobType })}
                  className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                >
                  <option value="full_time">Full Time</option>
                  <option value="part_time">Part Time</option>
                  <option value="internship">Internship</option>
                  <option value="freelance">Freelance</option>
                  <option value="contract">Contract</option>
                </select>
                <input
                  required
                  type="date"
                  value={newJob.lastDate}
                  onChange={(e) => setNewJob({ ...newJob, lastDate: e.target.value })}
                  className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
                <input
                  placeholder="Required skills (comma separated)"
                  value={newJob.skills}
                  onChange={(e) => setNewJob({ ...newJob, skills: e.target.value })}
                  className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
                <input
                  placeholder="Salary / Stipend (optional)"
                  value={newJob.salary}
                  onChange={(e) => setNewJob({ ...newJob, salary: e.target.value })}
                  className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold">
                <input
                  type="checkbox"
                  checked={newJob.isRemote}
                  onChange={(e) => setNewJob({ ...newJob, isRemote: e.target.checked })}
                />
                Remote Opportunity
              </label>
              <textarea
                required
                minLength={20}
                rows={3}
                placeholder="Role responsibilities and expectations (min 20 chars; never ask for money) *"
                value={newJob.description}
                onChange={(e) => setNewJob({ ...newJob, description: e.target.value })}
                className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
              />
              <button
                type="submit"
                disabled={busy}
                className="min-h-[44px] px-5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold cursor-pointer"
              >
                Publish Job
              </button>
            </form>
          )}

          {employerApps.length > 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
              <h2 className="font-display font-bold text-base">Applicants to Your Jobs</h2>
              {employerApps.map((app) => (
                <div
                  key={app.appId}
                  className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-bold text-sm">
                      {app.applicantName} → {app.jobTitle}
                    </div>
                    <div className="text-xs text-slate-500">
                      {app.headline || 'Learner'} · Status: {app.status}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await updateDoc(doc(db, 'jobApplications', app.appId), {
                            status: 'shortlisted',
                            updatedAt: new Date().toISOString(),
                          });
                          setEmployerApps((prev) =>
                            prev.map((x) => (x.appId === app.appId ? { ...x, status: 'shortlisted' } : x))
                          );
                        } catch (err) {
                          setStatusMsg(err instanceof Error ? err.message : 'Could not shortlist applicant.');
                        }
                      }}
                      className="min-h-[36px] px-3 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 inline mr-1" />
                      Shortlist
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await updateDoc(doc(db, 'jobApplications', app.appId), {
                            status: 'rejected',
                            updatedAt: new Date().toISOString(),
                          });
                          setEmployerApps((prev) =>
                            prev.map((x) => (x.appId === app.appId ? { ...x, status: 'rejected' } : x))
                          );
                        } catch (err) {
                          setStatusMsg(err instanceof Error ? err.message : 'Could not update applicant status.');
                        }
                      }}
                      className="min-h-[36px] px-3 rounded-lg border border-slate-300 text-xs font-semibold cursor-pointer"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
