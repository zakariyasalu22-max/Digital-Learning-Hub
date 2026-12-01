import React, { useEffect, useState } from 'react';
import {
  Calendar,
  CalendarPlus,
  CheckCircle2,
  Clock,
  ExternalLink,
  FileText,
  Flag,
  Loader2,
  Paperclip,
  Plus,
  Star,
  Upload,
  Users,
  Video,
  X,
  XCircle,
} from 'lucide-react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext';
import { getT } from '../../data/translations';
import { db } from '../../firebase';
import { api } from '../../services/api';
import {
  ClassNoteDoc,
  ClassRequestDoc,
  NotificationDoc,
  OnlineClassDoc,
  SafetyReportDoc,
  TeacherProfileDoc,
  TeacherReviewDoc,
} from '../../types/hub';

const MEET_LINK_REGEX = /^https:\/\/([a-z0-9-]+\.)?(meet\.google\.com|zoom\.us)\/.*$/i;
const ALLOWED_NOTE_MIMES = [
  'application/pdf',
  'text/plain',
  'text/markdown',
  'image/png',
  'image/jpeg',
];

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

function downloadClassIcs(cls: OnlineClassDoc) {
  const start = new Date(cls.scheduledAtIso);
  const end = new Date(start.getTime() + cls.durationMinutes * 60000);
  const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Digital Learning Hub//Teacher Connect//EN',
    'BEGIN:VEVENT',
    `UID:${cls.classId}@digitallearninghub`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${cls.title} (${cls.subject})`,
    `DESCRIPTION:Online class with ${cls.teacherName}. Open My Classes in Digital Learning Hub for meeting link.`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${cls.classId}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const MyClassesView: React.FC = () => {
  const { user, account, isSuspended, getIdToken } = useAuth();
  const t = getT('en');

  const [classes, setClasses] = useState<OnlineClassDoc[]>([]);
  const [myTeacherProfile, setMyTeacherProfile] = useState<TeacherProfileDoc | null>(null);
  const [acceptedRequests, setAcceptedRequests] = useState<ClassRequestDoc[]>([]);
  const [reviewedTeacherUids, setReviewedTeacherUids] = useState<Set<string>>(new Set());
  const [notesByClass, setNotesByClass] = useState<Record<string, ClassNoteDoc[]>>({});
  const [openNotesClassId, setOpenNotesClassId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Schedule Class Modal
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [editingClass, setEditingClass] = useState<OnlineClassDoc | null>(null);
  const [clsTitle, setClsTitle] = useState('');
  const [clsSubject, setClsSubject] = useState('');
  const [clsType, setClsType] = useState<'one_to_one' | 'group'>('one_to_one');
  const [clsDateTime, setClsDateTime] = useState('');
  const [clsDuration, setClsDuration] = useState(60);
  const [clsTimezone, setClsTimezone] = useState(
    Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata'
  );
  const [clsMeetLink, setClsMeetLink] = useState('');
  const [selectedStudentUids, setSelectedStudentUids] = useState<string[]>([]);
  const [savingClass, setSavingClass] = useState(false);

  // Note Upload Form
  const [noteTitle, setNoteTitle] = useState('');
  const [noteText, setNoteText] = useState('');
  const [noteFile, setNoteFile] = useState<{
    fileName: string;
    mimeType: string;
    fileDataUrl: string;
  } | null>(null);
  const [savingNote, setSavingNote] = useState(false);

  // Review Modal
  const [reviewTargetClass, setReviewTargetClass] = useState<OnlineClassDoc | null>(null);
  const [revRating, setRevRating] = useState(5);
  const [revComment, setRevComment] = useState('');
  const [savingReview, setSavingReview] = useState(false);

  // Report Modal
  const [reportTarget, setReportTarget] = useState<{
    type: SafetyReportDoc['targetType'];
    id: string;
    label: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState('');

  const localTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local Time';

  const loadAll = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [
        teacherSnap,
        myProfileSnap,
        studentClassSnap,
        teacherReqSnap,
        myReviewsSnap,
      ] = await Promise.all([
        getDocs(query(collection(db, 'onlineClasses'), where('teacherUid', '==', user.uid))),
        getDoc(doc(db, 'teacherProfiles', user.uid)),
        getDocs(query(collection(db, 'onlineClasses'), where('acceptedUids', 'array-contains', user.uid))),
        getDocs(query(collection(db, 'classRequests'), where('teacherUid', '==', user.uid))),
        getDocs(query(collection(db, 'teacherReviews'), where('reviewerUid', '==', user.uid))),
      ]);

      setMyTeacherProfile(
        myProfileSnap.exists() ? (myProfileSnap.data() as TeacherProfileDoc) : null
      );

      const clsMap = new Map<string, OnlineClassDoc>();
      [...teacherSnap.docs, ...studentClassSnap.docs].forEach((d) => {
        const c = d.data() as OnlineClassDoc;
        clsMap.set(c.classId, c);
      });
      setClasses(
        Array.from(clsMap.values()).sort((a, b) =>
          b.scheduledAtIso.localeCompare(a.scheduledAtIso)
        )
      );

      setAcceptedRequests(
        teacherReqSnap.docs
          .map((d) => d.data() as ClassRequestDoc)
          .filter((r) => r.status === 'accepted')
      );

      setReviewedTeacherUids(
        new Set(myReviewsSnap.docs.map((d) => (d.data() as TeacherReviewDoc).teacherUid))
      );
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to load classes.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, [user?.uid]);

  const loadClassNotes = async (classId: string) => {
    if (!user) return;
    try {
      const snap = await getDocs(
        query(
          collection(db, 'onlineClasses', classId, 'notes'),
          where('participantUids', 'array-contains', user.uid)
        )
      );
      setNotesByClass((prev) => ({
        ...prev,
        [classId]: snap.docs
          .map((d) => d.data() as ClassNoteDoc)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      }));
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not load class notes.',
      });
    }
  };

  const openNewScheduleModal = () => {
    setEditingClass(null);
    setClsTitle('');
    setClsSubject(myTeacherProfile?.subjects[0] || '');
    setClsType('one_to_one');
    setClsDateTime('');
    setClsDuration(60);
    setClsTimezone(myTeacherProfile?.timezone || localTz);
    setClsMeetLink('');
    setSelectedStudentUids([]);
    setShowScheduleModal(true);
  };

  const openRescheduleModal = (cls: OnlineClassDoc) => {
    setEditingClass(cls);
    setClsTitle(cls.title);
    setClsSubject(cls.subject);
    setClsType(cls.classType);
    // Convert ISO to datetime-local value
    const dt = new Date(cls.scheduledAtIso);
    const pad = (n: number) => String(n).padStart(2, '0');
    const localVal = `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(
      dt.getHours()
    )}:${pad(dt.getMinutes())}`;
    setClsDateTime(localVal);
    setClsDuration(cls.durationMinutes);
    setClsTimezone(cls.timezone);
    setClsMeetLink(cls.meetLink);
    setSelectedStudentUids(cls.acceptedUids);
    setShowScheduleModal(true);
  };

  const handleSaveClassSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !account || !myTeacherProfile || myTeacherProfile.approvalStatus !== 'approved') return;

    const cleanLink = clsMeetLink.trim();
    if (!MEET_LINK_REGEX.test(cleanLink)) {
      setBanner({
        type: 'err',
        text: 'Meeting link must be a valid https://meet.google.com/... or https://zoom.us/... URL.',
      });
      return;
    }
    if (!clsDateTime || selectedStudentUids.length === 0) {
      setBanner({
        type: 'err',
        text: 'Select date/time and at least one accepted student/parent.',
      });
      return;
    }

    setSavingClass(true);
    try {
      const now = new Date().toISOString();
      const scheduledAtIso = new Date(clsDateTime).toISOString();

      if (editingClass) {
        await updateDoc(doc(db, 'onlineClasses', editingClass.classId), {
          title: clsTitle.trim().slice(0, 120),
          scheduledAtIso,
          durationMinutes: Math.max(15, Math.min(240, Number(clsDuration) || 60)),
          timezone: clsTimezone.trim().slice(0, 60),
          meetLink: cleanLink,
          acceptedUids: selectedStudentUids.slice(0, 50),
          status: 'rescheduled',
          updatedAt: now,
        });
        setBanner({ type: 'ok', text: 'Class rescheduled and updated.' });
      } else {
        const classId = `cls_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const newCls: OnlineClassDoc = {
          classId,
          teacherUid: user.uid,
          teacherName: myTeacherProfile.fullName,
          title: clsTitle.trim().slice(0, 120),
          subject: clsSubject.trim().slice(0, 80),
          classType: clsType,
          scheduledAtIso,
          durationMinutes: Math.max(15, Math.min(240, Number(clsDuration) || 60)),
          timezone: clsTimezone.trim().slice(0, 60),
          meetLink: cleanLink,
          acceptedUids: selectedStudentUids.slice(0, 50),
          attendedUids: [],
          status: 'scheduled',
          createdAt: now,
          updatedAt: now,
        };
        await setDoc(doc(db, 'onlineClasses', classId), newCls);

        await Promise.allSettled(
          newCls.acceptedUids.map((uid) => {
            const notifId = `notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
            return setDoc(doc(db, 'notifications', notifId), {
              notifId,
              recipientUid: uid,
              actorUid: user.uid,
              type: 'class_scheduled',
              title: `Online class scheduled: ${newCls.title}`,
              body: `With ${newCls.teacherName} on ${new Date(scheduledAtIso).toLocaleString()}`,
              read: false,
              createdAt: now,
            } satisfies NotificationDoc);
          })
        );
        setBanner({ type: 'ok', text: 'Online class scheduled!' });
      }

      setShowScheduleModal(false);
      await loadAll();
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save class schedule.',
      });
    } finally {
      setSavingClass(false);
    }
  };

  const handleClassStatusChange = async (
    cls: OnlineClassDoc,
    status: 'completed' | 'cancelled'
  ) => {
    try {
      const now = new Date().toISOString();
      await updateDoc(doc(db, 'onlineClasses', cls.classId), { status, updatedAt: now });
      setClasses((prev) =>
        prev.map((c) => (c.classId === cls.classId ? { ...c, status, updatedAt: now } : c))
      );
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Status update failed.',
      });
    }
  };

  const handleToggleAttendance = async (cls: OnlineClassDoc, studentUid: string) => {
    const isPresent = cls.attendedUids.includes(studentUid);
    const next = isPresent
      ? cls.attendedUids.filter((id) => id !== studentUid)
      : [...cls.attendedUids, studentUid].slice(0, 50);
    const now = new Date().toISOString();
    try {
      await updateDoc(doc(db, 'onlineClasses', cls.classId), {
        attendedUids: next,
        updatedAt: now,
      });
      setClasses((prev) =>
        prev.map((c) => (c.classId === cls.classId ? { ...c, attendedUids: next } : c))
      );
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not update attendance.',
      });
    }
  };

  const handleAddClassNote = async (e: React.FormEvent, cls: OnlineClassDoc) => {
    e.preventDefault();
    if (!user || !account || isSuspended) return;
    if (noteTitle.trim().length < 2 || noteText.trim().length < 1) return;

    setSavingNote(true);
    try {
      const token = await getIdToken();
      if (!token) throw new Error('Missing auth token.');
      const screen = await api.screenSafety(token, {
        contentType: 'class_note',
        text: `${noteTitle} | ${noteText}`,
      });
      if (!screen.safe) {
        setBanner({ type: 'err', text: `Note blocked by safety check: ${screen.reason}` });
        setSavingNote(false);
        return;
      }

      const noteId = `note_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const participantUids = Array.from(new Set([cls.teacherUid, ...cls.acceptedUids])).slice(0, 52);
      const docData: ClassNoteDoc = {
        noteId,
        classId: cls.classId,
        authorUid: user.uid,
        authorName: account.fullName,
        title: noteTitle.trim().slice(0, 120),
        text: noteText.trim().slice(0, 3000),
        ...(noteFile
          ? {
              fileName: noteFile.fileName.slice(0, 120),
              mimeType: noteFile.mimeType,
              fileDataUrl: noteFile.fileDataUrl,
            }
          : {}),
        participantUids,
        createdAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'onlineClasses', cls.classId, 'notes', noteId), docData);
      setNoteTitle('');
      setNoteText('');
      setNoteFile(null);
      await loadClassNotes(cls.classId);
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to post class note.',
      });
    } finally {
      setSavingNote(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !account || !reviewTargetClass || isSuspended) return;
    if (revComment.trim().length < 4) return;

    setSavingReview(true);
    try {
      const token = await getIdToken();
      if (!token) throw new Error('Missing auth token.');
      const screen = await api.screenSafety(token, {
        contentType: 'review',
        text: revComment,
      });
      if (!screen.safe) {
        setBanner({ type: 'err', text: `Review blocked: ${screen.reason}` });
        setSavingReview(false);
        return;
      }

      const tSnap = await getDoc(doc(db, 'teacherProfiles', reviewTargetClass.teacherUid));
      if (!tSnap.exists()) throw new Error('Teacher profile not found.');
      const tp = tSnap.data() as TeacherProfileDoc;

      const reviewId = `${reviewTargetClass.teacherUid}_${user.uid}`;
      const now = new Date().toISOString();
      const reviewDoc: TeacherReviewDoc = {
        reviewId,
        teacherUid: reviewTargetClass.teacherUid,
        reviewerUid: user.uid,
        reviewerName: account.fullName,
        classId: reviewTargetClass.classId,
        rating: Math.max(1, Math.min(5, Math.round(revRating))),
        comment: revComment.trim().slice(0, 600),
        createdAt: now,
      };

      const nextCount = tp.ratingCount + 1;
      const nextAvg = Math.round(((tp.ratingAverage * tp.ratingCount + reviewDoc.rating) / nextCount) * 100) / 100;

      const batch = writeBatch(db);
      batch.set(doc(db, 'teacherReviews', reviewId), reviewDoc);
      batch.update(doc(db, 'teacherProfiles', reviewTargetClass.teacherUid), {
        ratingAverage: Math.min(5, Math.max(0, nextAvg)),
        ratingCount: nextCount,
        updatedAt: now,
      });
      await batch.commit();

      const notifId = `notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      await setDoc(doc(db, 'notifications', notifId), {
        notifId,
        recipientUid: reviewTargetClass.teacherUid,
        actorUid: user.uid,
        type: 'class_review',
        title: `New ${reviewDoc.rating}-star class review`,
        body: `${account.fullName} left feedback for ${reviewTargetClass.title}.`,
        read: false,
        createdAt: now,
      } satisfies NotificationDoc).catch(() => {});

      setReviewedTeacherUids((prev) => new Set(prev).add(reviewTargetClass.teacherUid));
      setReviewTargetClass(null);
      setRevComment('');
      setBanner({ type: 'ok', text: 'Thank you! Your review has been published.' });
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to submit review.',
      });
    } finally {
      setSavingReview(false);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !reportTarget || reportReason.trim().length < 4) return;
    try {
      const reportId = `rep_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      await setDoc(doc(db, 'safetyReports', reportId), {
        reportId,
        reporterUid: user.uid,
        targetType: reportTarget.type,
        targetId: reportTarget.id,
        reason: reportReason.trim().slice(0, 500),
        status: 'pending',
        createdAt: new Date().toISOString(),
      } satisfies SafetyReportDoc);
      setReportTarget(null);
      setReportReason('');
      setBanner({ type: 'ok', text: 'Report submitted for admin review.' });
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Report failed.' });
    }
  };

  // Helper to resolve student/parent display name from accepted requests
  const getStudentLabel = (uid: string) => {
    const req = acceptedRequests.find((r) => r.studentParentUid === uid);
    if (!req) return uid.slice(0, 10);
    return req.bookerMode === 'child_via_parent'
      ? `${req.requesterName} (Parent of ${req.learnerName})`
      : req.requesterName;
  };

  return (
    <div className="space-y-6">
      {banner && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs sm:text-sm flex items-center justify-between gap-2 ${
            banner.type === 'ok'
              ? 'border-teal-200 dark:border-teal-900 bg-teal-50 dark:bg-teal-950/30 text-teal-800 dark:text-teal-200'
              : 'border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-red-800 dark:text-red-200'
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            {t.teachers.myClassesTitle}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Your local timezone: <span className="font-semibold">{localTz}</span> · Meet/Zoom links are hidden from non-accepted users.
          </p>
        </div>

        {myTeacherProfile?.approvalStatus === 'approved' && !isSuspended && (
          <button
            type="button"
            onClick={openNewScheduleModal}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-blue-900 text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Schedule Class
          </button>
        )}
      </div>

      {loading ? (
        <div className="py-12 text-center">
          <Loader2 className="w-7 h-7 animate-spin text-blue-900 dark:text-teal-300 mx-auto" />
        </div>
      ) : classes.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center text-sm text-slate-500">
          No scheduled classes yet. Send or accept a class request in the Teachers tab first.
        </div>
      ) : (
        <div className="space-y-4">
          {classes.map((cls) => {
            const isTeacher = cls.teacherUid === user?.uid;
            const dt = new Date(cls.scheduledAtIso);
            const canReview =
              !isTeacher &&
              cls.status === 'completed' &&
              cls.attendedUids.includes(user?.uid || '') &&
              !reviewedTeacherUids.has(cls.teacherUid);
            const notesOpen = openNotesClassId === cls.classId;
            const notes = notesByClass[cls.classId] || [];

            return (
              <div
                key={cls.classId}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
                        {cls.title}
                      </h3>
                      <span className="text-xs font-mono font-semibold text-teal-700 dark:text-teal-300">
                        [{cls.status}]
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-300">
                      {cls.subject} · {cls.classType === 'group' ? 'Group' : '1-on-1'} · Teacher: {cls.teacherName}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        {dt.toLocaleString()} ({localTz})
                      </span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" />
                        {cls.durationMinutes} min (Class TZ: {cls.timezone})
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {cls.status !== 'cancelled' && (
                      <a
                        href={cls.meetLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold whitespace-nowrap"
                      >
                        <Video className="w-3.5 h-3.5" />
                        Join Meet / Zoom
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}

                    <button
                      type="button"
                      onClick={() => downloadClassIcs(cls)}
                      className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold whitespace-nowrap cursor-pointer"
                    >
                      <CalendarPlus className="w-3.5 h-3.5" />
                      .ics
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (notesOpen) {
                          setOpenNotesClassId(null);
                        } else {
                          setOpenNotesClassId(cls.classId);
                          void loadClassNotes(cls.classId);
                        }
                      }}
                      className="inline-flex items-center gap-1 min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold whitespace-nowrap cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      Notes & Files
                    </button>
                  </div>
                </div>

                {/* Teacher Controls: Attendance, Reschedule, Complete, Cancel */}
                {isTeacher && cls.status !== 'cancelled' && (
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800/40 p-3.5 space-y-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-blue-900 dark:text-teal-300" />
                        Attendance ({cls.attendedUids.length}/{cls.acceptedUids.length})
                      </span>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => openRescheduleModal(cls)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                        >
                          Reschedule / Edit
                        </button>
                        {cls.status !== 'completed' && (
                          <button
                            type="button"
                            onClick={() => void handleClassStatusChange(cls, 'completed')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-900 text-white font-semibold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Mark Completed
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleClassStatusChange(cls, 'cancelled')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-300 text-red-700 font-semibold cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Cancel
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {cls.acceptedUids.map((sUid) => {
                        const present = cls.attendedUids.includes(sUid);
                        return (
                          <button
                            key={sUid}
                            type="button"
                            onClick={() => void handleToggleAttendance(cls, sUid)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-medium cursor-pointer ${
                              present
                                ? 'bg-teal-600 text-white border-teal-600'
                                : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700'
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {getStudentLabel(sUid)} {present ? '(Attended)' : '(Mark Present)'}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Student/Parent Attended Status & One-Time Review Button */}
                {!isTeacher && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
                    <span className="text-slate-500">
                      {cls.attendedUids.includes(user?.uid || '')
                        ? 'Attendance recorded'
                        : 'Waiting for teacher to record attendance'}
                    </span>

                    {canReview && (
                      <button
                        type="button"
                        onClick={() => {
                          setReviewTargetClass(cls);
                          setRevRating(5);
                          setRevComment('');
                        }}
                        className="inline-flex items-center gap-1.5 min-h-[36px] px-3.5 rounded-xl bg-orange-600 text-white font-semibold cursor-pointer"
                      >
                        <Star className="w-3.5 h-3.5" />
                        Rate & Review Teacher (Once)
                      </button>
                    )}

                    {reviewedTeacherUids.has(cls.teacherUid) && (
                      <span className="text-teal-700 dark:text-teal-300 font-semibold">
                        You reviewed this teacher
                      </span>
                    )}
                  </div>
                )}

                {/* Notes & Shared Files Drawer */}
                {notesOpen && (
                  <div className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-4">
                    <form onSubmit={(e) => void handleAddClassNote(e, cls)} className="space-y-2.5 text-xs">
                      <div className="font-bold text-slate-900 dark:text-white">
                        Share Class Notes or File (.txt, .md, .pdf, .png, .jpg max 300 KB)
                      </div>
                      <input
                        required
                        placeholder="Note title"
                        value={noteTitle}
                        onChange={(e) => setNoteTitle(e.target.value)}
                        className="w-full min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      />
                      <textarea
                        required
                        rows={2}
                        placeholder="Summary, homework, or reading instructions..."
                        value={noteText}
                        onChange={(e) => setNoteText(e.target.value)}
                        className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-1.5 cursor-pointer text-slate-600 dark:text-slate-300">
                          <Paperclip className="w-3.5 h-3.5" />
                          <span>{noteFile ? noteFile.fileName : 'Attach file (optional)'}</span>
                          <input
                            type="file"
                            accept=".txt,.md,.pdf,.png,.jpg,.jpeg"
                            className="hidden"
                            onChange={async (e) => {
                              const f = e.target.files?.[0];
                              if (!f) return;
                              if (f.size > 300000) {
                                setBanner({ type: 'err', text: 'Attached class file must be under 300 KB.' });
                                return;
                              }
                              const mime = f.type || (f.name.endsWith('.md') ? 'text/markdown' : 'text/plain');
                              if (!ALLOWED_NOTE_MIMES.includes(mime)) {
                                setBanner({
                                  type: 'err',
                                  text: 'Allowed files: PDF, TXT, MD, PNG, JPG.',
                                });
                                return;
                              }
                              const dataUrl = await readFileAsDataUrl(f);
                              setNoteFile({ fileName: f.name, mimeType: mime, fileDataUrl: dataUrl });
                            }}
                          />
                        </label>
                        <button
                          type="submit"
                          disabled={savingNote || isSuspended}
                          className="inline-flex items-center gap-1.5 min-h-[36px] px-4 rounded-xl bg-blue-900 text-white font-semibold cursor-pointer"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          {savingNote ? 'Posting...' : 'Post Note'}
                        </button>
                      </div>
                    </form>

                    {notes.length === 0 ? (
                      <p className="text-xs text-slate-500">No notes shared in this class yet.</p>
                    ) : (
                      <div className="space-y-2">
                        {notes.map((n) => (
                          <div
                            key={n.noteId}
                            className="rounded-xl bg-slate-50 dark:bg-slate-800/50 p-3 text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold">{n.title}</span>
                              <div className="flex items-center gap-2 text-slate-400">
                                <span>{n.authorName}</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setReportTarget({
                                      type: 'class_note',
                                      id: `${cls.classId}/${n.noteId}`,
                                      label: n.title,
                                    })
                                  }
                                  className="hover:text-red-600 cursor-pointer"
                                  aria-label="Report note"
                                >
                                  <Flag className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                            <p className="text-slate-700 dark:text-slate-300">{n.text}</p>
                            {n.fileDataUrl && n.fileName && (
                              <a
                                href={n.fileDataUrl}
                                download={n.fileName}
                                className="inline-flex items-center gap-1 text-blue-900 dark:text-teal-300 font-semibold underline"
                              >
                                <Paperclip className="w-3 h-3" />
                                Download {n.fileName}
                              </a>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Schedule / Reschedule Modal */}
      {showScheduleModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveClassSchedule}
            className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base">
                {editingClass ? 'Reschedule / Edit Online Class' : 'Schedule New Online Class'}
              </h3>
              <button type="button" onClick={() => setShowScheduleModal(false)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-semibold">Class Title *</span>
                <input
                  required
                  value={clsTitle}
                  onChange={(e) => setClsTitle(e.target.value)}
                  placeholder="e.g. SEO Fundamentals Session 1"
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>

              {!editingClass && (
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="font-semibold">Subject *</span>
                    <input
                      required
                      value={clsSubject}
                      onChange={(e) => setClsSubject(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    />
                  </label>

                  <label className="space-y-1">
                    <span className="font-semibold">Class Type</span>
                    <select
                      value={clsType}
                      onChange={(e) => setClsType(e.target.value as 'one_to_one' | 'group')}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    >
                      <option value="one_to_one">One-to-One</option>
                      <option value="group">Group</option>
                    </select>
                  </label>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="font-semibold">Date & Time *</span>
                  <input
                    required
                    type="datetime-local"
                    value={clsDateTime}
                    onChange={(e) => setClsDateTime(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </label>

                <label className="space-y-1">
                  <span className="font-semibold">Duration (mins)</span>
                  <input
                    type="number"
                    min={15}
                    max={240}
                    value={clsDuration}
                    onChange={(e) => setClsDuration(Number(e.target.value))}
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="font-semibold">Timezone</span>
                <input
                  required
                  value={clsTimezone}
                  onChange={(e) => setClsTimezone(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-semibold">Google Meet or Zoom Link *</span>
                <input
                  required
                  type="url"
                  placeholder="https://meet.google.com/abc-defg-hij"
                  value={clsMeetLink}
                  onChange={(e) => setClsMeetLink(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>

              <div className="space-y-1.5">
                <span className="font-semibold block">Accepted Students / Parents *</span>
                {acceptedRequests.length === 0 ? (
                  <p className="text-amber-700 dark:text-amber-300">
                    Accept a class request first before scheduling a class.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {acceptedRequests.map((req) => {
                      const checked = selectedStudentUids.includes(req.studentParentUid);
                      return (
                        <label
                          key={req.reqId}
                          className="flex items-center gap-2 p-2 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedStudentUids((prev) =>
                                checked
                                  ? prev.filter((id) => id !== req.studentParentUid)
                                  : [...prev, req.studentParentUid]
                              )
                            }
                          />
                          <span>
                            {req.requesterName} ({req.subject})
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowScheduleModal(false)}
                className="min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                {t.settings.cancel}
              </button>
              <button
                type="submit"
                disabled={savingClass}
                className="min-h-[40px] px-5 rounded-xl bg-blue-900 text-white text-xs font-semibold cursor-pointer"
              >
                {savingClass ? 'Saving...' : 'Save Schedule'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* One-Time Attended-Only Review Modal */}
      {reviewTargetClass && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitReview}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base">
                Review {reviewTargetClass.teacherName}
              </h3>
              <button type="button" onClick={() => setReviewTargetClass(null)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-500">
              You can submit one verified review per teacher after attending a completed class.
            </p>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRevRating(n)}
                  className="p-1 cursor-pointer"
                  aria-label={`${n} stars`}
                >
                  <Star
                    className={`w-6 h-6 ${
                      n <= revRating ? 'text-amber-500 fill-amber-500' : 'text-slate-300'
                    }`}
                  />
                </button>
              ))}
            </div>
            <textarea
              required
              minLength={4}
              maxLength={600}
              rows={3}
              value={revComment}
              onChange={(e) => setRevComment(e.target.value)}
              placeholder="Share honest feedback about teaching clarity and helpfulness..."
              className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewTargetClass(null)}
                className="min-h-[38px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                {t.settings.cancel}
              </button>
              <button
                type="submit"
                disabled={savingReview}
                className="min-h-[38px] px-5 rounded-xl bg-orange-600 text-white text-xs font-semibold cursor-pointer"
              >
                {savingReview ? 'Submitting...' : 'Submit Review'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Safety Report Modal */}
      {reportTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitReport}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base">Report: {reportTarget.label}</h3>
              <button type="button" onClick={() => setReportTarget(null)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <textarea
              required
              minLength={4}
              rows={3}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Describe the issue..."
              className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="min-h-[38px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                {t.settings.cancel}
              </button>
              <button
                type="submit"
                className="min-h-[38px] px-4 rounded-xl bg-red-600 text-white text-xs font-semibold cursor-pointer"
              >
                Submit Report
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
